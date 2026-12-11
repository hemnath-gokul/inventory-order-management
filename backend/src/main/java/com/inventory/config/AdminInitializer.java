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

import java.util.Locale;

@Slf4j
@Component
@Order(1)
@Profile({"dev", "prod"})
@RequiredArgsConstructor
public class AdminInitializer implements CommandLineRunner {

    private final AdminProperties adminProperties;
    private final UserRepository userRepository;
    private final RoleRepository roleRepository;
    private final PasswordEncoder passwordEncoder;

    @Override
    public void run(String... args) {
        String email = adminProperties.getEmail();
        String password = adminProperties.getPassword();

        if (email == null || email.isBlank() || password == null || password.isBlank()) {
            throw new IllegalStateException("ADMIN_EMAIL and ADMIN_PASSWORD must be configured");
        }

        if (userRepository.count() > 0) {
            return;
        }

        if (!PasswordValidator.matchesPolicy(password)) {
            throw new IllegalStateException(
                    "ADMIN_PASSWORD must be at least 8 characters and contain at least one letter and one digit");
        }

        Role adminRole = roleRepository.findByName(RoleName.ROLE_ADMIN)
                .orElseThrow(() -> new IllegalStateException("ROLE_ADMIN not found in database"));

        User admin = User.builder()
                .fullName("System Administrator")
                .email(email.trim().toLowerCase(Locale.ROOT))
                .passwordHash(passwordEncoder.encode(password))
                .role(adminRole)
                .enabled(true)
                .build();

        userRepository.save(admin);
        log.info("Seeded initial administrator account: {}", admin.getEmail());
    }
}
