package com.inventory.config;

import jakarta.annotation.PostConstruct;
import lombok.Getter;
import lombok.Setter;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.stereotype.Component;

/** Signed-in sessions that the server can end (specs/001-refresh-tokens). Off by default. */
@Getter
@Setter
@Component
@ConfigurationProperties(prefix = "app.sessions")
public class SessionProperties {

    private static final long MAX_RECOVERY_SECONDS = 30;

    /** AUTH_SESSIONS_ENABLED. When false, a sign-in works as before and nothing is stored. */
    private boolean enabled;

    /** How long an access token works. */
    private long accessSeconds = 900;

    /** A browser session ends this long after its last renewal. */
    private long idleSeconds = 86_400;

    /** A browser session ends this long after its sign-in. A renewal never moves it. */
    private long maxSeconds = 604_800;

    /**
     * How long after its first use a renewal token still gets the same next token again, because the
     * first answer may have been lost. 0 means strict: every second use ends the session.
     */
    private long recoverySeconds = 10;

    @PostConstruct
    void validate() {
        if (accessSeconds <= 0 || idleSeconds < accessSeconds || maxSeconds < idleSeconds) {
            throw new IllegalStateException(
                    "Session times must be positive, with access <= idle <= maximum lifetime");
        }
        if (recoverySeconds < 0 || recoverySeconds > MAX_RECOVERY_SECONDS) {
            throw new IllegalStateException("REFRESH_RECOVERY_SECONDS must be between 0 and " + MAX_RECOVERY_SECONDS);
        }
    }
}
