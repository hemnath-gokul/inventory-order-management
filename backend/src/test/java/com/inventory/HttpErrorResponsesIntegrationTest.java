package com.inventory;

import java.util.List;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.test.web.servlet.request.RequestPostProcessor;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.not;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.anonymous;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.request;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** BUG-003: a wrong request gets a 4xx answer that says what to correct, and changes nothing. */
@SpringBootTest
@AutoConfigureMockMvc
class HttpErrorResponsesIntegrationTest extends AbstractMySqlIntegrationTest {

    private static final List<String> TABLES = List.of(
            "orders", "order_items", "purchase_orders", "products", "categories", "customers", "users", "stock_movements");

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    private List<Integer> recordsBefore;

    @BeforeEach
    void countRecords() {
        recordsBefore = records();
    }

    @AfterEach
    void nothingWasSaved() {
        assertThat(records()).isEqualTo(recordsBefore);
    }

    @ParameterizedTest
    @CsvSource(delimiter = '|', value = {
            "/api/orders?status=wrong-value                        | status     | PENDING, COMPLETED, CANCELLED",
            "/api/inventory?status=wrong-value                     | status     | Use one of:",
            "/api/inventory/1/movements?type=wrong-value           | type       | Use one of:",
            "/api/purchase-orders?status=wrong-value               | status     | Use one of:",
            "/api/reports/sales?groupBy=wrong-value                | groupBy    | Use one of:",
            "/api/orders?customerId=wrong-value                    | customerId | Use a whole number",
            "/api/orders?customerId=99999999999999999999           | customerId | Use a whole number",
            "/api/reports/top-products?limit=wrong-value           | limit      | Use a whole number",
            "/api/orders/wrong-value                               | id         | Use a whole number",
            "/api/products/1.5                                     | id         | Use a whole number",
            "/api/products?active=wrong-value                      | active     | Use true or false",
            "/api/products?lowStockOnly=wrong-value                | lowStockOnly | Use true or false",
            "/api/reports/sales?from=wrong-value                   | from       | Use a date like 2026-12-23",
            "/api/reports/sales?to=2026-02-30                      | to         | Use a date like 2026-12-23",
            "/api/reports/sales/export?from=wrong-value            | from       | Use a date like 2026-12-23",
    })
    void unreadableParameter_returns400AndNamesIt(String address, String name, String hint) throws Exception {
        expectError(get(address).with(admin()), 400)
                .andExpect(jsonPath("$.message").value(containsString("'" + name + "'")))
                .andExpect(jsonPath("$.message").value(containsString(hint)));
    }

    @ParameterizedTest
    @ValueSource(strings = {
            "/api/orders", "/api/products", "/api/customers", "/api/suppliers", "/api/categories", "/api/users",
            "/api/notifications", "/api/purchase-orders", "/api/inventory",
            "/api/reports/low-stock", "/api/reports/inventory-valuation"})
    void pageNumberBeyondTheLimit_returns400(String address) throws Exception {
        expectError(get(address).param("page", "2147483647").param("size", "100").with(admin()), 400)
                .andExpect(jsonPath("$.message").value("Page number is too large"));
    }

    @ParameterizedTest
    @CsvSource({
            "/api/reports/sales,         from,     +999999999-01-01",
            "/api/reports/sales,         to,       +999999999-12-31",
            "/api/reports/top-products,  from,     +10000-01-01",
            "/api/orders,                dateFrom, +999999999-12-31T00:00:00",
            "/api/purchase-orders,       dateTo,   +999999999-12-31T00:00:00",
    })
    void yearTheDatabaseCannotHold_returns400(String address, String name, String value) throws Exception {
        MockHttpServletRequestBuilder request = get(address).param(name, value).with(admin());
        if (value.equals("+10000-01-01")) {
            request.param("to", value);
        }
        expectError(request, 400).andExpect(jsonPath("$.message").value(containsString("year")));
    }

    @ParameterizedTest
    @ValueSource(strings = {"", "null", "{\"items\":[", "[]", "{\"items\":[{\"productId\":1,\"quantity\":NaN}]}"})
    void missingOrMalformedBody_returns400(String body) throws Exception {
        expectError(json(post("/api/orders"), body).with(admin()), 400)
                .andExpect(jsonPath("$.message").value("The request body is missing or is not the expected JSON."));
    }

