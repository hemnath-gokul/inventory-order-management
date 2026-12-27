# Proposed MySQL schema (V11)

**2026-12-27. Approved in principle, not applied, and there is no migration file.** The window of D9 is approved with 10 seconds and needs no column. D13 needs no table. Checked against `V1` to `V10`, so the next free version is **V11**. Check again before writing it. The reasons are in [architecture.md](architecture.md), sections 9 and 12.

## SQL

```sql
CREATE TABLE auth_sessions (
    id                 BIGINT      NOT NULL AUTO_INCREMENT,
    user_id            BIGINT      NOT NULL,
    created_at_epoch   BIGINT      NOT NULL,
    expires_at_epoch   BIGINT      NOT NULL,
    current_generation INT         NULL,
    revoked_at_epoch   BIGINT      NULL,
    revoke_reason      VARCHAR(30) NULL,
    CONSTRAINT pk_auth_sessions PRIMARY KEY (id),
    CONSTRAINT fk_auth_sessions_user FOREIGN KEY (user_id) REFERENCES users (id),
    CONSTRAINT ck_auth_sessions_lifetime CHECK (expires_at_epoch > created_at_epoch),
    CONSTRAINT ck_auth_sessions_generation CHECK (current_generation IS NULL OR current_generation >= 1),
    CONSTRAINT ck_auth_sessions_revoked CHECK ((revoked_at_epoch IS NULL) = (revoke_reason IS NULL)),
    CONSTRAINT ck_auth_sessions_reason CHECK (revoke_reason IS NULL OR revoke_reason IN
        ('LOGOUT', 'REPLACED', 'PASSWORD_CHANGE', 'ADMIN_RESET', 'ACCOUNT_DISABLED', 'REUSE')),
    INDEX idx_auth_sessions_user (user_id),
    INDEX idx_auth_sessions_expires (expires_at_epoch)
);

CREATE TABLE refresh_credentials (
    id                BIGINT NOT NULL AUTO_INCREMENT,
    session_id        BIGINT NOT NULL,
    generation        INT    NOT NULL,
    digest            CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    issued_at_epoch   BIGINT NOT NULL,
    consumed_at_epoch BIGINT NULL,
    CONSTRAINT pk_refresh_credentials PRIMARY KEY (id),
    CONSTRAINT uk_refresh_credentials_digest UNIQUE (digest),
    CONSTRAINT uk_refresh_credentials_session_generation UNIQUE (session_id, generation),
    CONSTRAINT fk_refresh_credentials_session FOREIGN KEY (session_id) REFERENCES auth_sessions (id) ON DELETE CASCADE,
    CONSTRAINT ck_refresh_credentials_generation CHECK (generation >= 1),
    CONSTRAINT ck_refresh_credentials_consumed CHECK (consumed_at_epoch IS NULL OR consumed_at_epoch >= issued_at_epoch)
);
```

Both tables are new. No existing table, row or index changes.

## Columns that need an explanation

| Column | Meaning |
|---|---|
| `auth_sessions.id` | The `sid` inside the access token. Not secret |
| `expires_at_epoch` | Browser: sign-in plus 7 days. Script (`/login`): end of its access token. Never moved |
| `current_generation` | Number of the refresh token that is valid now. Empty for scripts, which have none |
| `revoke_reason` | `LOGOUT`, `REPLACED` (new sign-in in the same browser), `PASSWORD_CHANGE`, `ADMIN_RESET`, `ACCOUNT_DISABLED`, `REUSE` |
| `digest` | SHA-256 of the refresh token, 64 characters. The token itself is never stored |
| `consumed_at_epoch` | First use. A repeat inside the short window does not change it |

Times are UTC epoch seconds, as in `V8`. The idle limit needs no column: it counts from `issued_at_epoch` of the current token.

## Indexes and constraints

| Name | Purpose |
|---|---|
| `pk_auth_sessions` | The check at every request, one row by its key |
| `fk_auth_sessions_user`, `idx_auth_sessions_user` | A session always belongs to a user. Find all sessions of a person |
| `idx_auth_sessions_expires` | Cleanup |
| `uk_refresh_credentials_digest` | Find the presented token. No token twice |
| `uk_refresh_credentials_session_generation` | **Only one successor.** Even with a mistake in the code, a second token 8 of the same session is refused |
| `fk_refresh_credentials_session` | Tokens are deleted together with their session (`ON DELETE CASCADE`) |
| `ck_...` | End after start, a revocation always has a known reason, generations start at 1 |

**Keep `idx_auth_sessions_user` on `user_id` alone.** MySQL 9.6 and later check a foreign key with the **first** index that starts with its column. With `(user_id, revoked_at_epoch)` in first place they accept a session of an unknown user, because `revoked_at_epoch` is empty for an open session. An additional index does not help if it comes second. Details: [DATA-001](../data-001-order-creator-key/spec.md).

## Relationships

