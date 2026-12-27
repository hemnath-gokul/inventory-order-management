package com.inventory;

import com.inventory.service.AuthSessionService.OpenSession;
import com.inventory.service.SessionEndReason;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.EnumSource;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import org.springframework.dao.DataIntegrityViolationException;

import java.time.Duration;
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/** The rules of a session (FR-001, FR-002, FR-005, FR-006, FR-010, D9, D12) against a real MySQL. */
@ExtendWith(OutputCaptureExtension.class)
class AuthSessionIntegrationTest extends AbstractSessionTest {

    @Test
    void renewalGivesTheNextToken_andKeepsTheEndOfTheSession() {
        OpenSession first = open();
        CLOCK.advance(Duration.ofMinutes(20));

        OpenSession second = sessions.renew(first.refreshToken()).orElseThrow();

        assertThat(second.id()).isEqualTo(first.id());
        assertThat(second.userId()).isEqualTo(userId);
        assertThat(second.endsAtEpoch()).isEqualTo(first.endsAtEpoch());
        assertThat(second.refreshToken()).isNotEqualTo(first.refreshToken());
        assertThat(sessions.renew(second.refreshToken())).isPresent();
    }

    @Test
    void repeatInsideTheWindow_givesTheSameToken_andMovesNoTime() {
        OpenSession first = open();
        String next = sessions.renew(first.refreshToken()).orElseThrow().refreshToken();
        List<Map<String, Object>> before = allRows(first.id());

        CLOCK.advance(Duration.ofSeconds(5));
        assertThat(sessions.renew(first.refreshToken()).orElseThrow().refreshToken()).isEqualTo(next);
        CLOCK.advance(Duration.ofSeconds(4));
        assertThat(sessions.renew(first.refreshToken()).orElseThrow().refreshToken()).isEqualTo(next);
        assertThat(allRows(first.id())).isEqualTo(before);

        // The two repeats did not start the time again.
        CLOCK.advance(Duration.ofSeconds(1));
        assertThat(sessions.renew(first.refreshToken())).isEmpty();
        assertThat(endReason(first.id())).isEqualTo("REUSE");
        assertThat(sessions.renew(next)).isEmpty();
    }

    @Test
    void repeatIsRefused_onceTheNextTokenWasUsed() {
        OpenSession first = open();
        String second = sessions.renew(first.refreshToken()).orElseThrow().refreshToken();
        String third = sessions.renew(second).orElseThrow().refreshToken();

        assertThat(sessions.renew(first.refreshToken())).isEmpty();
        assertThat(endReason(first.id())).isEqualTo("REUSE");
        assertThat(sessions.renew(third)).isEmpty();
    }

    @Test
    void zeroSecondsMeansStrictRotation() {
        properties.setRecoverySeconds(0);
        OpenSession first = open();
        sessions.renew(first.refreshToken()).orElseThrow();

        assertThat(sessions.renew(first.refreshToken())).isEmpty();
        assertThat(endReason(first.id())).isEqualTo("REUSE");
    }

    @ParameterizedTest
    @EnumSource(value = SessionEndReason.class, names = "REUSE", mode = EnumSource.Mode.EXCLUDE)
    void noSecondChance_afterAnyEndOfTheSession(SessionEndReason reason) {
        OpenSession first = open();
        String next = sessions.renew(first.refreshToken()).orElseThrow().refreshToken();

        sessions.endById(first.id(), reason);

        assertThat(sessions.renew(first.refreshToken())).isEmpty();
        assertThat(sessions.renew(next)).isEmpty();
        assertThat(endReason(first.id())).isEqualTo(reason.name());
    }

    @Test
    void disabledAccountCannotRenewOrRepeat() {
        OpenSession first = open();
        String next = sessions.renew(first.refreshToken()).orElseThrow().refreshToken();
        jdbc.update("UPDATE users SET enabled = FALSE WHERE id = ?", userId);

        assertThat(sessions.renew(first.refreshToken())).isEmpty();
        assertThat(sessions.renew(next)).isEmpty();
        assertThat(sessions.openForBrowser(userId, HASH, null)).isEmpty();
        assertThat(sessions.openForApiClient(userId, HASH)).isEmpty();
    }

    @Test
    void idleLimitAndFixedEnd() {
        OpenSession idle = open();
        CLOCK.advance(Duration.ofHours(24));
        assertThat(sessions.renew(idle.refreshToken())).isEmpty();

        OpenSession active = open();
        String token = active.refreshToken();
        int renewals = 0;
        for (var next = sessions.renew(token); next.isPresent(); next = sessions.renew(token)) {
            token = next.get().refreshToken();
            assertThat(next.get().endsAtEpoch()).isEqualTo(active.endsAtEpoch());
            CLOCK.advance(Duration.ofHours(24).minusSeconds(1));
            renewals++;
        }
        assertThat(CLOCK.instant().getEpochSecond()).isGreaterThanOrEqualTo(active.endsAtEpoch());
        assertThat(renewals).isEqualTo(8);
    }

    @Test
    void anotherSignInInTheSameBrowserEndsTheSessionBeforeIt() {
        OpenSession before = open();
        OpenSession otherBrowser = open();

        OpenSession after = sessions.openForBrowser(userId, HASH, before.refreshToken()).orElseThrow();

        assertThat(endReason(before.id())).isEqualTo("REPLACED");
        assertThat(endReason(otherBrowser.id())).isNull();
        assertThat(sessions.renew(after.refreshToken())).isPresent();
    }

