package com.inventory.service;

import com.inventory.config.LoginRateLimiter;
import com.inventory.dto.LoginRequest;
import org.junit.jupiter.api.Test;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.InternalAuthenticationServiceException;

import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class AuthServiceDatabaseDownTest {

    @Test
    void databaseFailureIsNotCountedAsAWrongPassword() {
        AuthenticationManager authenticationManager = mock(AuthenticationManager.class);
        LoginRateLimiter rateLimiter = mock(LoginRateLimiter.class);
        when(authenticationManager.authenticate(any()))
                .thenThrow(new InternalAuthenticationServiceException("no connection"));
        AuthService service = new AuthService(authenticationManager, null, null, null, rateLimiter, null, null, null, null);

        assertThatThrownBy(() -> service.login(new LoginRequest("user@inventory.local", "Password1"), "203.0.113.21"))
                .isInstanceOf(InternalAuthenticationServiceException.class);
        verify(rateLimiter, never()).recordFailure(any(), any());
    }
}
