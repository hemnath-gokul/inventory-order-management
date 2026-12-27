package com.inventory.service;

import com.inventory.config.DemoAccountProperties;
import com.inventory.config.LoginRateLimiter;
import com.inventory.config.SessionProperties;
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
import org.springframework.dao.DataAccessException;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.authentication.InternalAuthenticationServiceException;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.AuthenticationException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.util.Locale;
import java.util.Optional;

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
    private final SessionProperties sessionProperties;
    private final AuthSessionService authSessionService;
    private final Clock clock;

    public LoginResponse login(LoginRequest request) {
        return login(request, "unknown");
    }

    /**
     * Not one transaction on purpose. It would hold a database connection while the password is checked,
     * and {@link LoginRateLimiter} needs a second one, so many failed logins at once would block each other.
     */
    public LoginResponse login(LoginRequest request, String clientIp) {
        User user = checkPassword(request, clientIp);
        // The demo account may have a password of its own. It never gets a session.
        LoginResponse response = sessionProperties.isEnabled() && !isDemo(user)
                ? openApiSession(user) : withoutSession(user);
        signInSucceeded(user, clientIp);
        return response;
    }

    /** What a browser gets. {@code refreshToken} is null for the demo account. */
    public record BrowserSignIn(LoginResponse answer, String refreshToken, long endsAtEpoch) {
        @Override
        public String toString() {
            return "BrowserSignIn[endsAtEpoch=" + endsAtEpoch + "]";
        }
    }

    /** Like {@link #login}, with a session that can be renewed. It ends the one this browser had before. */
    public BrowserSignIn signInBrowser(LoginRequest request, String clientIp, String previousRefreshToken) {
        User user = checkPassword(request, clientIp);
        BrowserSignIn signIn;
        if (isDemo(user)) {
            authSessionService.endByToken(previousRefreshToken, SessionEndReason.REPLACED);
            signIn = new BrowserSignIn(withoutSession(user), null, 0);
        } else {
            signIn = toBrowserSignIn(user, authSessionService
                    .openForBrowser(user.getId(), user.getPasswordHash(), previousRefreshToken)
                    .orElseThrow(() -> new BadCredentialsException("Invalid email or password")));
        }
        signInSucceeded(user, clientIp);
        return signIn;
    }

    /** Empty when the person must sign in again. */
    public Optional<BrowserSignIn> renew(String refreshToken) {
        return authSessionService.renew(refreshToken).flatMap(session -> userRepository.findById(session.userId())
                .map(user -> toBrowserSignIn(user, session)));
    }

    /** Ends the session of the cookie, of the access token, or of both. */
    public void signOut(String refreshToken, Long sessionId) {
        authSessionService.endByToken(refreshToken, SessionEndReason.LOGOUT);
        if (sessionId != null) {
            authSessionService.endById(sessionId, SessionEndReason.LOGOUT);
        }
    }

    private BrowserSignIn toBrowserSignIn(User user, AuthSessionService.OpenSession session) {
        // The access token never outlives its session.
        long remaining = session.endsAtEpoch() - clock.instant().getEpochSecond();
        long lifetimeMs = Math.min(sessionProperties.getAccessSeconds(), remaining) * 1000;
        String accessToken = jwtService.generateSessionToken(user, session.id(), lifetimeMs);
        return new BrowserSignIn(toLoginResponse(user, accessToken, lifetimeMs),
                session.refreshToken(), session.endsAtEpoch());
    }

    private static boolean isDemo(User user) {
        return user.getRole().getName() == RoleName.ROLE_DEMO;
    }

    private void signInSucceeded(User user, String clientIp) {
        loginRateLimiter.reset(clientIp, user.getEmail());
        log.info("User authenticated: email={} role={} ip={}", user.getEmail(), user.getRole().getName(), clientIp);
        if (sessionProperties.isEnabled()) {
            try {
                // The hourly job does not run while the server sleeps, so each sign-in removes a few.
                authSessionService.purgeSome();
            } catch (DataAccessException ex) {
                log.warn("Old sessions were not removed: {}", ex.getMessage());
            }
        }
    }

    private User checkPassword(LoginRequest request, String clientIp) {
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

        return userRepository.findByEmailIgnoreCase(normalizedEmail)
                .orElseThrow(() -> new BadCredentialsException("Invalid email or password"));
    }

    private LoginResponse openApiSession(User user) {
        // Checks the user once more, because the password may have changed while it was being checked.
        AuthSessionService.OpenSession session = authSessionService
                .openForApiClient(user.getId(), user.getPasswordHash())
                .orElseThrow(() -> new BadCredentialsException("Invalid email or password"));
        long lifetimeMs = sessionProperties.getAccessSeconds() * 1000;
        return toLoginResponse(user, jwtService.generateSessionToken(user, session.id(), lifetimeMs), lifetimeMs);
    }

    private LoginResponse withoutSession(User user) {
        return isDemo(user)
                ? toLoginResponse(user, jwtService.generateDemoToken(user), jwtService.getDemoExpirationMs())
                : toLoginResponse(user, jwtService.generateToken(user), jwtService.getExpirationMs());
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
        return withoutSession(demoUser);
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

    private LoginResponse toLoginResponse(User user, String token, long lifetimeMs) {
        UserSummaryResponse summary = new UserSummaryResponse(
                user.getId(),
                user.getFullName(),
                user.getEmail(),
                user.getRole().getName().name());

        return new LoginResponse(token, "Bearer", lifetimeMs, summary);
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
        // The new password must be in the database before the sessions end, see AuthSessionService.endAllOf.
        userRepository.saveAndFlush(user);
        authSessionService.endAllOf(user.getId(), SessionEndReason.PASSWORD_CHANGE);
    }

    private User findUserByEmail(String email) {
        return userRepository.findByEmailIgnoreCase(email)
                .orElseThrow(() -> new ResourceNotFoundException("User", "email", email));
    }
}
