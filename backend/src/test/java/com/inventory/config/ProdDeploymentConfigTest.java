package com.inventory.config;

import org.junit.jupiter.api.Test;
import org.springframework.context.annotation.Profile;
import org.springframework.mock.env.MockEnvironment;

import java.util.Arrays;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatNoException;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class ProdDeploymentConfigTest {

    @Test
    void dataSeeder_isRestrictedToDevProfileOnly() {
        Profile profileAnnotation = DataSeeder.class.getAnnotation(Profile.class);

        assertThat(profileAnnotation).isNotNull();
        assertThat(Arrays.asList(profileAnnotation.value())).containsExactly("dev");
        assertThat(Arrays.asList(profileAnnotation.value())).doesNotContain("prod");
    }

    @Test
    void prodSecretValidator_failsFastWhenRequiredEnvVarMissingOrBlank() {
        MockEnvironment missingSecretEnv = new MockEnvironment()
                .withProperty("DB_URL", "jdbc:mysql://mysql.railway.internal:3306/railway")
                .withProperty("DB_USERNAME", "root")
                .withProperty("DB_PASSWORD", "secret")
                .withProperty("ADMIN_EMAIL", "admin@example.com")
                .withProperty("ADMIN_PASSWORD", "AdminPass1")
                .withProperty("CORS_ALLOWED_ORIGINS", "https://app.vercel.app");

        ProdSecretValidator validator = new ProdSecretValidator(missingSecretEnv);

        assertThatThrownBy(validator::validateRequiredProperties)
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("JWT_SECRET");
    }

    @Test
    void prodSecretValidator_succeedsWhenAllRequiredEnvVarsPresent() {
        MockEnvironment completeEnv = new MockEnvironment()
                .withProperty("DB_URL", "jdbc:mysql://mysql.railway.internal:3306/railway")
                .withProperty("DB_USERNAME", "root")
                .withProperty("DB_PASSWORD", "db-secret")
                .withProperty("JWT_SECRET", "production-jwt-secret-key-at-least-32-bytes")
                .withProperty("ADMIN_EMAIL", "admin@example.com")
                .withProperty("ADMIN_PASSWORD", "AdminPass1")
                .withProperty("CORS_ALLOWED_ORIGINS", "https://app.vercel.app");

        ProdSecretValidator validator = new ProdSecretValidator(completeEnv);

        assertThatNoException().isThrownBy(validator::validateRequiredProperties);
    }
}
