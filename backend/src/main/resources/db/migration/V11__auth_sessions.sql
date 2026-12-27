-- Signed-in browsers and their single-use renewal tokens (specs/001-refresh-tokens/data-model.md).
-- Only digests are stored. Times are UTC epoch seconds, as in V8.
-- Keep idx_auth_sessions_user on user_id alone: since MySQL 9.6 a foreign key is checked with the first
-- index that starts with its column, and skipped if another column of that index is NULL (DATA-001).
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