    @Test
    void aChangedPasswordStopsASignInThatCheckedTheOldOne() {
        assertThat(sessions.openForBrowser(userId, "older-hash", null)).isEmpty();
        assertThat(sessions.openForApiClient(userId, "older-hash")).isEmpty();
        assertThat(count("SELECT COUNT(*) FROM auth_sessions WHERE user_id = ?", userId)).isZero();
    }

    @Test
    void apiClientHasNoRenewalToken_andOneSessionCanEndTwice() {
        OpenSession script = sessions.openForApiClient(userId, HASH).orElseThrow();
        assertThat(script.refreshToken()).isNull();
        assertThat(script.endsAtEpoch()).isEqualTo(CLOCK.instant().getEpochSecond() + 900);

        OpenSession browser = open();
        sessions.endByToken(browser.refreshToken(), SessionEndReason.LOGOUT);
        sessions.endByToken(browser.refreshToken(), SessionEndReason.REPLACED);
        sessions.endByToken(null, SessionEndReason.LOGOUT);
        assertThat(endReason(browser.id())).isEqualTo("LOGOUT");
        assertThat(endReason(script.id())).isNull();
    }

    @Test
    void endingAllSessionsAlsoFindsOneThatOpenedAfterTheTransactionBegan() {
        OpenSession existing = open();
        OpenSession[] late = new OpenSession[1];

        transaction().executeWithoutResult(status -> {
            // The first read decides what a normal read sees until the end of this transaction.
            jdbc.queryForObject("SELECT password_hash FROM users WHERE id = ?", String.class, userId);
            late[0] = open();
            jdbc.update("UPDATE users SET password_hash = 'new-hash' WHERE id = ?", userId);
            sessions.endAllOf(userId, SessionEndReason.PASSWORD_CHANGE);
        });

        assertThat(endReason(existing.id())).isEqualTo("PASSWORD_CHANGE");
        assertThat(endReason(late[0].id())).isEqualTo("PASSWORD_CHANGE");
    }

    @Test
    void cleanupRemovesOnlySessionsThatEndedMoreThanADayAgo() {
        for (int i = 0; i < 21; i++) {
            open();
        }
        CLOCK.advance(Duration.ofDays(8));
        OpenSession fresh = open();
        assertThat(sessions.purgeSome()).isZero();

        CLOCK.advance(Duration.ofSeconds(1));
        assertThat(sessions.purgeSome()).isEqualTo(20);
        sessions.purgeAll();

        assertThat(jdbc.queryForList("SELECT id FROM auth_sessions WHERE user_id = ?", Long.class, userId))
                .containsExactly(fresh.id());
        assertThat(count("SELECT COUNT(*) FROM refresh_credentials c LEFT JOIN auth_sessions s ON s.id = c.session_id "
                + "WHERE s.id IS NULL")).isZero();
    }

    @Test
    void theDatabaseRefusesWrongRows() {
        OpenSession session = open();
        String insertSession = "INSERT INTO auth_sessions (user_id, created_at_epoch, expires_at_epoch, "
                + "current_generation, revoked_at_epoch, revoke_reason) VALUES (?, 100, ?, ?, ?, ?)";
        refused(insertSession, 999_999_999L, 200, 1, null, null);
        refused(insertSession, userId, 100, 1, null, null);
        refused(insertSession, userId, 200, 0, null, null);
        refused(insertSession, userId, 200, 1, 150, null);
        refused(insertSession, userId, 200, 1, 150, "OTHER");

        String insertToken = "INSERT INTO refresh_credentials (session_id, generation, digest, issued_at_epoch, "
                + "consumed_at_epoch) VALUES (?, ?, ?, 100, ?)";
        refused(insertToken, 999_999_999L, 1, "a".repeat(64), null);
        refused(insertToken, session.id(), 1, "b".repeat(64), null);
        refused(insertToken, session.id(), 0, "c".repeat(64), null);
        refused(insertToken, session.id(), 2, "d".repeat(64), 99);
        String stored = jdbc.queryForObject(
                "SELECT digest FROM refresh_credentials WHERE session_id = ?", String.class, session.id());
        refused(insertToken, session.id(), 2, stored, null);
        refused("DELETE FROM users WHERE id = ?", userId);
    }

    @Test
    void neitherDatabaseNorLogContainsAToken(CapturedOutput output) {
        OpenSession first = open();
        String second = sessions.renew(first.refreshToken()).orElseThrow().refreshToken();
        sessions.renew(first.refreshToken()).orElseThrow();
        sessions.renew(second).orElseThrow();
        sessions.renew(first.refreshToken());

        assertThat(output).contains("Renewal repeated", "session ended: session=" + first.id());
        for (String token : List.of(first.refreshToken(), second)) {
            assertThat(output.getAll()).doesNotContain(token);
            assertThat(allRows(first.id()).toString()).doesNotContain(token);
        }
        assertThat(first.toString()).doesNotContain(first.refreshToken());
    }

    private void refused(String sql, Object... args) {
        assertThatThrownBy(() -> jdbc.update(sql, args)).as(sql + " " + List.of(args.length))
                .isInstanceOf(org.springframework.dao.DataAccessException.class)
                .satisfies(ex -> assertThat(ex).isInstanceOfAny(DataIntegrityViolationException.class,
                        org.springframework.jdbc.UncategorizedSQLException.class));
    }

    private List<Map<String, Object>> allRows(long sessionId) {
        return jdbc.queryForList("SELECT * FROM auth_sessions s JOIN refresh_credentials c ON c.session_id = s.id "
                + "WHERE s.id = ? ORDER BY c.generation", sessionId);
    }
}
