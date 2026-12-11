package com.inventory;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.inventory.dto.CategoryRequest;
import com.inventory.dto.CreateOrderRequest;
import com.inventory.dto.CreateProductRequest;
import com.inventory.dto.CreateUserRequest;
import com.inventory.dto.CustomerRequest;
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

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@Transactional
class OrderIntegrationTest extends AbstractMySqlIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @BeforeEach
    void cleanDatabaseForTestTx() {
        TestDataHelper.clearDomainTables(jdbcTemplate);
    }

    @Test
    void orderLifecycle_totalsSnapshotsMovementsRollbackAndVisibility() throws Exception {
        String adminToken = loginAndGetToken("admin@inventory.local", "Admin1234");

        // Create an employee
        mockMvc.perform(post("/api/users")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new CreateUserRequest(
                                "Order Clerk", "clerk@inventory.local", "Employee1", "EMPLOYEE"))))
                .andExpect(status().isCreated());
        String empToken = loginAndGetToken("clerk@inventory.local", "Employee1");

        // Employee can create & edit customer, cannot soft-delete customer (403)
        MvcResult custResult = mockMvc.perform(post("/api/customers")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + empToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new CustomerRequest(
                                "Acme Retail", "buyer@acmeretail.example", "555-0199", "100 Main St"))))
                .andExpect(status().isCreated())
                .andReturn();
        long customerId = objectMapper.readTree(custResult.getResponse().getContentAsString()).get("id").asLong();

        mockMvc.perform(delete("/api/customers/" + customerId)
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + empToken))
                .andExpect(status().isForbidden());

        // Create category and two products (10 units @ 50.00, 2 units @ 25.00)
        long catId = createCategory(adminToken, "Order-Electronics");
        long prodA = createProduct(adminToken, "ORD-A-01", "Monitor", catId, "50.00", 10);
        long prodB = createProduct(adminToken, "ORD-B-01", "Cable", catId, "25.00", 2);

        // Insufficient stock on item 2 must roll back item 1 as well
        CreateOrderRequest failingOrder = new CreateOrderRequest(
                customerId,
                List.of(new OrderItemRequest(prodA, 3), new OrderItemRequest(prodB, 5)),
                BigDecimal.ZERO,
                "Should fail");

        mockMvc.perform(post("/api/orders")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + empToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(failingOrder)))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.message").value(org.hamcrest.Matchers.containsString("ORD-B-01")));

        // Verify prodA quantity is untouched (still 10)
        mockMvc.perform(get("/api/products/" + prodA)
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + empToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.quantity").value(10));

        // Employee creates valid order: 2 * 50.00 + 1 * 25.00 = 125.00, discount 25.00, tax 10% = 10.00, total = 110.00
        MvcResult empOrderRes = mockMvc.perform(post("/api/orders")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + empToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new CreateOrderRequest(
                                customerId,
                                List.of(new OrderItemRequest(prodA, 2), new OrderItemRequest(prodB, 1)),
                                new BigDecimal("25.00"),
                                "First order"))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.status").value("PENDING"))
                .andExpect(jsonPath("$.subtotal").value(125.00))
                .andExpect(jsonPath("$.discount").value(25.00))
                .andExpect(jsonPath("$.tax").value(10.00))
                .andExpect(jsonPath("$.total").value(110.00))
                .andReturn();
        long empOrderId = objectMapper.readTree(empOrderRes.getResponse().getContentAsString()).get("id").asLong();

        // Stock reduced & OUT movement recorded
        mockMvc.perform(get("/api/products/" + prodA)
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + empToken))
                .andExpect(jsonPath("$.quantity").value(8));

        mockMvc.perform(get("/api/inventory/" + prodA + "/movements")
                        .param("type", "OUT")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + empToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(1))
                .andExpect(jsonPath("$.content[0].referenceType").value("ORDER"))
                .andExpect(jsonPath("$.content[0].referenceId").value(empOrderId));

        // Updating product price later must NOT alter order item price snapshot
        mockMvc.perform(put("/api/products/" + prodA)
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new UpdateProductRequest(
                                "ORD-A-01", "Monitor Updated", null, catId, null,
                                new BigDecimal("99.00"), null, 5))))
                .andExpect(status().isOk());

        mockMvc.perform(get("/api/orders/" + empOrderId)
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + empToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items[0].unitPrice").value(50.00))
                .andExpect(jsonPath("$.items[0].productNameSnapshot").value("Monitor"));

        // Admin creates a walk-in order; employee must NOT see it in list or getById
        MvcResult adminOrderRes = mockMvc.perform(post("/api/orders")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new CreateOrderRequest(
                                null,
                                List.of(new OrderItemRequest(prodA, 1)),
                                BigDecimal.ZERO,
                                "Walk-in"))))
                .andExpect(status().isCreated())
                .andReturn();
        long adminOrderId = objectMapper.readTree(adminOrderRes.getResponse().getContentAsString()).get("id").asLong();

        mockMvc.perform(get("/api/orders")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + empToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(1));

        mockMvc.perform(get("/api/orders/" + adminOrderId)
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + empToken))
                .andExpect(status().isForbidden());

        mockMvc.perform(get("/api/orders")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(2));

        // Cancel employee order: restores stock once, second cancel returns 409
        mockMvc.perform(patch("/api/orders/" + empOrderId + "/cancel")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + empToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("CANCELLED"));

        // prodA was 10 - 2 (empOrder) - 1 (adminOrder) + 2 (cancelled empOrder) = 9
        mockMvc.perform(get("/api/products/" + prodA)
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + adminToken))
                .andExpect(jsonPath("$.quantity").value(9));

        mockMvc.perform(patch("/api/orders/" + empOrderId + "/cancel")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + empToken))
                .andExpect(status().isConflict());

        // Complete admin order -> COMPLETED; cannot cancel afterwards (409)
        mockMvc.perform(patch("/api/orders/" + adminOrderId + "/complete")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("COMPLETED"));

        mockMvc.perform(patch("/api/orders/" + adminOrderId + "/cancel")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + adminToken))
                .andExpect(status().isConflict());
    }

    private long createCategory(String token, String name) throws Exception {
        MvcResult result = mockMvc.perform(post("/api/categories")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new CategoryRequest(name, null))))
                .andExpect(status().isCreated())
                .andReturn();
        return objectMapper.readTree(result.getResponse().getContentAsString()).get("id").asLong();
    }

    private long createProduct(String token, String sku, String name, long catId, String price, int qty)
            throws Exception {
        MvcResult result = mockMvc.perform(post("/api/products")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new CreateProductRequest(
                                sku, name, null, catId, null,
                                new BigDecimal(price), null, qty, 2))))
                .andExpect(status().isCreated())
                .andReturn();
        return objectMapper.readTree(result.getResponse().getContentAsString()).get("id").asLong();
    }

    private String loginAndGetToken(String email, String password) throws Exception {
        MvcResult result = mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new LoginRequest(email, password))))
                .andExpect(status().isOk())
                .andReturn();
        JsonNode body = objectMapper.readTree(result.getResponse().getContentAsString());
        return body.get("accessToken").asText();
    }
}