`users` 1 to many `auth_sessions` 1 to many `refresh_credentials`. The diagram is in [architecture.md](architecture.md#12-database-v11). The application never deletes a user. If somebody does it by hand, the database refuses it while a session exists.

## Transactions and locks

| Action | Inside one transaction | Locks, in this order |
|---|---|---|
| Request with an access token | Nothing is written. One query for session, user and role | None |
| Sign-in | Password check **before** it, without a transaction. Then: read user, password and state again, end the old session of this browser, insert session and token 1 | User, old session |
| Renewal | Read session, user and token. Mark token as used, insert the next one, raise `current_generation`. Or: end the session | Session, token |
| Repeat inside the window (10 seconds) | Reads session, user and both tokens again. Changes nothing. Session ended or user disabled: refused | Session, token |
| Sign-out | End the session | Session |
| Password change, reset, disabling | Change the user, end all open sessions by number, ascending | User, sessions |
| Cleanup | Delete at most 20 sessions, their tokens go with them | Sessions by end, tokens |

- **Search first, lock second.** The search for the digest is a read of its own. After the lock everything is read again with `FOR UPDATE`, because MySQL otherwise shows the state of the first read.
- **Two safeguards against two successors:** the lock on the session, and the unique key `(session_id, generation)`, if the lock is ever forgotten.
- **Why a renewal does not lock the user:** if the account is disabled at the same moment, that action waits for the session and then ends it. Every later request checks both again.
- **Commit, then answer.** A revocation is saved before the 401 goes out.
- A deadlock did not happen in the test. If MySQL reports one, the action is repeated once.

## Rules for the code

- Take the raw first token from `SecureRandom`, 32 bytes. Calculate each following one, see [architecture.md](architecture.md#4-refresh-token-and-rotation). Never store or log a raw value.
- To end all sessions of a person, read their numbers first, then update by primary key in ascending order. So only these rows are locked.
- A token without `sid` is valid only when the current role is `ROLE_DEMO`.

## How long rows are kept

| Row | Kept until |
|---|---|
| Session, open or ended | One day after `expires_at_epoch`, so at most 8 days after the sign-in |
| Token | As long as its session. A used token must stay known until the end, otherwise reuse is not recognised |

One day more than needed helps to answer a question such as "why was I signed out?".

## Cleanup

```sql
DELETE FROM auth_sessions
WHERE expires_at_epoch < ?          -- now minus one day
ORDER BY expires_at_epoch
LIMIT 20;                           -- the tokens go with them
```

- After a successful sign-in, in its own short transaction. A failure is logged and never stops the sign-in.
- Once an hour while the server is awake, repeated until fewer than 20 rows are deleted. The job does not wake a sleeping server and makes no request from outside.
- The clock alone is not enough, because the server sleeps most of the day.

## Migration and way back

| Question | Answer |
|---|---|
| What does V11 change? | Two new, empty tables. No existing table, row or index |
| Does an older server run with it? | Yes, tested. It does not know the tables |
| Way back | Switch the feature off, or redeploy the older server. The tables stay |
| Are the tables deleted? | Never as part of a way back. Later only with a migration of its own |
| MySQL 8.0 and 9.7 | The same SQL works on both |

## Tested in isolation, 2026-12-27

Two throwaway databases in memory, MySQL 9.7.4 (the live version) and 8.0.46, deleted afterwards.

| Check | Result |
|---|---|
| Tables created, valid rows accepted | Both |
| End before start, revoked without reason, unknown reason, same generation twice, same digest twice, unknown user | Refused by both |
| Check at a request, and search for a token | One row each, by a unique key |
| Cleanup | Uses `idx_auth_sessions_expires`, and no token without a session is left |
| Size | 59,800 tokens need 19 MB with indexes, about 0.32 KB each |
| Today's server on a database with V11 | Starts normally. Flyway notes that the database is newer |

### Simultaneous use, the same day

A small test program with the rules above, not the application. Fresh databases in memory, MySQL 8.0.46 and 9.7.4, the same result on both:

| Check | Result |
|---|---|
| 150 times ten renewals with the same token at once | One successor each time, the same for all ten |
| Window of 10 and of 30 seconds: last second and one second later | Same token, then the session ends. No time moved |
| Successor already used, or session ended, inside the window | Refused |
| Another server key | Not the stored digest, session ends |
| Renewal every 24 hours minus one second | 7 renewals, then the fixed end of 7 days |
| 24 hours without a renewal | Refused |
| 150 times renewal and password change at once | The session is always ended |
| 150 times sign-in with the old password and password change at once | No open session is left |
| A second successor without the lock | Refused by the unique key |
| Unknown user, unknown session, deleting a user with sessions | Refused |
| 12 at once for 8 seconds: sign-in, renewal, ending, cleanup | About 3,800 actions, no deadlock, no error. Renewal: median 26 ms, 99% below 65 ms |

**Not tested:** the entities of Hibernate, the real server, and Railway. That belongs to steps 7.1 and 7.2.
