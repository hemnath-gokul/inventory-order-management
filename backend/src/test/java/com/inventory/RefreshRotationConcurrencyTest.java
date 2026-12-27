package com.inventory;

import com.inventory.service.AuthSessionService.OpenSession;
import com.inventory.service.SessionEndReason;
import org.junit.jupiter.api.Test;

import java.time.Duration;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashSet;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.concurrent.Callable;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;

import static org.assertj.core.api.Assertions.assertThat;

/** Several requests at the same moment (FR-006). Every thread commits, like a real request. */
class RefreshRotationConcurrencyTest extends AbstractSessionTest {

    private static final int ROUNDS = 20;

    @Test
    void tenRenewalsAtOnce_giveOneNextToken() throws Exception {
        for (int round = 0; round < ROUNDS; round++) {
            OpenSession session = open();
            List<Optional<OpenSession>> answers =
                    together(Collections.nCopies(10, () -> sessions.renew(session.refreshToken())));

            Set<String> tokens = new HashSet<>();
            answers.forEach(answer -> tokens.add(answer.orElseThrow().refreshToken()));
            assertThat(tokens).hasSize(1);
            assertThat(count("SELECT COUNT(*) FROM refresh_credentials WHERE session_id = ?", session.id())).isEqualTo(2);
            assertThat(endReason(session.id())).isNull();
        }
    }

    @Test
    void withStrictRotation_onlyOneOfTwoSucceeds() throws Exception {
        properties.setRecoverySeconds(0);
        for (int round = 0; round < ROUNDS; round++) {
            OpenSession session = open();
            List<Optional<OpenSession>> answers =
                    together(Collections.nCopies(2, () -> sessions.renew(session.refreshToken())));

            assertThat(answers.stream().filter(Optional::isPresent)).hasSize(1);
            assertThat(endReason(session.id())).isEqualTo("REUSE");
        }
    }

    @Test
    void passwordChangeAtTheSameMoment_leavesNoOpenSession() throws Exception {
        for (int round = 0; round < ROUNDS; round++) {
            OpenSession session = open();
            String newHash = "hash-" + round;
            String oldHash = jdbc.queryForObject("SELECT password_hash FROM users WHERE id = ?", String.class, userId);
            together(List.of(
                    () -> sessions.renew(session.refreshToken()),
                    () -> sessions.openForBrowser(userId, oldHash, null),
                    () -> sessions.openForApiClient(userId, oldHash),
                    () -> {
                        transaction().executeWithoutResult(status -> {
                            jdbc.queryForObject("SELECT password_hash FROM users WHERE id = ?", String.class, userId);
                            jdbc.update("UPDATE users SET password_hash = ? WHERE id = ?", newHash, userId);
                            sessions.endAllOf(userId, SessionEndReason.PASSWORD_CHANGE);
                        });
                        return Optional.empty();
                    }));

            assertThat(count("SELECT COUNT(*) FROM auth_sessions WHERE user_id = ? AND revoked_at_epoch IS NULL",
                    userId)).as("open sessions in round " + round).isZero();
            jdbc.update("UPDATE users SET password_hash = ? WHERE id = ?", HASH, userId);
        }
    }

    @Test
    void signInRenewalEndingAndCleanupTogether_failNothing() throws Exception {
        for (int i = 0; i < 40; i++) {
            open();
        }
        CLOCK.advance(Duration.ofDays(8).plusSeconds(1));
        List<Callable<Object>> work = new ArrayList<>();
        for (int i = 0; i < 12; i++) {
            int kind = i;
            work.add(() -> {
                for (int n = 0; n < 15; n++) {
                    OpenSession session = open();
                    String next = sessions.renew(session.refreshToken()).orElseThrow().refreshToken();
                    if (kind % 3 == 0) {
                        sessions.endByToken(next, SessionEndReason.LOGOUT);
                    } else if (kind % 3 == 1) {
                        sessions.purgeSome();
                    } else {
                        assertThat(sessions.renew(session.refreshToken()).orElseThrow().refreshToken()).isEqualTo(next);
                    }
                }
                return Optional.empty();
            });
        }
        together(work);

        assertThat(count("SELECT COUNT(*) FROM auth_sessions WHERE user_id = ?", userId)).isEqualTo(180);
        assertThat(count("SELECT COUNT(*) FROM auth_sessions WHERE revoke_reason = 'REUSE'")).isZero();
    }

    private static <T> List<T> together(List<? extends Callable<? extends T>> work) throws Exception {
        CountDownLatch start = new CountDownLatch(1);
        try (ExecutorService pool = Executors.newFixedThreadPool(work.size())) {
            List<Future<T>> running = new ArrayList<>();
            for (Callable<? extends T> item : work) {
                running.add(pool.submit(() -> {
                    start.await();
                    return item.call();
                }));
            }
            start.countDown();
            List<T> results = new ArrayList<>();
            for (Future<T> one : running) {
                results.add(one.get());
            }
            return results;
        }
    }
}
