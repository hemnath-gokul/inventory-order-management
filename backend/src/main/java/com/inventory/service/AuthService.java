package com.inventory.service;

import com.inventory.config.DemoAccountProperties;
import com.inventory.config.LoginRateLimiter;
import com.inventory.dto.ChangePasswordRequest;
import com.inventory.dto.DemoLoginStatusResponse;
import com.inventory.dto.LoginRequest;
import com.inventory.dto.LoginResponse;
import com.inventory.dto.UserResponse;
import com.inventory.dto.UserSummaryResponse;
import com.inventory.entity.RoleName;
import com.inventory.entity.User;
import com.inventory.exception.BadRequestException;
import com.inventory.exception.ResourceNotFoundException;
import com.inventory.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.authentication.InternalAuthenticationServiceException;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.AuthenticationException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.Locale;

@Slf4j
@Service
@RequiredArgsConstructor
public class AuthService {

    private final AuthenticationManager authenticationManager;
    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final JwtService jwtService;
    private final LoginRateLimiter loginRateLimiter;
    private final DemoAccountProperties demoProperties;

    public LoginResponse login(LoginRequest request) {
        return login(request, "unknown");
    }

    /**
     * Not one transaction on purpose. It would hold a database connection while the password is checked,
     * and {@link LoginRateLimiter} needs a second one, so many failed logins at once would block each other.
     */
    public LoginResponse login(LoginRequest request, String clientIp) {
        String normalizedEmail = request.email().trim().toLowerCase(Locale.ROOT);
        loginRateLimiter.checkAllowed(clientIp, normalizedEmail);
        try {
            authenticationManager.authenticate(
                    new UsernamePasswordAuthenticationToken(normalizedEmail, request.password()));
        } catch (InternalAuthenticationServiceException ex) {
            // The database did not answer. That is not a wrong password.
            throw ex;
        } catch (AuthenticationException ex) {
            loginRateLimiter.recordFailure(clientIp, normalizedEmail);
            log.warn("Failed authentication attempt for email={} ip={}", normalizedEmail, clientIp);
            // Return the same generic message regardless of whether the email exists or is disabled.
            throw new BadCredentialsException("Invalid email or password");
        }

        User user = userRepository.findByEmailIgnoreCase(normalizedEmail)
                .orElseThrow(() -> new BadCredentialsException("Invalid email or password"));

        loginRateLimiter.reset(clientIp, normalizedEmail);
        log.info("User authenticated: email={} role={} ip={}", user.getEmail(), user.getRole().getName(), clientIp);

        return toLoginResponse(user);
    }

    @Transactional(readOnly = true)
    public DemoLoginStatusResponse demoStatus() {
        return new DemoLoginStatusResponse(findDemoUser() != null);
    }

    /**
     * Signs in as the read-only demo user without a password. Safe to expose publicly because the
     * demo role cannot change any data (enforced in SecurityConfig and on every write endpoint).
     */
    @Transactional(readOnly = true)
    public LoginResponse demoLogin(String clientIp) {
        User demoUser = findDemoUser();
        if (demoUser == null) {
            throw new ResourceNotFoundException("The demo account is not available");
        }
        log.info("Demo login: ip={}", clientIp);
        return toLoginResponse(demoUser);
    }

    private User findDemoUser() {
        if (!demoProperties.isEnabled() || demoProperties.getEmail() == null) {
            return null;
        }
        return userRepository.findByEmailIgnoreCase(demoProperties.getEmail().trim())
                .filter(user -> user.getRole().getName() == RoleName.ROLE_DEMO)
                .filter(user -> Boolean.TRUE.equals(user.getEnabled()))
                .orElse(null);
    }

    private LoginResponse toLoginResponse(User user) {
        String token = jwtService.generateToken(user);
        UserSummaryResponse summary = new UserSummaryResponse(
                user.getId(),
                user.getFullName(),
                user.getEmail(),
                user.getRole().getName().name());

        return new LoginResponse(token, "Bearer", jwtService.getExpirationMs(), summary);
    }

    @Transactional(readOnly = true)
    public UserResponse getCurrentUser(String email) {
        User user = findUserByEmail(email);
        return UserService.toUserResponse(user);
    }

    @Transactional
    public void changePassword(String email, ChangePasswordRequest request) {
        User user = findUserByEmail(email);
        if (!passwordEncoder.matches(request.currentPassword(), user.getPasswordHash())) {
            throw new BadRequestException("Current password is incorrect");
        }
        user.setPasswordHash(passwordEncoder.encode(request.newPassword()));
        userRepository.save(user);
    }

    private User findUserByEmail(String email) {
        return userRepository.findByEmailIgnoreCase(email)
                .orElseThrow(() -> new ResourceNotFoundException("User", "email", email));
    }
}
