package com.inventory;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.inventory.dto.CategoryRequest;
import com.inventory.dto.CreateUserRequest;
import com.inventory.dto.LoginRequest;
import org.junit.jupiter.api.AfterEach;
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

import java.math.BigDecimal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Runs the real sample-data load (no test transaction) so back-dating SQL and service calls behave as in
 * production, then clears the domain tables.
 */
@SpringBootTest
@AutoConfigureMockMvc
@Import(AdjustableBusinessClockConfig.class)
class DemoDataIntegrationTest extends AbstractMySqlIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @AfterEach
    void cleanUp() {
        TestDataHelper.clearDomainTables(jdbcTemplate);
        jdbcTemplate.update("DELETE FROM users WHERE email = ?", "demo-staff@inventory.local");
    }

    @Test
    void loadSampleData_populatesDashboardAndIsIdempotent() throws Exception {
        // Two minutes after midnight on New Year's Day in India: the hardest moment for "today".
        AdjustableBusinessClockConfig.setNow("2026-12-31T18:32:00Z");
        String adminToken = loginAndGetToken("admin@inventory.local", "Admin1234");

        // A category that already exists with a sample name is reused, not duplicated.
        mockMvc.perform(post("/api/categories")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new CategoryRequest("Beverages", "Pre-existing"))))
                .andExpect(status().isCreated());

        mockMvc.perform(post("/api/users")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new CreateUserRequest(
                                "Demo Staff", "demo-staff@inventory.local", "Employee1", "EMPLOYEE"))))
                .andExpect(status().isCreated());
        String employeeToken = loginAndGetToken("demo-staff@inventory.local", "Employee1");

        mockMvc.perform(post("/api/admin/demo-data")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + employeeToken))
                .andExpect(status().isForbidden());

        mockMvc.perform(get("/api/admin/demo-data")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.loaded").value(false));

        mockMvc.perform(post("/api/admin/demo-data")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + adminToken))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.categories").value(6))
                .andExpect(jsonPath("$.suppliers").value(6))
                .andExpect(jsonPath("$.products").value(38))
                .andExpect(jsonPath("$.orders").value(180))
                .andExpect(jsonPath("$.purchaseOrders").value(9));

        assertThat(jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM categories WHERE name = 'Beverages'", Integer.class)).isEqualTo(1);

        mockMvc.perform(get("/api/admin/demo-data")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + adminToken))
                .andExpect(jsonPath("$.loaded").value(true));

        mockMvc.perform(post("/api/admin/demo-data")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + adminToken))
                .andExpect(status().isConflict());

        // Orders are spread over roughly the last 90 days, with some today.
        Integer distinctDays = jdbcTemplate.queryForObject(
                "SELECT COUNT(DISTINCT DATE(CONVERT_TZ(created_at, '+00:00', '+05:30'))) FROM orders", Integer.class);
        assertThat(distinctDays).isGreaterThan(60);
        Integer ordersToday = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM orders WHERE created_at >= ? AND created_at < ?", Integer.class,
                "2026-12-31 18:30:00", "2027-01-01 18:30:00");
        assertThat(ordersToday).isGreaterThan(0);
        Integer mismatchedNumbers = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM orders WHERE order_number <> CONCAT('ORD-', DATE_FORMAT(CONVERT_TZ(created_at, '+00:00', '+05:30'), '%Y%m%d'), '-', LPAD(id, 4, '0'))",
                Integer.class);
        assertThat(mismatchedNumbers).isZero();

        // Purchase orders cover every lifecycle state.
        assertThat(jdbcTemplate.queryForList("SELECT DISTINCT status FROM purchase_orders", String.class))
                .containsExactlyInAnyOrder("DRAFT", "ORDERED", "RECEIVED");
        Integer partiallyReceived = jdbcTemplate.queryForObject(
                "SELECT COUNT(DISTINCT po.id) FROM purchase_orders po JOIN purchase_order_items i ON i.purchase_order_id = po.id "
                        + "WHERE po.status = 'ORDERED' AND i.quantity_received > 0", Integer.class);
        assertThat(partiallyReceived).isEqualTo(1);

        // No product went negative and the low-stock showcase exists.
        assertThat(jdbcTemplate.queryForObject("SELECT MIN(quantity) FROM products", Integer.class)).isZero();
        assertThat(jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM products WHERE quantity <= reorder_level", Integer.class)).isGreaterThanOrEqualTo(4);

        MvcResult summary = mockMvc.perform(get("/api/dashboard/summary")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andReturn();
        JsonNode body = objectMapper.readTree(summary.getResponse().getContentAsString());
        assertThat(new BigDecimal(body.get("monthSales").asText())).isPositive();
        assertThat(new BigDecimal(body.get("totalInventoryValue").asText())).isPositive();
        assertThat(body.get("outOfStockCount").asLong()).isGreaterThanOrEqualTo(2);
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
