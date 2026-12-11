-- Durable store for the login rate limiter, so lockouts survive restarts and
-- redeploys and are shared across instances. One row per (client IP, email) key.
-- Times are stored as UTC epoch seconds to avoid session time zone surprises.
CREATE TABLE login_attempts (
    attempt_key        VARCHAR(320) NOT NULL,
    window_start_epoch BIGINT       NOT NULL,
    failure_count      INT          NOT NULL DEFAULT 0,
    locked_until_epoch BIGINT       NOT NULL DEFAULT 0,
    updated_at_epoch   BIGINT       NOT NULL,
    PRIMARY KEY (attempt_key),
    INDEX idx_login_attempts_updated (updated_at_epoch)
);
