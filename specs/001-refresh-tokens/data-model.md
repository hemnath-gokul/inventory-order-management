# Proposed MySQL schema

Checked against `V1` to `V10`. The next free version is **V11**. Check again before writing it. Keys are `BIGINT AUTO_INCREMENT` and names follow `pk_`, `fk_`, `uk_`, `idx_`, as in the existing migrations.

**`auth_sessions`**

| Column | Type | Notes |
|---|---|---|
| id | BIGINT PK | |
| user_id | BIGINT | FK to `users(id)`, indexed with `revoked_at_epoch` |
| created_at_epoch | BIGINT | UTC seconds |
| expires_at_epoch | BIGINT | UTC seconds, indexed, never extended |
| revoked_at_epoch | BIGINT NULL | |
| revoke_reason | VARCHAR(30) NULL | LOGOUT, PASSWORD_CHANGE, ADMIN_RESET, REUSE |

**`refresh_credentials`**

| Column | Type | Notes |
|---|---|---|
| id | BIGINT PK | |
| session_id | BIGINT | FK to `auth_sessions(id)`, indexed |
| digest | CHAR(64) | SHA-256 hex, unique |
| issued_at_epoch | BIGINT | |
| consumed_at_epoch | BIGINT NULL | |

Changes from the pack: plural table names and epoch-second columns, both to match the repository (`users`, `login_attempts`).

## Rules

- Use a cryptographically random opaque refresh value from a standard secure generator. Persist only its digest. Do not store raw cookie values.
- Keep consumed digests until the parent expires, to recognize reuse. Purge expired rows in bounded batches, children first. `LoginRateLimiter.purgeExpired` is the existing pattern for a scheduled cleanup.
- Lock the account, session and credential in consistent order. Re-read status inside the transaction. Consume and insert a successor atomically.
- For reuse, commit revocation before returning 401 so exception rollback cannot undo it. `LoginRateLimiter` solves the same problem with `REQUIRES_NEW`.
- A session from `/login` (API clients) has no refresh credential and ends when its access token expires. One from `/session` (browsers) has credentials and lasts up to 7 days.
- Include a session identifier in regular access tokens. Check current account and session state on protected requests.
- A demo token has no session identifier. Accept that only when the account's current role is `ROLE_DEMO`.
- Serialize password changes and admin resets with renewal.
- Test against MySQL, including transaction rollback.
