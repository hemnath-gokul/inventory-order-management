package com.inventory;

import com.inventory.config.LoginRateLimiter;
import com.inventory.exception.RateLimitExceededException;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.PlatformTransactionManager;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

@SpringBootTest
class LoginRateLimiterPersistenceTest extends AbstractMySqlIntegrationTest {

    private static final String IP = "192.0.2.44";
    private static final String EMAIL = "persist.test@inventory.local";
    private static final Instant T0 = Instant.parse("2026-01-01T00:00:00Z");

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @Autowired
    private PlatformTransactionManager transactionManager;

    @BeforeEach
    @AfterEach
    void clean() {
        jdbcTemplate.update("DELETE FROM login_attempts");
    }

    @Test
    void lockSurvivesAFreshLimiterInstance_simulatingARestart() {
        LoginRateLimiter beforeRestart = limiterAt(T0);
        for (int i = 0; i < 5; i++) {
            beforeRestart.recordFailure(IP, EMAIL);
        }

        LoginRateLimiter afterRestart = limiterAt(T0.plusSeconds(60));
        assertThatThrownBy(() -> afterRestart.checkAllowed(IP, EMAIL))
                .isInstanceOf(RateLimitExceededException.class)
                .satisfies(ex -> assertThat(((RateLimitExceededException) ex).getRetryAfterSeconds())
                        .isEqualTo(840));
    }

    @Test
    void lockExpiresAfterLockSeconds_andKeyIsCaseInsensitive() {
        LoginRateLimiter limiter = limiterAt(T0);
        for (int i = 0; i < 5; i++) {
            limiter.recordFailure(IP, EMAIL.toUpperCase());
        }
        assertThatThrownBy(() -> limiter.checkAllowed(IP, EMAIL))
                .isInstanceOf(RateLimitExceededException.class);

        limiter.setClock(fixed(T0.plusSeconds(901)));
        assertThatCode(() -> limiter.checkAllowed(IP, EMAIL)).doesNotThrowAnyException();
    }

    @Test
    void failuresOutsideTheWindowStartANewCount() {
        LoginRateLimiter limiter = limiterAt(T0);
        for (int i = 0; i < 4; i++) {
            limiter.recordFailure(IP, EMAIL);
        }
        limiter.setClock(fixed(T0.plusSeconds(1000)));
        limiter.recordFailure(IP, EMAIL);

        assertThatCode(() -> limiter.checkAllowed(IP, EMAIL)).doesNotThrowAnyException();
        assertThat(failureCount()).isEqualTo(1);
    }

    @Test
    void resetRemovesTheRecord() {
        LoginRateLimiter limiter = limiterAt(T0);
        limiter.recordFailure(IP, EMAIL);
        limiter.reset(IP, EMAIL);

        assertThat(jdbcTemplate.queryForObject("SELECT COUNT(*) FROM login_attempts", Integer.class)).isZero();
    }

    @Test
    void purgeExpired_removesStaleRowsButKeepsActiveLocks() {
        LoginRateLimiter limiter = limiterAt(T0);
        limiter.recordFailure("198.51.100.1", "stale@inventory.local");
        for (int i = 0; i < 5; i++) {
            limiter.recordFailure(IP, EMAIL);
        }
        limiter.setLockSeconds(3600);
        limiter.recordFailure(IP, EMAIL);

        limiter.setClock(fixed(T0.plusSeconds(1000)));
        assertThat(limiter.purgeExpired()).isEqualTo(1);
        assertThatThrownBy(() -> limiter.checkAllowed(IP, EMAIL))
                .isInstanceOf(RateLimitExceededException.class);
    }

    @Test
    void concurrentFailuresAreEachCounted() throws Exception {
        LoginRateLimiter limiter = limiterAt(T0);
        limiter.setMaxAttempts(100);
        int threads = 16;
        ExecutorService pool = Executors.newFixedThreadPool(threads);
        CountDownLatch start = new CountDownLatch(1);
        List<Future<?>> futures = new ArrayList<>();
        try {
            for (int i = 0; i < threads; i++) {
                futures.add(pool.submit(() -> {
                    start.await();
                    limiter.recordFailure(IP, EMAIL);
                    return null;
                }));
            }
            start.countDown();
            for (Future<?> f : futures) {
                f.get();
            }
        } finally {
            pool.shutdownNow();
        }
        assertThat(failureCount()).isEqualTo(threads);
    }

    @Test
    void veryLongEmailsAreHashedToFitTheKeyColumn() {
        String longEmail = "a".repeat(400) + "@inventory.local";
        LoginRateLimiter limiter = limiterAt(T0);
        for (int i = 0; i < 5; i++) {
            limiter.recordFailure(IP, longEmail);
        }
        assertThatThrownBy(() -> limiter.checkAllowed(IP, longEmail))
                .isInstanceOf(RateLimitExceededException.class);
    }

    private int failureCount() {
        return jdbcTemplate.queryForObject(
                "SELECT failure_count FROM login_attempts WHERE attempt_key = ?",
                Integer.class, IP + "|" + EMAIL);
    }

    private LoginRateLimiter limiterAt(Instant instant) {
        LoginRateLimiter limiter = new LoginRateLimiter(jdbcTemplate, transactionManager);
        limiter.setClock(fixed(instant));
        return limiter;
    }

    private static Clock fixed(Instant instant) {
        return Clock.fixed(instant, ZoneOffset.UTC);
    }
}
