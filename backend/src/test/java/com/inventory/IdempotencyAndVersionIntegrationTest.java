package com.inventory;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.inventory.dto.AdjustStockRequest;
import com.inventory.dto.CategoryRequest;
import com.inventory.dto.CreateOrderRequest;
import com.inventory.dto.CreateProductRequest;
import com.inventory.dto.LoginRequest;
import com.inventory.dto.OrderItemRequest;
import com.inventory.dto.UpdateProductRequest;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** HTTP contract for Sprint 1: Idempotency-Key on POST /api/orders and expectedVersion checks (409). */
@SpringBootTest
@AutoConfigureMockMvc
@Transactional
class IdempotencyAndVersionIntegrationTest extends AbstractMySqlIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    private String adminToken;
    private long productId;

    @BeforeEach
    void setUp() throws Exception {
        TestDataHelper.clearDomainTables(jdbcTemplate);
        adminToken = login("admin@inventory.local", "Admin1234");
        long categoryId = readId(mockMvc.perform(post("/api/categories")
                        .header(HttpHeaders.AUTHORIZATION, bearer())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(new CategoryRequest("Idempotency Cat", null))))
                .andExpect(status().isCreated())
                .andReturn());
        productId = readId(mockMvc.perform(post("/api/products")
                        .header(HttpHeaders.AUTHORIZATION, bearer())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(new CreateProductRequest(
                                "IDEM-001", "Retry Widget", null, categoryId, null,
                                new BigDecimal("250.00"), null, 10, 2))))
                .andExpect(status().isCreated())
                .andReturn());
    }

    @Test
    void retriedOrderWithSameKey_returnsOriginalOrderAndTakesStockOnce() throws Exception {
        CreateOrderRequest order = new CreateOrderRequest(
                null, List.of(new OrderItemRequest(productId, 3)), null, "Network retry");

        MvcResult first = postOrder(order, "checkout-abc-123")
                .andExpect(status().isCreated())
                .andExpect(header().doesNotExist("Idempotent-Replayed"))
                .andReturn();
        MvcResult retry = postOrder(order, "checkout-abc-123")
                .andExpect(status().isCreated())
                .andExpect(header().string("Idempotent-Replayed", "true"))
                .andReturn();

        JsonNode firstBody = body(first);
        JsonNode retryBody = body(retry);
        assertThat(retryBody.get("id").asLong()).isEqualTo(firstBody.get("id").asLong());
        assertThat(retryBody.get("orderNumber").asText()).isEqualTo(firstBody.get("orderNumber").asText());

        mockMvc.perform(get("/api/products/" + productId).header(HttpHeaders.AUTHORIZATION, bearer()))
                .andExpect(jsonPath("$.quantity").value(7));
        assertThat(jdbcTemplate.queryForObject("SELECT COUNT(*) FROM orders", Integer.class)).isEqualTo(1);
    }

    @Test
    void sameKeyWithDifferentBody_isRejectedWith422() throws Exception {
        postOrder(new CreateOrderRequest(null, List.of(new OrderItemRequest(productId, 1)), null, null), "key-1")
                .andExpect(status().isCreated());

        postOrder(new CreateOrderRequest(null, List.of(new OrderItemRequest(productId, 2)), null, null), "key-1")
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.message").value(org.hamcrest.Matchers.containsString("different request body")));
    }

    @Test
    void differentKeysOrNoKey_createSeparateOrders() throws Exception {
        CreateOrderRequest order = new CreateOrderRequest(null, List.of(new OrderItemRequest(productId, 1)), null, null);
        postOrder(order, "key-a").andExpect(status().isCreated());
        postOrder(order, "key-b").andExpect(status().isCreated());
        postOrder(order, null).andExpect(status().isCreated());

        assertThat(jdbcTemplate.queryForObject("SELECT COUNT(*) FROM orders", Integer.class)).isEqualTo(3);
    }

    @Test
    void malformedKey_isRejectedWith400() throws Exception {
        postOrder(new CreateOrderRequest(null, List.of(new OrderItemRequest(productId, 1)), null, null), "not a valid key!")
                .andExpect(status().isBadRequest());
    }

    @Test
    void productUpdateWithStaleVersion_returns409AndKeepsTheOtherEdit() throws Exception {
        long version = body(mockMvc.perform(get("/api/products/" + productId)
                        .header(HttpHeaders.AUTHORIZATION, bearer()))
                .andReturn()).get("version").asLong();
        long categoryId = jdbcTemplate.queryForObject(
                "SELECT category_id FROM products WHERE id = ?", Long.class, productId);

        // Editor A saves first; the response carries the new version.
        mockMvc.perform(put("/api/products/" + productId)
                        .header(HttpHeaders.AUTHORIZATION, bearer())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(new UpdateProductRequest("IDEM-001", "Retry Widget", null, categoryId, null,
                                new BigDecimal("300.00"), null, 2, version))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.version").value(version + 1));

        // Editor B still holds the old version.
        mockMvc.perform(put("/api/products/" + productId)
                        .header(HttpHeaders.AUTHORIZATION, bearer())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(new UpdateProductRequest("IDEM-001", "Retry Widget", null, categoryId, null,
                                new BigDecimal("199.00"), null, 2, version))))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.message").value(org.hamcrest.Matchers.containsString("changed by someone else")));

        mockMvc.perform(get("/api/products/" + productId).header(HttpHeaders.AUTHORIZATION, bearer()))
                .andExpect(jsonPath("$.unitPrice").value(300.00));
    }

    @Test
    void stockAdjustmentAfterASale_withStaleVersion_returns409() throws Exception {
        long versionSeenOnInventoryPage = body(mockMvc.perform(get("/api/inventory")
                        .header(HttpHeaders.AUTHORIZATION, bearer()))
                .andExpect(jsonPath("$.content[0].version").exists())
                .andReturn()).get("content").get(0).get("version").asLong();

        // A sale happens after the admin opened the adjust dialog.
        postOrder(new CreateOrderRequest(null, List.of(new OrderItemRequest(productId, 4)), null, null), "sale-1")
                .andExpect(status().isCreated());

        mockMvc.perform(post("/api/inventory/adjust")
                        .header(HttpHeaders.AUTHORIZATION, bearer())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(new AdjustStockRequest(productId, 10, null, "Recount", versionSeenOnInventoryPage))))
                .andExpect(status().isConflict());

        mockMvc.perform(get("/api/products/" + productId).header(HttpHeaders.AUTHORIZATION, bearer()))
                .andExpect(jsonPath("$.quantity").value(6));
    }

    private org.springframework.test.web.servlet.ResultActions postOrder(CreateOrderRequest order, String key)
            throws Exception {
        var request = post("/api/orders")
                .header(HttpHeaders.AUTHORIZATION, bearer())
                .contentType(MediaType.APPLICATION_JSON)
                .content(json(order));
        if (key != null) {
            request.header("Idempotency-Key", key);
        }
        return mockMvc.perform(request);
    }

    private String bearer() {
        return "Bearer " + adminToken;
    }

    private String json(Object value) throws Exception {
        return objectMapper.writeValueAsString(value);
    }

    private JsonNode body(MvcResult result) throws Exception {
        return objectMapper.readTree(result.getResponse().getContentAsString());
    }

    private long readId(MvcResult result) throws Exception {
        return body(result).get("id").asLong();
    }

    private String login(String email, String password) throws Exception {
        return body(mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(new LoginRequest(email, password))))
                .andExpect(status().isOk())
                .andReturn()).get("accessToken").asText();
    }
}
