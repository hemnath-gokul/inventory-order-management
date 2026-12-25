package com.inventory;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.inventory.dto.CategoryRequest;
import com.inventory.dto.CreateOrderRequest;
import com.inventory.dto.CreateProductRequest;
import com.inventory.dto.CreateUserRequest;
import com.inventory.dto.LoginRequest;
import com.inventory.dto.OrderItemRequest;
import com.inventory.dto.UpdateProductRequest;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

import static org.hamcrest.Matchers.containsString;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@Import(AdjustableBusinessClockConfig.class)
@Transactional
class ReportIntegrationTest extends AbstractMySqlIntegrationTest {

    private static final LocalDate TODAY = LocalDate.of(2026, 12, 23);

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @BeforeEach
    void cleanDatabaseForTestTx() {
        TestDataHelper.clearDomainTables(jdbcTemplate);
        AdjustableBusinessClockConfig.setNow("2026-12-23T06:30:00Z");
    }

    @Test
    void reportsAndDashboard_verifyAggregatesGroupingSnapshotProfitAndRbac() throws Exception {
        String adminToken = loginAndGetToken("admin@inventory.local", "Admin1234");

        mockMvc.perform(post("/api/users")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new CreateUserRequest(
                                "Report Viewer", "report.emp@inventory.local", "Employee1", "EMPLOYEE"))))
                .andExpect(status().isCreated());
        String empToken = loginAndGetToken("report.emp@inventory.local", "Employee1");

        long elecCatId = createCategory(adminToken, "Rep-Electronics");
        long officeCatId = createCategory(adminToken, "Rep-Office");

        // PROD-A: 10 units @ price 100.00, cost 60.00
        long prodA = createProduct(adminToken, "REP-A-01", "Laptop Dock", elecCatId, "100.00", "60.00", 10, 3);
        // PROD-B: 2 units (LOW) @ price 50.00, cost 20.00
        long prodB = createProduct(adminToken, "REP-B-01", "Paper Pack", officeCatId, "50.00", "20.00", 2, 5);
        // PROD-C: 0 units (OUT_OF_STOCK) @ price 30.00, cost 10.00
        createProduct(adminToken, "REP-C-01", "Stapler", officeCatId, "30.00", "10.00", 0, 5);

        // Order 1 (today, COMPLETED): 2 * 100.00 = 200.00 + 10% tax = 220.00; cost = 120.00
        long order1 = createOrder(adminToken, prodA, 2);
        mockMvc.perform(patch("/api/orders/" + order1 + "/complete")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + adminToken))
                .andExpect(status().isOk());

        // Order 2 (backdated 40 days, COMPLETED): 1 * 50.00 = 50.00 + 10% tax = 55.00; cost = 20.00
        long order2 = createOrder(adminToken, prodB, 1);
        mockMvc.perform(patch("/api/orders/" + order2 + "/complete")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + adminToken))
                .andExpect(status().isOk());
        // Fixed times keep "today" independent of when and where the test runs.
        setCreatedAt(order1, TODAY + " 05:00:00");
        setCreatedAt(order2, TODAY.minusDays(40) + " 10:00:00");

        // Order 3 (PENDING) & Order 4 (CANCELLED): must NOT count as sales
        createOrder(adminToken, prodA, 1);
        long order4 = createOrder(adminToken, prodA, 1);
        mockMvc.perform(patch("/api/orders/" + order4 + "/cancel")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + adminToken))
                .andExpect(status().isOk());

        // Change PROD-A cost_price later to 95.00: completed Order 1 cost snapshot must stay 60.00!
        mockMvc.perform(put("/api/products/" + prodA)
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new UpdateProductRequest(
                                "REP-A-01", "Laptop Dock", null, elecCatId, null,
                                new BigDecimal("100.00"), new BigDecimal("95.00"), 3))))
                .andExpect(status().isOk());

        // Dashboard summary as ADMIN includes profit & inventory valuation
        // Remaining stock: prodA = 7 (10 - 2 - 1) @ cost 95 = 665; prodB = 1 @ cost 20 = 20; prodC = 0 -> 685.00
        mockMvc.perform(get("/api/dashboard/summary")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.todaySales").value(220.00))
                .andExpect(jsonPath("$.todayCost").value(120.00))
                .andExpect(jsonPath("$.todayProfit").value(80.00))
                .andExpect(jsonPath("$.pendingOrders").value(1))
                .andExpect(jsonPath("$.lowStockCount").value(1))
                .andExpect(jsonPath("$.outOfStockCount").value(1))
                .andExpect(jsonPath("$.totalInventoryValue").value(685.00));

        // Dashboard summary as EMPLOYEE hides cost, profit, and inventory valuation
        mockMvc.perform(get("/api/dashboard/summary")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + empToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.todaySales").value(220.00))
                .andExpect(jsonPath("$.lowStockCount").value(1))
                .andExpect(jsonPath("$.outOfStockCount").value(1))
                .andExpect(jsonPath("$.todayCost").doesNotExist())
                .andExpect(jsonPath("$.todayProfit").doesNotExist())
                .andExpect(jsonPath("$.monthCost").doesNotExist())
                .andExpect(jsonPath("$.monthProfit").doesNotExist())
                .andExpect(jsonPath("$.totalInventoryValue").doesNotExist());

        // Employee can access low-stock report, blocked from admin-only reports (403)
        mockMvc.perform(get("/api/reports/low-stock")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + empToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(2));

        mockMvc.perform(get("/api/reports/sales")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + empToken))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/reports/top-products")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + empToken))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/reports/sales-by-category")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + empToken))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/reports/inventory-valuation")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + empToken))
                .andExpect(status().isForbidden());

        // Sales grouped by DAY and MONTH over 60-day range
        String fromParam = TODAY.minusDays(60).toString();
        String toParam = TODAY.toString();

        mockMvc.perform(get("/api/reports/sales")
                        .param("from", fromParam)
                        .param("to", toParam)
                        .param("groupBy", "DAY")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(2))
                .andExpect(jsonPath("$[0].revenue").value(55.00))
                .andExpect(jsonPath("$[1].revenue").value(220.00))
                .andExpect(jsonPath("$[1].profit").value(80.00));

        // Top products & sales-by-category
        mockMvc.perform(get("/api/reports/top-products")
                        .param("from", fromParam)
                        .param("to", toParam)
                        .param("limit", "5")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].sku").value("REP-A-01"))
                .andExpect(jsonPath("$[0].unitsSold").value(2))
                .andExpect(jsonPath("$[0].revenue").value(200.00))
                .andExpect(jsonPath("$[0].cost").value(120.00))
                .andExpect(jsonPath("$[0].profit").value(80.00));

        mockMvc.perform(get("/api/reports/sales-by-category")
                        .param("from", fromParam)
                        .param("to", toParam)
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].categoryName").value("Rep-Electronics"))
                .andExpect(jsonPath("$[0].revenue").value(200.00));

        // Inventory valuation & CSV exports
        mockMvc.perform(get("/api/reports/inventory-valuation")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(3));

        mockMvc.perform(get("/api/reports/sales")
                        .param("from", fromParam)
                        .param("to", toParam)
                        .param("format", "csv")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(header().string(HttpHeaders.CONTENT_TYPE, containsString("text/csv")))
                .andExpect(content().string(containsString("Period,Order Count,Revenue,Average Order Value,Cost,Profit,Net Sales,Tax")));

        mockMvc.perform(get("/api/reports/inventory-valuation/export")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(header().string(HttpHeaders.CONTENT_TYPE, containsString("text/csv")))
                .andExpect(content().string(containsString("REP-A-01")));

        // Invalid date range returns 400
        mockMvc.perform(get("/api/reports/sales")
                        .param("from", toParam)
                        .param("to", fromParam)
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + adminToken))
                .andExpect(status().isBadRequest());
    }

    private void setCreatedAt(long orderId, String utc) {
        jdbcTemplate.update("UPDATE orders SET created_at = ?, updated_at = ? WHERE id = ?", utc, utc, orderId);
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

    private long createProduct(
            String token, String sku, String name, long catId, String price, String cost, int qty, int reorder)
            throws Exception {
        MvcResult result = mockMvc.perform(post("/api/products")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new CreateProductRequest(
                                sku, name, null, catId, null,
                                new BigDecimal(price), new BigDecimal(cost), qty, reorder))))
                .andExpect(status().isCreated())
                .andReturn();
        return objectMapper.readTree(result.getResponse().getContentAsString()).get("id").asLong();
    }

    private long createOrder(String token, long productId, int qty) throws Exception {
        MvcResult result = mockMvc.perform(post("/api/orders")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new CreateOrderRequest(
                                null, List.of(new OrderItemRequest(productId, qty)), BigDecimal.ZERO, null))))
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
