package com.inventory;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.inventory.config.LoginRateLimiter;
import com.inventory.dto.LoginRequest;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import static org.hamcrest.Matchers.containsString;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
class SecurityAndObservabilityIntegrationTest extends AbstractMySqlIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private LoginRateLimiter loginRateLimiter;

    @AfterEach
    void resetRateLimiter() {
        loginRateLimiter.clearAll();
    }

    @Test
    void requestIdHeaderAndSecurityHeaders_areReturnedOnResponses() throws Exception {
        mockMvc.perform(get("/api/health")
                        .header("X-Request-Id", "req-check-123"))
                .andExpect(status().isOk())
                .andExpect(header().string("X-Request-Id", "req-check-123"))
                .andExpect(header().string("X-Content-Type-Options", "nosniff"))
                .andExpect(header().string("X-Frame-Options", "DENY"))
                .andExpect(header().exists("Referrer-Policy"));
    }

    @Test
    void actuatorHealthAndInfoAreExposedWhileEnvRemainsBlocked() throws Exception {
        mockMvc.perform(get("/actuator/health"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("UP"));

        mockMvc.perform(get("/actuator/info"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.app.name").value("Inventory & Order Management System"))
                .andExpect(jsonPath("$.app.version").isNotEmpty())
                .andExpect(jsonPath("$.app.commit").isNotEmpty())
                .andExpect(jsonPath("$.app['build-time']").isNotEmpty())
                // Public endpoint: a new field here needs a decision.
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$.app.length()").value(4));

        mockMvc.perform(get("/actuator/env"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void publicAddressThatDoesNotExist_returns404() throws Exception {
        mockMvc.perform(get("/swagger-ui/does-not-exist"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.message").value("Not found"));
    }

    @Test
    void unsupportedSortProperty_returns400BadRequest() throws Exception {
        String adminToken = loginAndGetAdminToken();

        mockMvc.perform(get("/api/users")
                        .param("sort", "passwordHash,asc")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + adminToken))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value(containsString("Unsupported sort property")));

        mockMvc.perform(get("/api/products")
                        .param("sort", "nonExistentCol,desc")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + adminToken))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value(containsString("Unsupported sort property")));
    }

    @Test
    void loginRateLimiter_blocksAfterRepeatedFailuresAndReturns429() throws Exception {
        String targetEmail = "ratelimit.test@inventory.local";
        LoginRequest badRequest = new LoginRequest(targetEmail, "WrongPass1");
        String payload = objectMapper.writeValueAsString(badRequest);

        for (int attempt = 0; attempt < 5; attempt++) {
            mockMvc.perform(post("/api/auth/login")
                            .with(req -> {
                                req.setRemoteAddr("203.0.113.10");
                                return req;
                            })
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(payload))
                    .andExpect(status().isUnauthorized());
        }

        mockMvc.perform(post("/api/auth/login")
                        .with(req -> {
                            req.setRemoteAddr("203.0.113.10");
                            return req;
                        })
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(payload))
                .andExpect(status().isTooManyRequests())
                .andExpect(header().exists("Retry-After"))
                .andExpect(jsonPath("$.status").value(429))
                .andExpect(jsonPath("$.message").value(containsString("Too many failed login attempts")));
    }

    private String loginAndGetAdminToken() throws Exception {
        MvcResult result = mockMvc.perform(post("/api/auth/login")
                        .with(req -> {
                            req.setRemoteAddr("198.51.100.5");
                            return req;
                        })
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(
                                new LoginRequest("admin@inventory.local", "Admin1234"))))
                .andExpect(status().isOk())
                .andReturn();
        JsonNode json = objectMapper.readTree(result.getResponse().getContentAsString());
        return json.get("accessToken").asText();
    }
}
