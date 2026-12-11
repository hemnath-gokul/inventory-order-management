package com.inventory.config;

import jakarta.annotation.PostConstruct;
import lombok.RequiredArgsConstructor;
import org.springframework.context.annotation.Profile;
import org.springframework.core.env.Environment;
import org.springframework.stereotype.Component;

import java.util.List;

/**
 * Fails fast during prod startup if any required database, JWT, admin, or CORS
 * environment variable is missing or blank.
 */
@Component
@Profile("prod")
@RequiredArgsConstructor
public class ProdSecretValidator {

    private static final List<String> REQUIRED_ENV_VARS = List.of(
            "DB_URL",
            "DB_USERNAME",
            "DB_PASSWORD",
            "JWT_SECRET",
            "ADMIN_EMAIL",
            "ADMIN_PASSWORD",
            "CORS_ALLOWED_ORIGINS"
    );

    private final Environment environment;

    @PostConstruct
    void validateRequiredProperties() {
        for (String key : REQUIRED_ENV_VARS) {
            String value = environment.getProperty(key);
            if (value == null || value.isBlank()) {
                throw new IllegalStateException(
                        "Missing required production configuration environment variable: " + key);
            }
        }
    }
}
