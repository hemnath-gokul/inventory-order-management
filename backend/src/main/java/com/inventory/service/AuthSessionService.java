package com.inventory.service;

import com.inventory.config.SessionProperties;
import lombok.extern.slf4j.Slf4j;
import org.springframework.dao.CannotAcquireLockException;
import org.springframework.dao.support.DataAccessUtils;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.support.GeneratedKeyHolder;
import org.springframework.jdbc.support.KeyHolder;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.security.core.userdetails.User;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.security.core.userdetails.UsernameNotFoundException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.TransactionTemplate;

import java.sql.PreparedStatement;
import java.time.Clock;
import java.util.List;
import java.util.Optional;
import java.util.function.Supplier;

/**
 * Opens, renews and ends signed-in sessions. The rules are in specs/001-refresh-tokens/data-model.md.
 *
 * <p>It uses SQL directly, like {@link com.inventory.config.LoginRateLimiter}: every decision must be made on
 * rows read after the lock, and an entity that Hibernate already knows would not be read again.
 * Locks are always taken in the order user, session, token.
 */
@Slf4j
@Service
public class AuthSessionService {

    private static final int MAX_LOCK_RETRIES = 3;
    private static final int PURGE_BATCH = 20;
    private static final long KEEP_AFTER_END_SECONDS = 86_400;

    private final JdbcTemplate jdbc;
    private final TransactionTemplate newTx;
    private final RefreshTokens tokens;
    private final SessionProperties properties;
    private final Clock clock;

    public AuthSessionService(JdbcTemplate jdbc, PlatformTransactionManager transactionManager, RefreshTokens tokens,
            SessionProperties properties, Clock clock) {
        this.jdbc = jdbc;
        this.newTx = new TransactionTemplate(transactionManager);
        // Its own transaction, so a decision to end a session is saved whatever the caller does next.
        this.newTx.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
        this.tokens = tokens;
        this.properties = properties;
        this.clock = clock;
    }

    /** A session and the renewal token for its browser. {@code refreshToken} is null for API clients. */
    public record OpenSession(long id, long userId, long endsAtEpoch, String refreshToken) {
        @Override
        public String toString() {
            return "OpenSession[id=" + id + ", userId=" + userId + "]";
        }
    }

    /**
     * Opens a session for a browser and ends the one it had before. Empty when the account was disabled or
     * the password changed since the caller checked it.
     */
    public Optional<OpenSession> openForBrowser(long userId, String checkedPasswordHash, String previousToken) {
        return inNewTx(() -> {
            if (!stillAllowed(userId, checkedPasswordHash)) {
                return Optional.empty();
            }
            findByToken(previousToken).ifPresent(found -> end(found.sessionId(), SessionEndReason.REPLACED));
            long now = now();
            long endsAt = now + properties.getMaxSeconds();
            long id = insertSession(userId, now, endsAt, 1);
            String token = tokens.first();
            insertToken(id, 1, token, now);
            return Optional.of(new OpenSession(id, userId, endsAt, token));
        });
    }

    /** Opens a session for a script. It has no renewal token and lasts as long as its access token. */
    public Optional<OpenSession> openForApiClient(long userId, String checkedPasswordHash) {
        return inNewTx(() -> {
            if (!stillAllowed(userId, checkedPasswordHash)) {
                return Optional.empty();
            }
            long now = now();
            long endsAt = now + properties.getAccessSeconds();
            return Optional.of(new OpenSession(insertSession(userId, now, endsAt, null), userId, endsAt, null));
        });
    }

    /**
     * Exchanges a renewal token for the next one. The token directly before the current one gets the same
     * next token again for a few seconds, because its answer may have been lost. Any other used token ends
     * the session. Empty means that the person must sign in again.
     */
    public Optional<OpenSession> renew(String token) {
        Optional<FoundToken> found = findByToken(token);
        return found.isEmpty() ? Optional.empty() : inNewTx(() -> renewLocked(found.get(), token));
    }