    @ParameterizedTest
    @CsvSource(delimiter = '|', quoteCharacter = '`', value = {
            "POST  | /api/orders         | {\"items\":[{\"productId\":\"wrong-value\",\"quantity\":1}]} | items[0].productId | Use a whole number",
            "POST  | /api/orders         | {\"items\":[{\"productId\":1,\"quantity\":99999999999}]}       | items[0].quantity  | request body",
            "POST  | /api/orders         | {\"items\":\"wrong-value\"}                                    | items              | request body",
            "PATCH | /api/users/1/status | {\"enabled\":\"wrong-value\"}                                  | enabled            | Use true or false",
            "POST  | /api/purchase-orders | {\"supplierId\":1,\"expectedDate\":\"wrong-value\"}           | expectedDate       | Use a date like 2026-12-23",
    })
    void wrongJsonType_returns400AndNamesTheField(String method, String address, String body, String field, String hint)
            throws Exception {
        expectError(json(request(HttpMethod.valueOf(method), address), body).with(admin()), 400)
                .andExpect(jsonPath("$.message").value(containsString("'" + field + "'")))
                .andExpect(jsonPath("$.message").value(containsString(hint)));
    }

    @ParameterizedTest
    @CsvSource(delimiter = '|', quoteCharacter = '`', value = {
            "/api/orders            | {\"items\":[{\"productId\":1,\"quantity\":1.7}]} | items[0].quantity",
            "/api/orders            | {\"items\":[{\"productId\":1.7,\"quantity\":1}]} | items[0].productId",
            "/api/inventory/receive | {\"productId\":1,\"quantity\":1.7}               | quantity",
    })
    void decimalForAWholeNumber_isRefusedInsteadOfRoundedDown(String address, String body, String field) throws Exception {
        expectError(json(post(address), body).with(admin()), 400)
                .andExpect(jsonPath("$.message").value(containsString("'" + field + "'")))
                .andExpect(jsonPath("$.message").value(containsString("Use a whole number")));
    }

    @ParameterizedTest
    @CsvSource(delimiter = '|', quoteCharacter = '`', value = {
            "/api/orders                    | {\"items\":[null]}",
            "/api/purchase-orders           | {\"supplierId\":1,\"items\":[null]}",
            "/api/purchase-orders/1/receive | {\"items\":[null]}",
    })
    void emptyListEntry_returns400(String address, String body) throws Exception {
        expectError(json(post(address), body).with(admin()), 400)
                .andExpect(jsonPath("$.message").value("Validation failed"))
                .andExpect(jsonPath("$.fieldErrors['items[0]']").value("Item must not be empty"));
    }

    @Test
    void purchaseOrderDateTheDatabaseCannotHold_returns400() throws Exception {
        String body = "{\"supplierId\":1,\"expectedDate\":\"+999999999-01-01\","
                + "\"items\":[{\"productId\":1,\"quantityOrdered\":1,\"unitCost\":1}]}";
        expectError(json(post("/api/purchase-orders"), body).with(admin()), 400)
                .andExpect(jsonPath("$.message").value(containsString("year")));
    }

    @ParameterizedTest
    @CsvSource({"DELETE, /api/orders, GET", "PUT, /api/orders/1, GET", "POST, /api/health, GET", "GET, /api/auth/login, POST"})
    void unsupportedMethod_returns405WithAllowHeader(String method, String address, String allowed) throws Exception {
        expectError(request(HttpMethod.valueOf(method), address).with(admin()), 405)
                .andExpect(header().string("Allow", containsString(allowed)))
                .andExpect(jsonPath("$.message").value(containsString(allowed)));
    }

    @ParameterizedTest
    @ValueSource(strings = {"text/plain", "application/xml", "broken"})
    void unsupportedContentType_returns415(String contentType) throws Exception {
        expectError(post("/api/orders").header("Content-Type", contentType).content("items=1").with(admin()), 415)
                .andExpect(jsonPath("$.message").value(containsString("application/json")));
    }

    @Test
    void missingContentType_returns415() throws Exception {
        expectError(post("/api/orders").content("{\"items\":[]}").with(admin()), 415);
    }

