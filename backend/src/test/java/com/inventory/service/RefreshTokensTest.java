package com.inventory.service;

import com.inventory.config.JwtProperties;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class RefreshTokensTest {

    private final RefreshTokens tokens = tokens("unit-test-jwt-secret-key-at-least-32-bytes-long");

    @Test
    void firstTokenIsRandom() {
        assertThat(tokens.first()).isNotEqualTo(tokens.first()).matches(RefreshTokens::looksValid);
    }

    @Test
    void nextTokenIsRepeatable_andDependsOnEveryInput() {
        String token = tokens.first();
        String next = tokens.next(token, 81, 8);

        assertThat(next).isEqualTo(tokens.next(token, 81, 8)).matches(RefreshTokens::looksValid);
        assertThat(next).isNotEqualTo(token)
                .isNotEqualTo(tokens.next(token, 81, 9))
                .isNotEqualTo(tokens.next(token, 82, 8))
                .isNotEqualTo(tokens.next(tokens.first(), 81, 8))
                .isNotEqualTo(tokens("another-jwt-secret-key-with-at-least-32-bytes").next(token, 81, 8));
    }

    @Test
    void onlyTheDigestIsMeantForTheDatabase() {
        String token = tokens.first();

        assertThat(tokens.digest(token)).hasSize(64).doesNotContain(token);
        assertThat(tokens.matches(token, tokens.digest(token))).isTrue();
        assertThat(tokens.matches(tokens.first(), tokens.digest(token))).isFalse();
    }

    @Test
    void otherTextIsNoToken() {
        assertThat(RefreshTokens.looksValid(null)).isFalse();
        assertThat(RefreshTokens.looksValid("")).isFalse();
        assertThat(RefreshTokens.looksValid("a".repeat(42))).isFalse();
        assertThat(RefreshTokens.looksValid("a".repeat(5000))).isFalse();
        assertThat(RefreshTokens.looksValid("ä".repeat(43))).isFalse();
    }

    @Test
    void aMissingSecretStopsTheStart() {
        assertThatThrownBy(() -> tokens(" ")).hasMessageContaining("JWT_SECRET");
    }

    private static RefreshTokens tokens(String secret) {
        JwtProperties properties = new JwtProperties();
        properties.setSecret(secret);
        return new RefreshTokens(properties);
    }
}
