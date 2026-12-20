package com.inventory.config;

import com.inventory.entity.Role;
import com.inventory.entity.RoleName;
import com.inventory.entity.User;
import com.inventory.repository.RoleRepository;
import com.inventory.repository.UserRepository;
import com.inventory.util.PasswordValidator;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.CommandLineRunner;
import org.springframework.context.annotation.Profile;
import org.springframework.core.annotation.Order;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.util.Locale;
import java.util.UUID;

/**
 * Creates (or refreshes) the read-only demo user on start-up when DEMO_ENABLED=true.
 * Runs after {@link AdminInitializer} so the first real account is always the administrator.
 */
@Slf4j
@Component
@Order(3)
@Profile({"dev", "prod"})
@RequiredArgsConstructor
public class DemoAccountInitializer implements CommandLineRunner {

    private final DemoAccountProperties demoProperties;
    private final UserRepository userRepository;
    private final RoleRepository roleRepository;
    private final PasswordEncoder passwordEncoder;

    @Override
    @Transactional
    public void run(String... args) {
        if (!demoProperties.isEnabled()) {
            return;
        }
        String email = normalizedEmail(demoProperties.getEmail());
        if (email.isEmpty()) {
            throw new IllegalStateException("DEMO_EMAIL must be set when DEMO_ENABLED=true");
        }

        String password = demoProperties.getPassword();
        boolean passwordProvided = password != null && !password.isBlank();
        if (passwordProvided && !PasswordValidator.matchesPolicy(password)) {
            throw new IllegalStateException(
                    "DEMO_PASSWORD must be at least 8 characters and contain at least one letter and one digit");
        }
        String effectivePassword = passwordProvided ? password : UUID.randomUUID() + "-demo1";

        Role demoRole = roleRepository.findByName(RoleName.ROLE_DEMO)
                .orElseThrow(() -> new IllegalStateException("ROLE_DEMO not found in database"));

        User user = userRepository.findByEmailIgnoreCase(email).orElse(null);
        if (user != null && user.getRole().getName() != RoleName.ROLE_DEMO) {
            // Never turn a real account into the public demo account (or the other way round).
            log.error("DEMO_EMAIL {} belongs to a non-demo account; the demo login stays unavailable", email);
            return;
        }
        if (user == null) {
            user = User.builder()
                    .email(email)
                    .role(demoRole)
                    .build();
        }
        user.setFullName(demoProperties.getFullName());
        user.setPasswordHash(passwordEncoder.encode(effectivePassword));
        user.setEnabled(true);
        userRepository.save(user);
        log.info("Demo account ready: {} (read-only)", email);
    }

    static String normalizedEmail(String email) {
        return email == null ? "" : email.trim().toLowerCase(Locale.ROOT);
    }
}
