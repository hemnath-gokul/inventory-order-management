package com.inventory.config;

import com.inventory.exception.RateLimitExceededException;
import lombok.Getter;
import lombok.Setter;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.dao.CannotAcquireLockException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.TransactionTemplate;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.Clock;
import java.util.HexFormat;
import java.util.List;
import java.util.Locale;

/**
 * Login rate limiter backed by the {@code login_attempts} MySQL table, keyed by client IP and email.
 *
 * <p>State lives in the database rather than in memory, so a lockout survives restarts and
 * redeploys and is shared by every backend instance. Writes run in their own transaction
 * ({@code REQUIRES_NEW}) because login runs inside a read-only transaction and its failure
 * path throws, which would otherwise roll the failure count back.
 */
@Slf4j
@Component
@ConfigurationProperties(prefix = "app.security.login-rate-limit")
public class LoginRateLimiter {

    /** Longest key that fits the {@code attempt_key} column; longer keys are hashed. */
    private static final int MAX_KEY_LENGTH = 320;
    private static final int MAX_LOCK_RETRIES = 3;

    @Getter @Setter private boolean enabled = true;
    @Getter @Setter private int maxAttempts = 5;
    @Getter @Setter private long windowSeconds = 900;
    @Getter @Setter private long lockSeconds = 900;

    private final JdbcTemplate jdbcTemplate;
    private final TransactionTemplate writeTx;
    /** Overridable for tests. */
    @Setter private Clock clock = Clock.systemUTC();

    public LoginRateLimiter(JdbcTemplate jdbcTemplate, PlatformTransactionManager transactionManager) {
        this.jdbcTemplate = jdbcTemplate;
        this.writeTx = new TransactionTemplate(transactionManager);
        this.writeTx.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
    }

    public void checkAllowed(String clientIp, String email) {
        if (!enabled) {
            return;
        }
        long now = now();
        List<Long> lockedUntil = jdbcTemplate.queryForList(
                "SELECT locked_until_epoch FROM login_attempts WHERE attempt_key = ?",
                Long.class, buildKey(clientIp, email));
        if (!lockedUntil.isEmpty() && lockedUntil.get(0) > now) {
            long remaining = lockedUntil.get(0) - now;
            throw new RateLimitExceededException(
                    "Too many failed login attempts. Please try again in " + remaining + " seconds.",
                    remaining);
        }
    }

    public void recordFailure(String clientIp, String email) {
        if (!enabled) {
            return;
        }
        String key = buildKey(clientIp, email);
        for (int attempt = 1; ; attempt++) {
            try {
                writeTx.executeWithoutResult(status -> incrementFailure(key, clientIp, email));
                return;
            } catch (CannotAcquireLockException ex) {
                // InnoDB can pick a deadlock victim when the same key is hit concurrently; retry briefly.
                if (attempt >= MAX_LOCK_RETRIES) {
                    throw ex;
                }
            }
        }
    }

    private void incrementFailure(String key, String clientIp, String email) {
        long now = now();
        // Create the row or take an exclusive lock on the existing one in a single statement, so
        // concurrent failures for the same key queue up instead of upgrading a shared lock.
        jdbcTemplate.update(
                "INSERT INTO login_attempts "
                        + "(attempt_key, window_start_epoch, failure_count, locked_until_epoch, updated_at_epoch) "
                        + "VALUES (?, ?, 0, 0, ?) "
                        + "ON DUPLICATE KEY UPDATE attempt_key = attempt_key",
                key, now, now);
        AttemptWindow window = jdbcTemplate.queryForObject(
                "SELECT window_start_epoch, failure_count, locked_until_epoch "
                        + "FROM login_attempts WHERE attempt_key = ? FOR UPDATE",
                (rs, i) -> new AttemptWindow(rs.getLong(1), rs.getInt(2), rs.getLong(3)),
                key);

        long windowStart = window.windowStartEpoch();
        int count = window.count();
        long lockedUntil = window.lockedUntilEpoch();
        if (now - windowStart > windowSeconds && lockedUntil <= now) {
            windowStart = now;
            count = 0;
            lockedUntil = 0;
        }
        count++;
        if (count >= maxAttempts) {
            lockedUntil = now + lockSeconds;
            log.warn("Login locked due to repeated failures: email={}, ip={}, lockSeconds={}",
                    email, clientIp, lockSeconds);
        }
        jdbcTemplate.update(
                "UPDATE login_attempts SET window_start_epoch = ?, failure_count = ?, "
                        + "locked_until_epoch = ?, updated_at_epoch = ? WHERE attempt_key = ?",
                windowStart, count, lockedUntil, now, key);
    }

    public void reset(String clientIp, String email) {
        String key = buildKey(clientIp, email);
        writeTx.executeWithoutResult(status ->
                jdbcTemplate.update("DELETE FROM login_attempts WHERE attempt_key = ?", key));
    }

    public void clearAll() {
        writeTx.executeWithoutResult(status -> jdbcTemplate.update("DELETE FROM login_attempts"));
    }

    /**
     * Removes rows whose window has passed and that are not locked. Safe to run on every instance.
     *
     * @return number of rows removed
     */
    @Scheduled(fixedDelayString = "${app.security.login-rate-limit.cleanup-interval-ms:3600000}",
            initialDelayString = "${app.security.login-rate-limit.cleanup-interval-ms:3600000}")
    public int purgeExpired() {
        long now = now();
        Integer removed = writeTx.execute(status -> jdbcTemplate.update(
                "DELETE FROM login_attempts WHERE locked_until_epoch <= ? AND window_start_epoch < ?",
                now, now - windowSeconds));
        int count = removed == null ? 0 : removed;
        if (count > 0) {
            log.debug("Purged {} expired login attempt record(s)", count);
        }
        return count;
    }

    private long now() {
        return clock.instant().getEpochSecond();
    }

    private String buildKey(String clientIp, String email) {
        String ip = (clientIp == null || clientIp.isBlank()) ? "unknown" : clientIp.trim();
        String account = (email == null || email.isBlank()) ? "unknown" : email.trim().toLowerCase(Locale.ROOT);
        String key = ip + "|" + account;
        return key.length() <= MAX_KEY_LENGTH ? key : "sha256|" + sha256Hex(key);
    }

    private static String sha256Hex(String value) {
        try {
            byte[] digest = MessageDigest.getInstance("SHA-256").digest(value.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(digest);
        } catch (NoSuchAlgorithmException ex) {
            throw new IllegalStateException("SHA-256 not available", ex);
        }
    }

    private record AttemptWindow(long windowStartEpoch, int count, long lockedUntilEpoch) {
    }
}
