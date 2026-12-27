package com.inventory.service;

import com.inventory.config.DemoAccountProperties;
import com.inventory.config.LoginRateLimiter;
import com.inventory.config.SessionProperties;
import com.inventory.dto.LoginResponse;
import com.inventory.entity.Role;
import com.inventory.entity.RoleName;
import com.inventory.entity.User;
import com.inventory.exception.ResourceNotFoundException;
import com.inventory.repository.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.crypto.password.PasswordEncoder;

import java.time.Clock;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class AuthServiceDemoLoginTest {

    private static final String DEMO_EMAIL = "demo@stockledger.app";

    @Mock
    private AuthenticationManager authenticationManager;
    @Mock
    private UserRepository userRepository;
    @Mock
    private PasswordEncoder passwordEncoder;
    @Mock
    private JwtService jwtService;
    @Mock
    private LoginRateLimiter loginRateLimiter;
    @Mock
    private AuthSessionService authSessionService;

    private DemoAccountProperties demoProperties;
    private AuthService authService;

    @BeforeEach
    void setUp() {
        demoProperties = new DemoAccountProperties();
        demoProperties.setEmail(DEMO_EMAIL);
        authService = new AuthService(authenticationManager, userRepository, passwordEncoder, jwtService,
                loginRateLimiter, demoProperties, new SessionProperties(), authSessionService,
                Clock.systemUTC());
    }

    @Test
    void demoLoginIsUnavailableWhenDisabled() {
        demoProperties.setEnabled(false);

        assertThat(authService.demoStatus().enabled()).isFalse();
        assertThatThrownBy(() -> authService.demoLogin("1.2.3.4")).isInstanceOf(ResourceNotFoundException.class);
        verifyNoInteractions(userRepository, jwtService);
    }

    @Test
    void demoLoginIssuesTokenForDemoUser() {
        demoProperties.setEnabled(true);
        User demo = user(RoleName.ROLE_DEMO);
        when(userRepository.findByEmailIgnoreCase(DEMO_EMAIL)).thenReturn(Optional.of(demo));
        when(jwtService.generateDemoToken(demo)).thenReturn("demo-token");
        when(jwtService.getDemoExpirationMs()).thenReturn(3_600_000L);

        LoginResponse response = authService.demoLogin("1.2.3.4");

        assertThat(response.accessToken()).isEqualTo("demo-token");
        assertThat(response.user().role()).isEqualTo("ROLE_DEMO");
        // No password check is involved, so the shared login rate limiter is not touched.
        verifyNoInteractions(authenticationManager, loginRateLimiter, authSessionService);
    }

    @Test
    void demoLoginNeverSignsInAsANonDemoAccount() {
        demoProperties.setEnabled(true);
        when(userRepository.findByEmailIgnoreCase(DEMO_EMAIL)).thenReturn(Optional.of(user(RoleName.ROLE_ADMIN)));

        assertThat(authService.demoStatus().enabled()).isFalse();
        assertThatThrownBy(() -> authService.demoLogin("1.2.3.4")).isInstanceOf(ResourceNotFoundException.class);
        verifyNoInteractions(jwtService);
    }

    private static User user(RoleName roleName) {
        return User.builder()
                .id(7L)
                .fullName("Demo Recruiter")
                .email(DEMO_EMAIL)
                .passwordHash("hash")
                .role(Role.builder().id(3L).name(roleName).build())
                .enabled(true)
                .build();
    }
}
