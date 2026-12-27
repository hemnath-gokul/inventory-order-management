package com.inventory.controller;

import com.inventory.config.ClientAddress;
import com.inventory.config.SessionCookies;
import com.inventory.config.SessionProperties;
import com.inventory.dto.CsrfTokenResponse;
import com.inventory.dto.LoginRequest;
import com.inventory.dto.LoginResponse;
import com.inventory.exception.ResourceNotFoundException;
import com.inventory.service.AuthService;
import com.inventory.service.AuthService.BrowserSignIn;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.core.Authentication;
import org.springframework.security.web.csrf.CsrfAuthenticationStrategy;
import org.springframework.security.web.csrf.CsrfToken;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.Optional;

/** Sign-in, renewal and sign-out of a browser (specs/001-refresh-tokens/contracts/auth.md). */
@RestController
@RequestMapping("/api/auth")
@RequiredArgsConstructor
@Tag(name = "Browser sessions", description = "Sign-in, renewal and sign-out with a protected cookie. "
        + "Scripts use /api/auth/login instead.")
public class SessionController {

    private final AuthService authService;
    private final SessionProperties properties;
    private final SessionCookies cookies;
    private final ClientAddress clientAddress;

    /** Gives the page a new CSRF token when somebody signs in or out. */
    private final CsrfAuthenticationStrategy csrfChange =
            new CsrfAuthenticationStrategy(SessionCookies.csrfRepository());

    @GetMapping("/csrf")
    @Operation(summary = "Get a CSRF token", description = "Needed for the three routes below. 404 when browser sessions are off.")
    public CsrfTokenResponse csrf(HttpServletRequest request) {
        requireFeature();
        CsrfToken token = (CsrfToken) request.getAttribute(CsrfToken.class.getName());
        return new CsrfTokenResponse(token.getHeaderName(), token.getToken());
    }

    @PostMapping("/session")
    @Operation(summary = "Sign in a browser", description = "Same answer as /login, and a renewal token in a cookie that scripts cannot read.")
    public LoginResponse signIn(@Valid @RequestBody LoginRequest body, HttpServletRequest request,
            HttpServletResponse response) {
        requireFeature();
        BrowserSignIn signIn = authService.signInBrowser(
                body, clientAddress.of(request), SessionCookies.readRefresh(request));
        writeOrClear(response, signIn);
        changeCsrfToken(request, response);
        return signIn.answer();
    }

    @PostMapping("/refresh")
    @Operation(summary = "Renew the access token", description = "Changes the cookie. 401 means that a new sign-in is needed.")
    public LoginResponse refresh(HttpServletRequest request, HttpServletResponse response) {
        requireFeature();
        Optional<BrowserSignIn> renewed = authService.renew(SessionCookies.readRefresh(request));
        if (renewed.isEmpty()) {
            cookies.clearRefresh(response);
            throw new BadCredentialsException("Your session has ended. Please sign in again");
        }
        writeOrClear(response, renewed.get());
        return renewed.get().answer();
    }

    @PostMapping("/logout")
    @Operation(summary = "Sign out", description = "Ends the session at once, also its access token. Repeating it is harmless.")
    public ResponseEntity<Void> signOut(Authentication authentication, HttpServletRequest request,
            HttpServletResponse response) {
        requireFeature();
        String refreshToken = SessionCookies.readRefresh(request);
        authService.signOut(refreshToken,
                authentication != null && authentication.getDetails() instanceof Long sessionId ? sessionId : null);
        if (refreshToken != null) {
            cookies.clearRefresh(response);
            changeCsrfToken(request, response);
        }
        return ResponseEntity.noContent().build();
    }

    private void writeOrClear(HttpServletResponse response, BrowserSignIn signIn) {
        if (signIn.refreshToken() == null) {
            cookies.clearRefresh(response);
        } else {
            cookies.writeRefresh(response, signIn.refreshToken(), signIn.endsAtEpoch());
        }
    }

    private void changeCsrfToken(HttpServletRequest request, HttpServletResponse response) {
        csrfChange.onAuthentication(null, request, response);
        CsrfToken changed = (CsrfToken) request.getAttribute(CsrfToken.class.getName());
        response.setHeader(changed.getHeaderName(), changed.getToken());
    }

    private void requireFeature() {
        if (!properties.isEnabled()) {
            throw new ResourceNotFoundException("Browser sessions are not available");
        }
    }
}
