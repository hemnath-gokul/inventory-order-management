package com.inventory;

import com.inventory.config.SessionProperties;
import com.inventory.service.AuthSessionService;
import com.inventory.service.AuthSessionService.OpenSession;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.context.annotation.Primary;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

/** One user with saved sessions, no surrounding test transaction, and a clock that tests can move. */
@SpringBootTest(properties = {"app.sessions.enabled=true", "app.demo.enabled=true",
        "app.demo.email=demo@stockledger.test"})
@AutoConfigureMockMvc
@Import(AbstractSessionTest.TestClock.class)
abstract class AbstractSessionTest extends AbstractMySqlIntegrationTest {

    static final String EMAIL = "session.tester@inventory.local";
    static final String HASH = "not-a-real-hash";
    static final MovableClock CLOCK = new MovableClock();

    @Autowired AuthSessionService sessions;
    @Autowired SessionProperties properties;
    @Autowired JdbcTemplate jdbc;
    @Autowired PlatformTransactionManager transactionManager;

    long userId;

    @TestConfiguration(proxyBeanMethods = false)
    static class TestClock {
        @Bean
        @Primary
        MovableClock movableClock() {
            return CLOCK;
        }
    }

    @BeforeEach
    void createUser() {
        jdbc.update("INSERT INTO users (full_name, email, password_hash, role_id, enabled, created_at, updated_at) "
                + "SELECT 'Session Tester', ?, ?, id, TRUE, NOW(), NOW() FROM roles WHERE name = 'ROLE_EMPLOYEE'",
                EMAIL, HASH);
        userId = jdbc.queryForObject("SELECT id FROM users WHERE email = ?", Long.class, EMAIL);
    }

    @AfterEach
    void removeUser() {
        properties.setRecoverySeconds(10);
        jdbc.update("DELETE FROM auth_sessions WHERE user_id = ?", userId);
        jdbc.update("DELETE FROM users WHERE id = ?", userId);
    }

    OpenSession open() {
        return sessions.openForBrowser(userId, HASH, null).orElseThrow();
    }

    String endReason(long sessionId) {
        return jdbc.queryForObject("SELECT revoke_reason FROM auth_sessions WHERE id = ?", String.class, sessionId);
    }

    int count(String sql, Object... args) {
        return jdbc.queryForObject(sql, Integer.class, args);
    }

    TransactionTemplate transaction() {
        return new TransactionTemplate(transactionManager);
    }
}
