package com.inventory.config;

import lombok.Getter;
import lombok.Setter;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.stereotype.Component;

/**
 * Settings for the read-only demo account behind the "Try demo" button.
 * Everything comes from environment variables; nothing secret is committed.
 */
@Getter
@Setter
@Component
@ConfigurationProperties(prefix = "app.demo")
public class DemoAccountProperties {

    /** DEMO_ENABLED. When false the demo endpoints answer 404 and no demo user is created. */
    private boolean enabled;

    /** DEMO_EMAIL. Login email of the demo user. */
    private String email = "demo@stockledger.app";

    /**
     * DEMO_PASSWORD (optional). Only needed if the demo user should also be able to sign in through
     * the normal login form. When blank, a random password is set so the account is only reachable
     * through the "Try demo" button.
     */
    private String password;

    private String fullName = "Demo Recruiter";
}
