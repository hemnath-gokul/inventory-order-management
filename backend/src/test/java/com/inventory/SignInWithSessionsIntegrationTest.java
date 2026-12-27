package com.inventory;

import com.inventory.service.JwtService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** Today's sign-in routes with the feature on (FR-001, FR-007, FR-013, D5). */
class SignInWithSessionsIntegrationTest extends AbstractSessionTest {

    @Autowired MockMvc mockMvc;
    @Autowired ObjectMapper objectMapper;
    @Autowired JwtService jwtService;
    @Autowired PasswordEncoder passwordEncoder;

    @Test
    void scriptGetsAShortTokenOfARealSession_andNoCookie() throws Exception {
        jdbc.update("UPDATE users SET password_hash = ? WHERE id = ?", passwordEncoder.encode("Password1"), userId);

        JsonNode answer = signIn(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                .content("{\"email\":\"" + EMAIL + "\",\"password\":\"Password1\"}"));

        assertThat(answer.get("expiresIn").asLong()).isEqualTo(900_000);
        Long sessionId = jwtService.extractSessionId(answer.get("accessToken").asString());
        assertThat(count("SELECT COUNT(*) FROM auth_sessions WHERE id = ? AND user_id = ? "
                + "AND current_generation IS NULL AND expires_at_epoch - created_at_epoch = 900", sessionId, userId))
                .isEqualTo(1);
    }

    @Test
    void demoKeepsItsLongTokenWithoutASession() throws Exception {
        JsonNode answer = signIn(post("/api/auth/demo"));

        assertThat(answer.get("expiresIn").asLong()).isEqualTo(86_400_000);
        assertThat(jwtService.extractSessionId(answer.get("accessToken").asString())).isNull();
        assertThat(count("SELECT COUNT(*) FROM auth_sessions s JOIN users u ON u.id = s.user_id "
                + "WHERE u.email = 'demo@stockledger.test'")).isZero();
    }

    private JsonNode signIn(MockHttpServletRequestBuilder request) throws Exception {
        return objectMapper.readTree(mockMvc.perform(request).andExpect(status().isOk())
                .andExpect(header().doesNotExist(HttpHeaders.SET_COOKIE))
                .andReturn().getResponse().getContentAsString());
    }
}