    private Optional<OpenSession> renewLocked(FoundToken found, String token) {
        SessionRow session = DataAccessUtils.singleResult(jdbc.query(
                "SELECT user_id, expires_at_epoch, current_generation, revoked_at_epoch "
                        + "FROM auth_sessions WHERE id = ? FOR UPDATE",
                (rs, i) -> new SessionRow(rs.getLong(1), rs.getLong(2), rs.getInt(3), rs.getObject(4) != null),
                found.sessionId()));
        long now = now();
        if (session == null || session.revoked() || session.endsAtEpoch() <= now || !isEnabled(session.userId())) {
            return Optional.empty();
        }
        int current = session.currentGeneration();
        TokenRow currentRow = readToken(found.sessionId(), current);
        if (currentRow.issuedAtEpoch() + properties.getIdleSeconds() <= now) {
            return Optional.empty();
        }

        String next = tokens.next(token, found.sessionId(), found.generation() + 1);
        if (found.generation() == current) {
            jdbc.update("UPDATE refresh_credentials SET consumed_at_epoch = GREATEST(?, issued_at_epoch) "
                            + "WHERE session_id = ? AND generation = ?",
                    now, found.sessionId(), current);
            insertToken(found.sessionId(), current + 1, next, now);
            jdbc.update("UPDATE auth_sessions SET current_generation = ? WHERE id = ?", current + 1, found.sessionId());
            return Optional.of(new OpenSession(found.sessionId(), session.userId(), session.endsAtEpoch(), next));
        }
        if (found.generation() == current - 1
                && isInsideRecovery(readToken(found.sessionId(), found.generation()), now)
                && tokens.matches(next, currentRow.digest())) {
            log.info("Renewal repeated, same token sent again: session={}", found.sessionId());
            return Optional.of(new OpenSession(found.sessionId(), session.userId(), session.endsAtEpoch(), next));
        }
        end(found.sessionId(), SessionEndReason.REUSE);
        log.warn("Used renewal token came back, session ended: session={} user={}",
                found.sessionId(), session.userId());
        return Optional.empty();
    }

    private boolean isInsideRecovery(TokenRow used, long now) {
        return used.consumedAtEpoch() != null && now - used.consumedAtEpoch() < properties.getRecoverySeconds();
    }

    /** Ends the session of this renewal token. Repeating it changes nothing. */
    public void endByToken(String token, SessionEndReason reason) {
        findByToken(token).ifPresent(found -> endById(found.sessionId(), reason));
    }

    public void endById(long sessionId, SessionEndReason reason) {
        inNewTx(() -> end(sessionId, reason));
    }

    /**
     * Ends every open session of a user. Call it inside the transaction that changes the user, after that
     * change was sent to the database. The locked read also finds a session that a sign-in opened after the
     * caller's transaction began, which a normal read would miss.
     */
    public void endAllOf(long userId, SessionEndReason reason) {
        List<Long> open = jdbc.queryForList(
                "SELECT id FROM auth_sessions WHERE user_id = ? AND revoked_at_epoch IS NULL ORDER BY id FOR UPDATE",
                Long.class, userId);
        open.forEach(id -> end(id, reason));
    }

    /**
     * The user of an open session with the current role, read in one query at every request.
     *
     * @throws UsernameNotFoundException when the session ended or does not exist
     */
    public UserDetails findUserOfOpenSession(long sessionId) {
        return jdbc.query("SELECT u.email, u.enabled, r.name FROM auth_sessions s "
                        + "JOIN users u ON u.id = s.user_id JOIN roles r ON r.id = u.role_id "
                        + "WHERE s.id = ? AND s.revoked_at_epoch IS NULL AND s.expires_at_epoch > ?",
                (rs, i) -> User.withUsername(rs.getString(1)).password("").disabled(!rs.getBoolean(2))
                        .authorities(rs.getString(3)).build(),
                sessionId, now()).stream().findFirst()
                .orElseThrow(() -> new UsernameNotFoundException("The session has ended"));
    }

