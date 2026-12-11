package com.inventory;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.inventory.dto.CategoryRequest;
import com.inventory.dto.CreateProductRequest;
import com.inventory.dto.CreatePurchaseOrderItemRequest;
import com.inventory.dto.CreatePurchaseOrderRequest;
import com.inventory.dto.CreateUserRequest;
import com.inventory.dto.LoginRequest;
import com.inventory.dto.ReceivePurchaseOrderItemRequest;
import com.inventory.dto.ReceivePurchaseOrderRequest;
import com.inventory.dto.SupplierRequest;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@Transactional
class PurchaseOrderIntegrationTest extends AbstractMySqlIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Test
    void purchaseOrderWorkflow_partialReceiveOverReceiveRejectionAndReorderSuggestions() throws Exception {
        String adminToken = loginAndGetToken("admin@inventory.local", "Admin1234");

        // Create an employee
        mockMvc.perform(post("/api/users")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new CreateUserRequest(
                                "Receiver Staff", "receiver@inventory.local", "Employee1", "EMPLOYEE"))))
                .andExpect(status().isCreated());
        String empToken = loginAndGetToken("receiver@inventory.local", "Employee1");

        // Create category, supplier, and two products (one low-stock, one healthy-stock)
        long catId = createCategory(adminToken, "PO-Hardware");
        long supplierId = createSupplier(adminToken, "PO-Supplier-Corp");
        long lowStockProdId = createProduct(adminToken, "PO-LOW-01", "Low StockSSD", catId, supplierId, 3, 10);
        createProduct(adminToken, "PO-OK-01", "Healthy RAM", catId, supplierId, 30, 10);

        // Reorder suggestions returns only the low-stock product for this supplier
        mockMvc.perform(get("/api/suppliers/" + supplierId + "/reorder-suggestions")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + empToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].sku").value("PO-LOW-01"))
                .andExpect(jsonPath("$[0].currentQuantity").value(3))
                .andExpect(jsonPath("$[0].suggestedOrderQuantity").value(17));

        CreatePurchaseOrderRequest poRequest = new CreatePurchaseOrderRequest(
                supplierId,
                LocalDate.now().plusDays(7),
                "Urgent restock",
                List.of(new CreatePurchaseOrderItemRequest(lowStockProdId, 10, new BigDecimal("45.00"))));

        // Employee cannot create PO (403)
        mockMvc.perform(post("/api/purchase-orders")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + empToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(poRequest)))
                .andExpect(status().isForbidden());

        // Admin creates DRAFT PO (201)
        MvcResult poRes = mockMvc.perform(post("/api/purchase-orders")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(poRequest)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.status").value("DRAFT"))
                .andExpect(jsonPath("$.totalCost").value(450.00))
                .andReturn();
        long poId = objectMapper.readTree(poRes.getResponse().getContentAsString()).get("id").asLong();

        // Employee cannot submit order (403); Admin submits DRAFT -> ORDERED
        mockMvc.perform(patch("/api/purchase-orders/" + poId + "/order")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + empToken))
                .andExpect(status().isForbidden());

        mockMvc.perform(patch("/api/purchase-orders/" + poId + "/order")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("ORDERED"));

        // Employee partially receives 4 units -> stays ORDERED, product qty 3 -> 7
        mockMvc.perform(post("/api/purchase-orders/" + poId + "/receive")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + empToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new ReceivePurchaseOrderRequest(
                                List.of(new ReceivePurchaseOrderItemRequest(lowStockProdId, 4))))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("ORDERED"))
                .andExpect(jsonPath("$.items[0].quantityReceived").value(4))
                .andExpect(jsonPath("$.items[0].remainingQuantity").value(6));

        // Over-receiving 7 units (remaining is 6) returns 400 and leaves qty at 7
        mockMvc.perform(post("/api/purchase-orders/" + poId + "/receive")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + empToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new ReceivePurchaseOrderRequest(
                                List.of(new ReceivePurchaseOrderItemRequest(lowStockProdId, 7))))))
                .andExpect(status().isBadRequest());

        mockMvc.perform(get("/api/products/" + lowStockProdId)
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + empToken))
                .andExpect(jsonPath("$.quantity").value(7));

        // Cancelling after partial receipt is blocked (409)
        mockMvc.perform(patch("/api/purchase-orders/" + poId + "/cancel")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + adminToken))
                .andExpect(status().isConflict());

        // Receive remaining 6 units -> status transitions to RECEIVED, qty 7 -> 13
        mockMvc.perform(post("/api/purchase-orders/" + poId + "/receive")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + empToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new ReceivePurchaseOrderRequest(
                                List.of(new ReceivePurchaseOrderItemRequest(lowStockProdId, 6))))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("RECEIVED"))
                .andExpect(jsonPath("$.items[0].quantityReceived").value(10))
                .andExpect(jsonPath("$.items[0].remainingQuantity").value(0));

        mockMvc.perform(get("/api/products/" + lowStockProdId)
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + empToken))
                .andExpect(jsonPath("$.quantity").value(13));

        // Stock movements recorded with PURCHASE_ORDER reference
        mockMvc.perform(get("/api/inventory/" + lowStockProdId + "/movements")
                        .param("type", "IN")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + empToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content[0].referenceType").value("PURCHASE_ORDER"))
                .andExpect(jsonPath("$.content[0].referenceId").value(poId));

        // Filter POs by status, supplier, and search
        mockMvc.perform(get("/api/purchase-orders")
                        .param("status", "RECEIVED")
                        .param("supplierId", String.valueOf(supplierId))
                        .param("search", "PO-Supplier")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + empToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(1));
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

    private long createSupplier(String token, String name) throws Exception {
        MvcResult result = mockMvc.perform(post("/api/suppliers")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(
                                new SupplierRequest(name, "Sam", "sam@posupplier.example", "555-0111", "NY"))))
                .andExpect(status().isCreated())
                .andReturn();
        return objectMapper.readTree(result.getResponse().getContentAsString()).get("id").asLong();
    }

    private long createProduct(String token, String sku, String name, long catId, long supplierId, int qty, int reorder)
            throws Exception {
        MvcResult result = mockMvc.perform(post("/api/products")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new CreateProductRequest(
                                sku, name, null, catId, supplierId,
                                new BigDecimal("80.00"), new BigDecimal("45.00"), qty, reorder))))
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
