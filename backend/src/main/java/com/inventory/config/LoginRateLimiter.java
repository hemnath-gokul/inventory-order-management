package com.inventory.config;

import com.inventory.exception.RateLimitExceededException;
import lombok.Getter;
import lombok.Setter;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.stereotype.Component;

import java.time.Instant;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Simple in-memory sliding-window login rate limiter keyed by client IP and email.
 */
@Slf4j
@Getter
@Setter
@Component
@ConfigurationProperties(prefix = "app.security.login-rate-limit")
public class LoginRateLimiter {

    private boolean enabled = true;
    private int maxAttempts = 5;
    private long windowSeconds = 900;
    private long lockSeconds = 900;

    private final Map<String, AttemptWindow> attempts = new ConcurrentHashMap<>();

    public void checkAllowed(String clientIp, String email) {
        if (!enabled) {
            return;
        }
        String key = buildKey(clientIp, email);
        long now = Instant.now().getEpochSecond();
        AttemptWindow window = attempts.get(key);
        if (window == null) {
            return;
        }
        synchronized (window) {
            if (window.lockedUntilEpoch > now) {
                long remaining = window.lockedUntilEpoch - now;
                throw new RateLimitExceededException(
                        "Too many failed login attempts. Please try again in " + remaining + " seconds.",
                        remaining);
            }
            if (now - window.windowStartEpoch > windowSeconds) {
                attempts.remove(key, window);
            }
        }
    }

    public void recordFailure(String clientIp, String email) {
        if (!enabled) {
            return;
        }
        pruneStaleIfNeeded();
        String key = buildKey(clientIp, email);
        long now = Instant.now().getEpochSecond();

        AttemptWindow window = attempts.computeIfAbsent(key, k -> new AttemptWindow(now));
        synchronized (window) {
            if (now - window.windowStartEpoch > windowSeconds && window.lockedUntilEpoch <= now) {
                window.windowStartEpoch = now;
                window.count = 0;
                window.lockedUntilEpoch = 0;
            }
            window.count++;
            if (window.count >= maxAttempts) {
                window.lockedUntilEpoch = now + lockSeconds;
                log.warn("Login locked due to repeated failures: email={}, ip={}, lockSeconds={}",
                        email, clientIp, lockSeconds);
            }
        }
    }

    public void reset(String clientIp, String email) {
        attempts.remove(buildKey(clientIp, email));
    }

    public void clearAll() {
        attempts.clear();
    }

    private String buildKey(String clientIp, String email) {
        String ip = (clientIp == null || clientIp.isBlank()) ? "unknown" : clientIp.trim();
        String account = (email == null || email.isBlank()) ? "unknown" : email.trim().toLowerCase();
        return ip + "|" + account;
    }

    private void pruneStaleIfNeeded() {
        if (attempts.size() < 1000) {
            return;
        }
        long now = Instant.now().getEpochSecond();
        attempts.entrySet().removeIf(entry -> {
            AttemptWindow w = entry.getValue();
            return w.lockedUntilEpoch <= now && (now - w.windowStartEpoch) > windowSeconds;
        });
    }

    private static final class AttemptWindow {
        long windowStartEpoch;
        int count;
        long lockedUntilEpoch;

        AttemptWindow(long windowStartEpoch) {
            this.windowStartEpoch = windowStartEpoch;
        }
    }
}
