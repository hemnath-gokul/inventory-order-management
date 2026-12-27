package com.inventory.config;

import lombok.Getter;
import lombok.Setter;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.stereotype.Component;

@Getter
@Setter
@Component
@ConfigurationProperties(prefix = "app.jwt")
public class JwtProperties {

    private String secret;
    private long expirationMs;
    /** DEMO_TOKEN_MS. Own lifetime, so shorter tokens for people do not sign recruiters out. Unset: as before. */
    private Long demoExpirationMs;
}
