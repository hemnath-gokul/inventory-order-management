package com.inventory;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.inventory.service.CustomUserDetailsService;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.test.context.bean.override.mockito.MockitoSpyBean;
import org.springframework.transaction.CannotCreateTransactionException;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.doThrow;

/**
 * BUG-003 on a real server. An error that leaves Spring MVC is answered in a second pass through the
 * security filters. MockMvc skips that pass, which is why these answers looked right in tests and were
 * 401 in real life. The web app signs the user out on every 401.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
class HttpErrorsOnRealServerTest extends AbstractMySqlIntegrationTest {

    private final HttpClient client = HttpClient.newHttpClient();
    private final ObjectMapper objectMapper = new ObjectMapper();

    @LocalServerPort
    private int port;

    @Autowired
    @MockitoSpyBean
    private CustomUserDetailsService userDetailsService;

    private String token;

    @BeforeEach
    void signIn() throws Exception {
        HttpResponse<String> response = client.send(HttpRequest.newBuilder(address("/api/auth/login"))
                .header("Content-Type", "application/json")
                .POST(HttpRequest.BodyPublishers.ofString(
                        "{\"email\":\"admin@inventory.local\",\"password\":\"Admin1234\"}"))
                .build(), HttpResponse.BodyHandlers.ofString());
        token = objectMapper.readTree(response.body()).get("accessToken").asText();
    }

    @ParameterizedTest
    @CsvSource({
            "/api/orders,                                                      application/xml, 406",
            "/api/orders,                                                      text/csv,        406",
            "/api/orders,                                                      nonsense,        406",
            "/api/orders/999999999,                                            application/xml, 404",
            "/api/orders?status=abc,                                           application/xml, 400",
            "/api/reports/sales/export?from=abc,                               text/csv,        400",
            "/api/reports/sales/export?from=2026-12-10&to=2026-12-01,          text/csv,        400",
    })
    void errorsAreJsonWhateverTheCallerAccepts(String path, String accept, int status) throws Exception {
        expectError(get(path, accept, token), status);
    }

    @ParameterizedTest
    @ValueSource(strings = {"/api/orders;a=1", "/api//orders", "/api/orders/%0a1"})
    void refusedAddress_returns400(String path) throws Exception {
        expectError(get(path, "application/json", token), 400);
    }

    @Test
    void unexpectedFailureWhileReadingTheToken_is500AndNot401() throws Exception {
        doThrow(new IllegalStateException("secret detail")).when(userDetailsService).loadUserByUsername(anyString());

        HttpResponse<String> response = get("/api/orders", "application/json", token);

        expectError(response, 500);
        assertThat(response.body()).contains("An unexpected error occurred").doesNotContain("secret detail");
    }

    @Test
    void databaseDownWhileReadingTheToken_is503AndNot401() throws Exception {
        doThrow(new CannotCreateTransactionException("jdbc:mysql://secret"))
                .when(userDetailsService).loadUserByUsername(anyString());

        HttpResponse<String> response = get("/api/orders", "application/json", token);

        expectError(response, 503);
        assertThat(response.headers().firstValue("Retry-After")).contains("5");
        assertThat(response.body()).doesNotContain("secret");
    }

    @Test
    void signingInIsStillRequired() throws Exception {
        for (String path : List.of("/api/orders", "/error", "/api/nope")) {
            expectError(get(path, "application/json", null), 401);
        }
        expectError(get("/api/orders", "application/xml", null), 401);
    }

    private void expectError(HttpResponse<String> response, int status) throws Exception {
        assertThat(response.statusCode()).isEqualTo(status);
        assertThat(response.headers().firstValue("X-Request-Id")).contains("bug-003");
        assertThat(response.headers().firstValue("Content-Type").orElse("")).startsWith("application/json");
        JsonNode body = objectMapper.readTree(response.body());
        assertThat(body.get("status").asInt()).isEqualTo(status);
        assertThat(body.get("message").asText()).isNotBlank();
        assertThat(body.get("timestamp").asText()).endsWith("Z");
        assertThat(body.get("path").asText()).isEqualTo(response.request().uri().getRawPath());
        assertThat(response.body()).doesNotContain("Exception", "java.", "com.inventory", "\"trace\"");
    }

    private HttpResponse<String> get(String path, String accept, String bearer) throws Exception {
        HttpRequest.Builder request = HttpRequest.newBuilder(address(path))
                .header("Accept", accept)
                .header("X-Request-Id", "bug-003");
        if (bearer != null) {
            request.header("Authorization", "Bearer " + bearer);
        }
        return client.send(request.build(), HttpResponse.BodyHandlers.ofString());
    }

    private URI address(String path) {
        return URI.create("http://localhost:" + port + path);
    }
}
