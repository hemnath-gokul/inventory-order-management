# Proposed MySQL schema (V11)

**2026-12-27. A proposal, not applied, and there is no migration file.** Checked against `V1` to `V10`, so the next free version is **V11**. Check again before writing it. The reasons are in [architecture.md](architecture.md), sections 9 and 12.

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

**Keep `idx_auth_sessions_user` on `user_id` alone.** With `(user_id, revoked_at_epoch)` as the only index, MySQL 9.7.4 accepted a session of an unknown user, because `revoked_at_epoch` is empty for an open session. Found in the test below.

## Relationships

`users` 1 to many `auth_sessions` 1 to many `refresh_credentials`. The diagram is in [architecture.md](architecture.md#12-database-v11). The application never deletes a user. If somebody does it by hand, the database refuses it while a session exists.

## Rules for the code

- Take the raw first token from `SecureRandom`, 32 bytes. Calculate each following one, see [architecture.md](architecture.md#4-refresh-token-and-rotation). Never store or log a raw value.
- Lock in this order: user, session, token. Read again after the lock, with `FOR UPDATE`.
- Rotation is one transaction: mark the token as used, insert the next one, raise `current_generation`.
- For reuse, commit the revocation before answering 401.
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

**Not tested:** the entities of Hibernate, locks under load, and Railway. That belongs to steps 7.1 and 7.2.
