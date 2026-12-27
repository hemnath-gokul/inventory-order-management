package com.inventory.service;

import com.inventory.MovableClock;
import com.inventory.config.JwtProperties;
import com.inventory.entity.Role;
import com.inventory.entity.RoleName;
import com.inventory.entity.User;
import io.jsonwebtoken.ExpiredJwtException;
import io.jsonwebtoken.JwtException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.mock.env.MockEnvironment;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.userdetails.UserDetails;

import java.time.Clock;
import java.time.Duration;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class JwtServiceTest {

    private static final String TEST_SECRET = "unit-test-jwt-secret-key-at-least-32-bytes-long";

    private JwtService jwtService;
    private User sampleUser;
    private UserDetails sampleUserDetails;

    @BeforeEach
    void setUp() {
        JwtProperties props = new JwtProperties();
        props.setSecret(TEST_SECRET);
        props.setExpirationMs(60_000L);

        jwtService = new JwtService(props, new MockEnvironment(), Clock.systemUTC());
        jwtService.init();

        sampleUser = User.builder()
                .id(1L)
                .fullName("Alice Admin")
                .email("alice@inventory.local")
                .passwordHash("hashed")
                .role(Role.builder().id(1L).name(RoleName.ROLE_ADMIN).build())
                .enabled(true)
                .build();

        sampleUserDetails = org.springframework.security.core.userdetails.User.builder()
                .username("alice@inventory.local")
                .password("hashed")
                .authorities(List.of(new SimpleGrantedAuthority("ROLE_ADMIN")))
                .build();
    }

    @Test
    void generateAndValidateToken_succeedsForValidToken() {
        String token = jwtService.generateToken(sampleUser);

        assertThat(jwtService.extractUsername(token)).isEqualTo("alice@inventory.local");
        assertThat(jwtService.extractRole(token)).isEqualTo("ROLE_ADMIN");
        assertThat(jwtService.isTokenValid(token)).isTrue();
        assertThat(jwtService.isTokenValid(token, sampleUserDetails)).isTrue();
    }

    @Test
    void isTokenValid_returnsFalseForExpiredToken() throws InterruptedException {
        JwtProperties shortProps = new JwtProperties();
        shortProps.setSecret(TEST_SECRET);
        shortProps.setExpirationMs(1L);

        JwtService shortLivedJwtService = new JwtService(shortProps, new MockEnvironment(), Clock.systemUTC());
        shortLivedJwtService.init();

        String expiredToken = shortLivedJwtService.generateToken(sampleUser);
        Thread.sleep(15L);

        assertThat(shortLivedJwtService.isTokenValid(expiredToken)).isFalse();
        assertThat(shortLivedJwtService.isTokenValid(expiredToken, sampleUserDetails)).isFalse();
        assertThatThrownBy(() -> shortLivedJwtService.extractUsername(expiredToken))
                .isInstanceOf(ExpiredJwtException.class);
    }

    @Test
    void isTokenValid_returnsFalseForTamperedToken() {
        String token = jwtService.generateToken(sampleUser);
        String tamperedToken = token.substring(0, token.length() - 4) + "abcd";

        assertThat(jwtService.isTokenValid(tamperedToken)).isFalse();
        assertThat(jwtService.isTokenValid(tamperedToken, sampleUserDetails)).isFalse();
        assertThatThrownBy(() -> jwtService.extractUsername(tamperedToken))
                .isInstanceOf(JwtException.class);
    }

    @Test
    void init_rejectsDevPlaceholderSecretInProdProfile() {
        JwtProperties prodProps = new JwtProperties();
        prodProps.setSecret("dev-only-jwt-secret-key-change-in-production-min-32-chars");
        prodProps.setExpirationMs(60_000L);

        MockEnvironment prodEnv = new MockEnvironment();
        prodEnv.setActiveProfiles("prod");

        JwtService prodJwtService = new JwtService(prodProps, prodEnv, Clock.systemUTC());
        assertThatThrownBy(prodJwtService::init)
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("Production JWT_SECRET");
    }

    @Test
    void sessionToken_carriesTheSessionAndEndsExactlyAtItsLifetime() {
        MovableClock clock = new MovableClock();
        JwtService service = service(60_000L, null, clock);

        String token = service.generateSessionToken(sampleUser, 81L, 900_000L);

        assertThat(service.extractSessionId(token)).isEqualTo(81L);
        assertThat(service.extractRole(token)).isEqualTo("ROLE_ADMIN");
        clock.advance(Duration.ofSeconds(899));
        assertThat(service.isTokenValid(token, sampleUserDetails)).isTrue();
        clock.advance(Duration.ofSeconds(1));
        assertThat(service.isTokenValid(token, sampleUserDetails)).isFalse();
    }

    @Test
    void demoToken_hasItsOwnLifetimeAndNoSession() {
        MovableClock clock = new MovableClock();
        JwtService service = service(60_000L, 3_600_000L, clock);

        String token = service.generateDemoToken(sampleUser);

        assertThat(service.extractSessionId(token)).isNull();
        clock.advance(Duration.ofMinutes(59));
        assertThat(service.isTokenValid(token)).isTrue();
        clock.advance(Duration.ofMinutes(1));
        assertThat(service.isTokenValid(token, sampleUserDetails)).isFalse();
        assertThat(service(60_000L, null, clock).getDemoExpirationMs()).isEqualTo(60_000L);
    }

    private static JwtService service(long expirationMs, Long demoExpirationMs, Clock clock) {
        JwtProperties props = new JwtProperties();
        props.setSecret(TEST_SECRET);
        props.setExpirationMs(expirationMs);
        props.setDemoExpirationMs(demoExpirationMs);
        JwtService service = new JwtService(props, new MockEnvironment(), clock);
        service.init();
        return service;
    }
}
