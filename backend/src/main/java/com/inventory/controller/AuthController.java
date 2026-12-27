package com.inventory.controller;

import com.inventory.config.ClientAddress;
import com.inventory.config.SessionCookies;
import com.inventory.dto.ApiResponse;
import com.inventory.dto.ChangePasswordRequest;
import com.inventory.dto.DemoLoginStatusResponse;
import com.inventory.dto.LoginRequest;
import com.inventory.dto.LoginResponse;
import com.inventory.dto.UserResponse;
import com.inventory.service.AuthService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/auth")
@RequiredArgsConstructor
@Tag(name = "Authentication", description = "Login, current user profile, and password management")
public class AuthController {

    private final AuthService authService;
    private final ClientAddress clientAddress;
    private final SessionCookies sessionCookies;

    @PostMapping("/login")
    @Operation(summary = "Authenticate user", description = "Validates credentials and returns a JWT access token.")
    public ResponseEntity<LoginResponse> login(
            @Valid @RequestBody LoginRequest request,
            HttpServletRequest httpRequest) {
        return ResponseEntity.ok(authService.login(request, clientAddress.of(httpRequest)));
    }

    @GetMapping("/demo")
    @Operation(summary = "Demo login status", description = "Tells the login page whether the read-only demo account is available.")
    public ResponseEntity<DemoLoginStatusResponse> demoStatus() {
        return ResponseEntity.ok(authService.demoStatus());
    }

    @PostMapping("/demo")
    @Operation(summary = "Sign in as the demo user",
            description = "Returns a JWT for the read-only demo account. Returns 404 when DEMO_ENABLED is false.")
    public ResponseEntity<LoginResponse> demoLogin(HttpServletRequest httpRequest) {
        return ResponseEntity.ok(authService.demoLogin(clientAddress.of(httpRequest)));
    }

    @GetMapping("/me")
    @Operation(summary = "Get current user profile", description = "Returns profile details of the authenticated user.")
    public ResponseEntity<UserResponse> me(Authentication authentication) {
        return ResponseEntity.ok(authService.getCurrentUser(authentication.getName()));
    }

    @PostMapping("/change-password")
    @Operation(summary = "Change password", description = "Changes the authenticated user's password after verifying the current password.")
    public ResponseEntity<ApiResponse<Void>> changePassword(
            Authentication authentication,
            @Valid @RequestBody ChangePasswordRequest request,
            HttpServletRequest httpRequest,
            HttpServletResponse httpResponse) {
        authService.changePassword(authentication.getName(), request);
        if (SessionCookies.readRefresh(httpRequest) != null) {
            sessionCookies.clearRefresh(httpResponse);
        }
        return ResponseEntity.ok(ApiResponse.ok("Password changed successfully", null));
    }
}