    @Test
    void existingAnswers_areUnchanged() throws Exception {
        expectError(get("/api/nope").with(admin()), 404).andExpect(jsonPath("$.message").value("Not found"));
        expectError(get("/api/orders/999999999").with(admin()), 404);
        expectError(json(post("/api/orders"), "{\"items\":[]}").with(admin()), 400)
                .andExpect(jsonPath("$.message").value("Validation failed"))
                .andExpect(jsonPath("$.fieldErrors.items").value("Order must contain at least one item"));
        for (String query : List.of("status=", "customerId=", "page=abc&size=abc", "page=-1&size=-5", "dateTo=9999-12-31T23:59:59")) {
            mockMvc.perform(get("/api/orders?" + query).with(admin())).andExpect(status().isOk());
        }
        mockMvc.perform(get("/api/reports/sales?from=9999-12-30&to=9999-12-31").with(admin())).andExpect(status().isOk());
    }

    @Test
    void employee_getsTheSameErrorsAndIsStillRefusedAdminWork() throws Exception {
        RequestPostProcessor employee = user("employee@example.com").roles("EMPLOYEE");
        expectError(get("/api/orders?status=wrong-value").with(employee), 400);
        expectError(json(post("/api/orders"), "{").with(employee), 400);
        expectError(request(HttpMethod.DELETE, "/api/orders").with(employee), 405);
        expectError(get("/api/reports/sales").with(employee), 403);
        expectError(json(post("/api/categories"), "{\"name\":\"Must not be saved\"}").with(employee), 403);
        // Unreadable requests to administrator-only addresses run nothing.
        expectError(get("/api/users/wrong-value").with(employee), 400);
        expectError(json(post("/api/categories"), "{").with(employee), 400);
    }

    @Test
    void demo_isRefusedEveryWriteBeforeTheRequestIsRead() throws Exception {
        RequestPostProcessor demo = user("demo@example.com").roles("DEMO");
        expectError(get("/api/orders?status=wrong-value").with(demo), 400);
        expectError(json(post("/api/orders"), "{").with(demo), 403);
        expectError(post("/api/orders").contentType(MediaType.TEXT_PLAIN).content("x").with(demo), 403);
        expectError(request(HttpMethod.DELETE, "/api/orders").with(demo), 403);
    }

    @Test
    void signedOut_gets401BeforeTheRequestIsRead() throws Exception {
        expectError(get("/api/orders?status=wrong-value").with(anonymous()), 401);
        expectError(json(post("/api/orders"), "{").with(anonymous()), 401);
        expectError(post("/api/orders").contentType(MediaType.TEXT_PLAIN).content("x").with(anonymous()), 401);
        expectError(request(HttpMethod.DELETE, "/api/orders").with(anonymous()), 401);
        expectError(get("/api/nope").with(anonymous()), 401);
        // Login is public, so its mistakes are explained.
        expectError(json(post("/api/auth/login"), "{").with(anonymous()), 400);
    }

    @Test
    void swagger_describesTheErrorAnswer() throws Exception {
        mockMvc.perform(get("/v3/api-docs"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.components.schemas.ErrorResponse.properties.message").exists())
                .andExpect(jsonPath("$.paths['/api/orders'].get.responses.default.content['application/json'].schema['$ref']")
                        .value("#/components/schemas/ErrorResponse"))
                .andExpect(jsonPath("$.paths['/api/orders'].get.responses['200']").exists());
    }

    private ResultActions expectError(MockHttpServletRequestBuilder request, int status) throws Exception {
        return mockMvc.perform(request.header("X-Request-Id", "bug-003"))
                .andExpect(status().is(status))
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_JSON))
                .andExpect(header().string("X-Request-Id", "bug-003"))
                .andExpect(jsonPath("$.status").value(status))
                .andExpect(jsonPath("$.timestamp").isNotEmpty())
                .andExpect(jsonPath("$.path").isNotEmpty())
                .andExpect(jsonPath("$.message").isNotEmpty())
                .andExpect(jsonPath("$.message").value(not(containsString("wrong-value"))))
                .andExpect(content().string(not(containsString("java."))))
                .andExpect(content().string(not(containsString("com.inventory"))))
                .andExpect(content().string(not(containsString("Exception"))));
    }

    private static MockHttpServletRequestBuilder json(MockHttpServletRequestBuilder request, String body) {
        return request.contentType(MediaType.APPLICATION_JSON).content(body);
    }

    private static RequestPostProcessor admin() {
        return user("admin@inventory.local").roles("ADMIN");
    }

    private List<Integer> records() {
        return TABLES.stream()
                .map(table -> jdbcTemplate.queryForObject("SELECT COUNT(*) FROM " + table, Integer.class))
                .toList();
    }
}
