package com.inventory.controller;

import com.inventory.config.ClientAddress;
import com.inventory.config.ClockConfig;
import com.inventory.config.CorsConfig;
import com.inventory.config.RestAccessDeniedHandler;
import com.inventory.config.RestAuthenticationEntryPoint;
import com.inventory.config.SecurityConfig;
import com.inventory.config.SessionCookies;
import com.inventory.config.SessionProperties;
import com.inventory.dto.HealthResponse;
import com.inventory.service.AuthSessionService;
import com.inventory.service.CustomUserDetailsService;
import com.inventory.service.HealthService;
import com.inventory.service.JwtService;
import org.junit.jupiter.api.Test;
import org.springframework.transaction.CannotCreateTransactionException;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.CannotGetJdbcConnectionException;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import java.time.Instant;

import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(HealthController.class)
@Import({SecurityConfig.class, CorsConfig.class, RestAuthenticationEntryPoint.class, RestAccessDeniedHandler.class,
        SessionProperties.class, SessionCookies.class, ClientAddress.class, ClockConfig.class})
class HealthControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @MockitoBean
    private HealthService healthService;

    @MockitoBean
    private JwtService jwtService;

    @MockitoBean
    private AuthSessionService authSessionService;

    @MockitoBean
    private CustomUserDetailsService customUserDetailsService;

    @Test
    void signedInUserGets503NotA401WhileTheDatabaseWakesUp() throws Exception {
        when(jwtService.extractUsername("valid-token")).thenReturn("user@inventory.local");
        when(jwtService.extractSessionId("valid-token")).thenReturn(null);
        when(customUserDetailsService.loadUserByUsername("user@inventory.local"))
                .thenThrow(new CannotCreateTransactionException("no connection"));

        mockMvc.perform(get("/api/health").header("Authorization", "Bearer valid-token"))
                .andExpect(status().isServiceUnavailable())
                .andExpect(header().string("Retry-After", "5"))
                .andExpect(jsonPath("$.message").value("The database is starting. Please try again in a few seconds."));
    }

    @Test
    void theSameWithASession() throws Exception {
        when(jwtService.extractUsername("session-token")).thenReturn("user@inventory.local");
        when(jwtService.extractSessionId("session-token")).thenReturn(81L);
        when(authSessionService.findUserOfOpenSession(81L))
                .thenThrow(new CannotGetJdbcConnectionException("no connection"));

        mockMvc.perform(get("/api/health").header("Authorization", "Bearer session-token"))
                .andExpect(status().isServiceUnavailable())
                .andExpect(header().string("Retry-After", "5"));
    }

    @Test
    void healthEndpointRemainsPublicAndReturnsUpAndTimestamp() throws Exception {
        Instant fixedTime = Instant.parse("2026-01-01T00:00:00Z");
        when(healthService.getHealth()).thenReturn(new HealthResponse("UP", fixedTime));

        mockMvc.perform(get("/api/health"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("UP"))
                .andExpect(jsonPath("$.timestamp").value("2026-01-01T00:00:00Z"));
    }
}