    /** Deletes sessions that ended more than a day ago, together with their tokens. */
    @Scheduled(fixedDelayString = "${app.sessions.cleanup-interval-ms:3600000}",
            initialDelayString = "${app.sessions.cleanup-initial-delay-ms:3600000}")
    public void purgeAll() {
        while (purgeSome() == PURGE_BATCH) {
            log.debug("Purged {} old sessions, looking for more", PURGE_BATCH);
        }
    }

    /** One small batch, so that a sign-in can also clean up a server that sleeps most of the day. */
    public int purgeSome() {
        return inNewTx(() -> jdbc.update(
                "DELETE FROM auth_sessions WHERE expires_at_epoch < ? ORDER BY expires_at_epoch LIMIT " + PURGE_BATCH,
                now() - KEEP_AFTER_END_SECONDS));
    }

    private boolean stillAllowed(long userId, String checkedPasswordHash) {
        // Waits for a password change that is running, and then sees the new password.
        List<Boolean> allowed = jdbc.query("SELECT enabled, password_hash FROM users WHERE id = ? FOR SHARE",
                (rs, i) -> rs.getBoolean(1) && rs.getString(2).equals(checkedPasswordHash), userId);
        return !allowed.isEmpty() && allowed.getFirst();
    }

    private boolean isEnabled(long userId) {
        return Boolean.TRUE.equals(DataAccessUtils.singleResult(
                jdbc.queryForList("SELECT enabled FROM users WHERE id = ?", Boolean.class, userId)));
    }

    private Optional<FoundToken> findByToken(String token) {
        if (!RefreshTokens.looksValid(token)) {
            return Optional.empty();
        }
        return jdbc.query("SELECT session_id, generation FROM refresh_credentials WHERE digest = ?",
                (rs, i) -> new FoundToken(rs.getLong(1), rs.getInt(2)), tokens.digest(token)).stream().findFirst();
    }

    private TokenRow readToken(long sessionId, int generation) {
        return jdbc.queryForObject(
                "SELECT digest, issued_at_epoch, consumed_at_epoch FROM refresh_credentials "
                        + "WHERE session_id = ? AND generation = ? FOR UPDATE",
                (rs, i) -> new TokenRow(rs.getString(1), rs.getLong(2), rs.getObject(3, Long.class)),
                sessionId, generation);
    }

    private long insertSession(long userId, long now, long endsAt, Integer generation) {
        KeyHolder key = new GeneratedKeyHolder();
        jdbc.update(connection -> {
            PreparedStatement insert = connection.prepareStatement(
                    "INSERT INTO auth_sessions (user_id, created_at_epoch, expires_at_epoch, current_generation) "
                            + "VALUES (?, ?, ?, ?)", new String[] {"id"});
            insert.setLong(1, userId);
            insert.setLong(2, now);
            insert.setLong(3, endsAt);
            insert.setObject(4, generation);
            return insert;
        }, key);
        return key.getKey().longValue();
    }

    private void insertToken(long sessionId, int generation, String token, long now) {
        jdbc.update("INSERT INTO refresh_credentials (session_id, generation, digest, issued_at_epoch) "
                + "VALUES (?, ?, ?, ?)", sessionId, generation, tokens.digest(token), now);
    }

    private int end(long sessionId, SessionEndReason reason) {
        return jdbc.update("UPDATE auth_sessions SET revoked_at_epoch = ?, revoke_reason = ? "
                + "WHERE id = ? AND revoked_at_epoch IS NULL", now(), reason.name(), sessionId);
    }

    private <T> T inNewTx(Supplier<T> work) {
        for (int attempt = 1; ; attempt++) {
            try {
                return newTx.execute(status -> work.get());
            } catch (CannotAcquireLockException ex) {
                // InnoDB may stop one of two transactions that wait for each other. Nothing was saved.
                if (attempt >= MAX_LOCK_RETRIES) {
                    throw ex;
                }
            }
        }
    }

    private long now() {
        return clock.instant().getEpochSecond();
    }

    private record FoundToken(long sessionId, int generation) {
    }

    private record SessionRow(long userId, long endsAtEpoch, int currentGeneration, boolean revoked) {
    }

    private record TokenRow(String digest, long issuedAtEpoch, Long consumedAtEpoch) {
    }
}
