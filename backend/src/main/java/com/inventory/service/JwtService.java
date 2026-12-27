package com.inventory.service;

import com.inventory.config.JwtProperties;
import com.inventory.entity.User;
import io.jsonwebtoken.Claims;
import io.jsonwebtoken.JwtException;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import jakarta.annotation.PostConstruct;
import lombok.RequiredArgsConstructor;
import org.springframework.core.env.Environment;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.stereotype.Service;

import javax.crypto.SecretKey;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.util.Arrays;
import java.util.Date;
import java.util.Locale;
import java.util.Map;

@Service
@RequiredArgsConstructor
public class JwtService {

    private static final String SESSION_CLAIM = "sid";
    private static final int MIN_SECRET_BYTES = 32;
    private static final String DEV_DEFAULT_SECRET = "dev-only-jwt-secret-key-change-in-production-min-32-chars";

    private final JwtProperties jwtProperties;
    private final Environment environment;
    private final Clock clock;
    private SecretKey signingKey;

    @PostConstruct
    void init() {
        String secret = jwtProperties.getSecret();
        if (secret == null || secret.isBlank()) {
            throw new IllegalStateException("JWT_SECRET must be configured and non-blank");
        }
        boolean isProd = Arrays.asList(environment.getActiveProfiles()).contains("prod");
        String lower = secret.toLowerCase(Locale.ROOT);
        if (isProd && (secret.equals(DEV_DEFAULT_SECRET) || lower.contains("change-in-production") || lower.contains("change-me"))) {
            throw new IllegalStateException("Production JWT_SECRET must be replaced with a secure random key");
        }
        byte[] keyBytes = secret.getBytes(StandardCharsets.UTF_8);
        if (keyBytes.length < MIN_SECRET_BYTES) {
            throw new IllegalStateException("JWT_SECRET must be at least 256 bits (32 bytes)");
        }
        if (jwtProperties.getExpirationMs() <= 0) {
            throw new IllegalStateException("JWT_EXPIRATION_MS must be positive");
        }
        if (getDemoExpirationMs() <= 0) {
            throw new IllegalStateException("DEMO_TOKEN_MS must be positive");
        }
        this.signingKey = Keys.hmacShaKeyFor(keyBytes);
    }

    public String generateToken(User user) {
        return generateToken(user.getEmail(), user.getRole().getName().name());
    }

    public String generateToken(String email, String role) {
        return build(email, Map.of("role", role), jwtProperties.getExpirationMs());
    }

    /** For the read-only demo. It has no session, so the server cannot end it early. */
    public String generateDemoToken(User user) {
        return build(user.getEmail(), Map.of("role", user.getRole().getName().name()), getDemoExpirationMs());
    }

    /** A token that works only while this session is open. */
    public String generateSessionToken(User user, long sessionId, long lifetimeMs) {
        return build(user.getEmail(),
                Map.of("role", user.getRole().getName().name(), SESSION_CLAIM, sessionId), lifetimeMs);
    }

    private String build(String email, Map<String, Object> claims, long lifetimeMs) {
        Date now = Date.from(clock.instant());
        return Jwts.builder()
                .claims(claims)
                .subject(email)
                .issuedAt(now)
                .expiration(new Date(now.getTime() + lifetimeMs))
                .signWith(signingKey)
                .compact();
    }

    /** The session number, or null for a demo token and for tokens from before this feature. */
    public Long extractSessionId(String token) {
        return extractAllClaims(token).get(SESSION_CLAIM, Long.class);
    }

    public String extractUsername(String token) {
        return extractAllClaims(token).getSubject();
    }

    public String extractRole(String token) {
        return extractAllClaims(token).get("role", String.class);
    }

    public boolean isTokenValid(String token) {
        try {
            extractAllClaims(token);
            return true;
        } catch (JwtException | IllegalArgumentException ex) {
            return false;
        }
    }

    public boolean isTokenValid(String token, UserDetails userDetails) {
        try {
            Claims claims = extractAllClaims(token);
            String subject = claims.getSubject();
            return subject != null
                    && subject.equalsIgnoreCase(userDetails.getUsername())
                    && claims.getExpiration().after(Date.from(clock.instant()));
        } catch (JwtException | IllegalArgumentException ex) {
            return false;
        }
    }

    public long getExpirationMs() {
        return jwtProperties.getExpirationMs();
    }

    public long getDemoExpirationMs() {
        Long own = jwtProperties.getDemoExpirationMs();
        return own == null ? jwtProperties.getExpirationMs() : own;
    }

    private Claims extractAllClaims(String token) {
        return Jwts.parser()
                .verifyWith(signingKey)
                .clock(() -> Date.from(clock.instant()))
                .build()
                .parseSignedClaims(token)
                .getPayload();
    }
}
