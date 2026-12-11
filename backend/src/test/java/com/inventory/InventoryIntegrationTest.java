package com.inventory;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.inventory.dto.AdjustStockRequest;
import com.inventory.dto.CategoryRequest;
import com.inventory.dto.CreateProductRequest;
import com.inventory.dto.CreateUserRequest;
import com.inventory.dto.LoginRequest;
import com.inventory.dto.ReceiveStockRequest;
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

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@Transactional
class InventoryIntegrationTest extends AbstractMySqlIntegrationTest {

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
    void inventoryWorkflow_rbacMovementsAndLowStockNotifications() throws Exception {
        String adminToken = loginAndGetToken("admin@inventory.local", "Admin1234");

        // Create an employee
        mockMvc.perform(post("/api/users")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new CreateUserRequest(
                                "Warehouse Staff", "warehouse@inventory.local", "Employee1", "EMPLOYEE"))))
                .andExpect(status().isCreated());
        String empToken = loginAndGetToken("warehouse@inventory.local", "Employee1");

        // Create category and product with initial quantity 12, reorder level 10
        MvcResult catResult = mockMvc.perform(post("/api/categories")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new CategoryRequest("Cables", null))))
                .andExpect(status().isCreated())
                .andReturn();
        long categoryId = objectMapper.readTree(catResult.getResponse().getContentAsString()).get("id").asLong();

        MvcResult prodResult = mockMvc.perform(post("/api/products")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new CreateProductRequest(
                                "CBL-HDM-01", "HDMI Cable", null, categoryId, null,
                                new BigDecimal("14.99"), null, 12, 10))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.quantity").value(12))
                .andReturn();
        long productId = objectMapper.readTree(prodResult.getResponse().getContentAsString()).get("id").asLong();

        // Employee can receive stock (12 -> 20)
        mockMvc.perform(post("/api/inventory/receive")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + empToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(
                                new ReceiveStockRequest(productId, 8, "Morning delivery"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.type").value("IN"))
                .andExpect(jsonPath("$.quantityBefore").value(12))
                .andExpect(jsonPath("$.quantityAfter").value(20));

        // Employee cannot adjust stock (403)
        mockMvc.perform(post("/api/inventory/adjust")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + empToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(
                                new AdjustStockRequest(productId, 8, null, "Cycle count"))))
                .andExpect(status().isForbidden());

        // Admin adjusts stock below reorder level (20 -> 8): triggers 1 LOW_STOCK alert
        mockMvc.perform(post("/api/inventory/adjust")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(
                                new AdjustStockRequest(productId, 8, null, "Damaged batch"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.type").value("ADJUSTMENT"))
                .andExpect(jsonPath("$.quantity").value(12))
                .andExpect(jsonPath("$.quantityBefore").value(20))
                .andExpect(jsonPath("$.quantityAfter").value(8));

        // Negative adjustment rejected with 409
        mockMvc.perform(post("/api/inventory/adjust")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(
                                new AdjustStockRequest(productId, null, -15, "Invalid count"))))
                .andExpect(status().isConflict());

        // Inventory overview filtered by status=LOW
        mockMvc.perform(get("/api/inventory")
                        .param("status", "LOW")
                        .param("categoryId", String.valueOf(categoryId))
                        .param("search", "CBL-HDM")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + empToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(1))
                .andExpect(jsonPath("$.content[0].status").value("LOW"))
                .andExpect(jsonPath("$.content[0].quantity").value(8));

        // Movements filtered by type=ADJUSTMENT
        mockMvc.perform(get("/api/inventory/" + productId + "/movements")
                        .param("type", "ADJUSTMENT")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + empToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(1))
                .andExpect(jsonPath("$.content[0].reason").value("Damaged batch"));

        // Unread notification check & mark as read
        mockMvc.perform(get("/api/notifications/unread-count")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + empToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.unreadCount").value(1));

        MvcResult notifList = mockMvc.perform(get("/api/notifications")
                        .param("unreadOnly", "true")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + empToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(1))
                .andReturn();
        long notificationId = objectMapper.readTree(notifList.getResponse().getContentAsString())
                .get("content").get(0).get("id").asLong();

        mockMvc.perform(patch("/api/notifications/" + notificationId + "/read")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + empToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.read").value(true));

        mockMvc.perform(get("/api/notifications/unread-count")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + empToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.unreadCount").value(0));

        // Restock above reorder level (8 -> 15) then adjust back down (15 -> 5): re-arms alert
        mockMvc.perform(post("/api/inventory/receive")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + empToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(
                                new ReceiveStockRequest(productId, 7, "Restock"))))
                .andExpect(status().isOk());

        mockMvc.perform(post("/api/inventory/adjust")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(
                                new AdjustStockRequest(productId, 5, null, "Recount"))))
                .andExpect(status().isOk());

        mockMvc.perform(get("/api/notifications/unread-count")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + empToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.unreadCount").value(1));

        mockMvc.perform(patch("/api/notifications/read-all")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + empToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.updatedCount").value(1));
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
