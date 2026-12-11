package com.inventory.service;

import com.inventory.config.JwtProperties;
import com.inventory.entity.Role;
import com.inventory.entity.RoleName;
import com.inventory.entity.User;
import io.jsonwebtoken.ExpiredJwtException;
import io.jsonwebtoken.JwtException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.userdetails.UserDetails;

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

        jwtService = new JwtService(props);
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

        JwtService shortLivedJwtService = new JwtService(shortProps);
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
}
