package com.inventory;

import com.inventory.config.LoginRateLimiter;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.util.List;
import java.util.stream.IntStream;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.jdbc.core.JdbcTemplate;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * DEPS-003: behavior that depends on the web server or on the order of the filters, so the simulated
 * requests of the other tests cannot prove it. Checked before and after a large library upgrade.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
class ReleaseContractOnRealServerTest extends AbstractMySqlIntegrationTest {

    private static final String EMPLOYEE = "contract.staff@inventory.local";

    private final HttpClient client = HttpClient.newHttpClient();
    private final ObjectMapper objectMapper = new ObjectMapper();

    @LocalServerPort
    private int port;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @Autowired
    private LoginRateLimiter loginRateLimiter;

    @BeforeEach
    @AfterEach
    void clear() {
        loginRateLimiter.clearAll();
        TestDataHelper.clearDomainTables(jdbcTemplate);
        jdbcTemplate.update("DELETE FROM users WHERE email = ?", EMPLOYEE);
    }

    @Test
    void loginLimitCountsTheVisitorAndNotTheProxy() throws Exception {
        String wrong = "{\"email\":\"admin@inventory.local\",\"password\":\"WrongPass1\"}";
        List<Integer> first = IntStream.range(0, 6).mapToObj(i -> login(wrong, "203.0.113.50").statusCode()).toList();

        assertThat(first).containsExactly(401, 401, 401, 401, 401, 429);
        // Another visitor behind the same proxy is not locked out.
        assertThat(login(wrong, "203.0.113.51").statusCode()).isEqualTo(401);
        assertThat(jdbcTemplate.queryForList("SELECT attempt_key FROM login_attempts ORDER BY attempt_key", String.class))
                .containsExactly("203.0.113.50|admin@inventory.local", "203.0.113.51|admin@inventory.local");
    }

    /** Since Spring 7.1 one family of headers is chosen. Ours is X-Forwarded-*, so Forwarded has no effect. */
    @Test
    void onlyTheConfiguredProxyHeadersAreRead() throws Exception {
        String wrong = "{\"email\":\"admin@inventory.local\",\"password\":\"WrongPass1\"}";

        assertThat(login(wrong, "203.0.113.52", "Forwarded", "for=203.0.113.99").statusCode()).isEqualTo(401);

        assertThat(jdbcTemplate.queryForList("SELECT attempt_key FROM login_attempts", String.class))
                .containsExactly("203.0.113.52|admin@inventory.local");
    }

    @Test
    void employeeNeverReceivesTheCostPrice() throws Exception {
        String admin = token("admin@inventory.local", "Admin1234");
        assertThat(send("POST", "/api/users", admin, "{\"fullName\":\"Contract Staff\",\"email\":\"" + EMPLOYEE
                + "\",\"password\":\"Employee1\",\"role\":\"EMPLOYEE\"}").statusCode()).isEqualTo(201);
        jdbcTemplate.update("INSERT INTO categories (name, active) VALUES ('Contract', TRUE)");
        jdbcTemplate.update("INSERT INTO products (sku, name, category_id, unit_price, cost_price, quantity) "
                + "SELECT 'CONTRACT-1', 'Contract', id, 80.00, 43.21, 5 FROM categories");

        String forAdmin = send("GET", "/api/products", admin, null).body();
        String forEmployee = send("GET", "/api/products", token(EMPLOYEE, "Employee1"), null).body();

        assertThat(forAdmin).contains("\"unitPrice\":80.00", "\"costPrice\":43.21");
        assertThat(forEmployee).contains("\"unitPrice\":80.00", "\"costPrice\":null").doesNotContain("43.21");
    }

    @Test
    void mistakesInsideAListNameTheirPosition() throws Exception {
        String admin = token("admin@inventory.local", "Admin1234");
        String items = "[{\"productId\":1,\"quantity\":1},{\"productId\":1,\"quantity\":0}]";

        JsonNode order = body(send("POST", "/api/orders", admin, "{\"items\":" + items + "}"), 400);
        assertThat(order.get("fieldErrors").has("items[1].quantity")).as(order.toString()).isTrue();

        JsonNode empty = body(send("POST", "/api/orders", admin, "{\"items\":[null]}"), 400);
        assertThat(empty.toString()).contains("Item must not be empty");
    }

    @Test
    void healthIsPublicAndTellsNothingElse() throws Exception {
        HttpResponse<String> response = send("GET", "/actuator/health", null, null);

        assertThat(response.body()).isEqualTo("{\"status\":\"UP\"}");
        assertThat(response.headers().map()).containsKeys("x-content-type-options", "x-frame-options",
                "referrer-policy", "permissions-policy", "cache-control", "x-request-id");
    }

    private JsonNode body(HttpResponse<String> response, int status) throws Exception {
        assertThat(response.statusCode()).as(response.body()).isEqualTo(status);
        return objectMapper.readTree(response.body());
    }

    private String token(String email, String password) throws Exception {
        return body(login("{\"email\":\"" + email + "\",\"password\":\"" + password + "\"}", "203.0.113.60"), 200)
                .get("accessToken").asString();
    }

    private HttpResponse<String> login(String body, String visitor, String... moreHeaders) {
        try {
            HttpRequest.Builder request = HttpRequest.newBuilder(address("/api/auth/login"))
                    .header("Content-Type", "application/json")
                    .header("X-Forwarded-For", visitor)
                    .POST(HttpRequest.BodyPublishers.ofString(body));
            if (moreHeaders.length > 0) {
                request.headers(moreHeaders);
            }
            return client.send(request.build(), HttpResponse.BodyHandlers.ofString());
        } catch (Exception ex) {
            throw new IllegalStateException(ex);
        }
    }

    private HttpResponse<String> send(String method, String path, String token, String body) throws Exception {
        HttpRequest.Builder request = HttpRequest.newBuilder(address(path)).header("Content-Type", "application/json")
                .method(method, body == null ? HttpRequest.BodyPublishers.noBody() : HttpRequest.BodyPublishers.ofString(body));
        if (token != null) {
            request.header("Authorization", "Bearer " + token);
        }
        return client.send(request.build(), HttpResponse.BodyHandlers.ofString());
    }

    private URI address(String path) {
        return URI.create("http://localhost:" + port + path);
    }
}
