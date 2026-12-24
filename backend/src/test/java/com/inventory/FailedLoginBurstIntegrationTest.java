package com.inventory;

import com.inventory.config.LoginRateLimiter;
import com.inventory.dto.LoginRequest;
import com.inventory.service.AuthService;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.security.authentication.BadCredentialsException;

import java.util.List;
import java.util.concurrent.Callable;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.stream.IntStream;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.catchThrowable;

/** With one transaction around the whole login, each failure needed two connections and they blocked each other. */
@SpringBootTest(properties = {
        "spring.datasource.hikari.maximum-pool-size=2",
        "spring.datasource.hikari.connection-timeout=5000"})
class FailedLoginBurstIntegrationTest extends AbstractMySqlIntegrationTest {

    @Autowired
    private AuthService authService;

    @Autowired
    private LoginRateLimiter loginRateLimiter;

    @AfterEach
    void clearAttempts() {
        loginRateLimiter.clearAll();
    }

    @Test
    void manyFailedLoginsAtOnce_allGetTheNormalAnswer() throws Exception {
        List<Callable<Throwable>> logins = IntStream.range(0, 12)
                .<Callable<Throwable>>mapToObj(i -> () -> catchThrowable(() -> authService.login(
                        new LoginRequest("nobody" + i + "@inventory.local", "WrongPass1"), "203.0.113.20")))
                .toList();

        try (ExecutorService pool = Executors.newFixedThreadPool(12)) {
            for (var result : pool.invokeAll(logins)) {
                assertThat(result.get()).isInstanceOf(BadCredentialsException.class);
            }
        }
    }
}
