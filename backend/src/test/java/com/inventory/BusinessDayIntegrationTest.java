package com.inventory;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.inventory.dto.CategoryRequest;
import com.inventory.dto.CreateOrderRequest;
import com.inventory.dto.CreateProductRequest;
import com.inventory.dto.LoginRequest;
import com.inventory.dto.OrderItemRequest;
import com.inventory.dto.SalesGroupBy;
import com.inventory.dto.SalesReportRowResponse;
import com.inventory.repository.ReportRepository;
import jakarta.persistence.EntityManager;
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
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.startsWith;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * BUG-001: the Indian business day starts at 18:30 UTC the evening before. Every order here sits on
 * one side of such a boundary. One unit costs 100.00 plus 10% tax, so each unit sold adds 110.00.
 */
@SpringBootTest
@AutoConfigureMockMvc
@Import(AdjustableBusinessClockConfig.class)
@Transactional
class BusinessDayIntegrationTest extends AbstractMySqlIntegrationTest {

    private static final String LAST_MOMENT_OF_22_DEC = "2026-12-22 18:29:59.999999";
    private static final String MIDNIGHT_23_DEC = "2026-12-22 18:30:00.000000";
    private static final String LAST_MOMENT_OF_23_DEC = "2026-12-23 18:29:59.999999";
    private static final String MIDNIGHT_24_DEC = "2026-12-23 18:30:00.000000";

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @Autowired
    private EntityManager entityManager;

    @Autowired
    private ReportRepository reportRepository;

    private String token;
    private long productId;

    @BeforeEach
    void setUp() throws Exception {
        TestDataHelper.clearDomainTables(jdbcTemplate);
        AdjustableBusinessClockConfig.setNow("2026-12-23T06:30:00Z");
        String login = mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(new LoginRequest("admin@inventory.local", "Admin1234"))))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        token = objectMapper.readTree(login).get("accessToken").asText();
        long categoryId = create("/api/categories", new CategoryRequest("Boundary", null));
        productId = create("/api/products", new CreateProductRequest(
                "BD-01", "Boundary item", null, categoryId, null,
                new BigDecimal("100.00"), new BigDecimal("60.00"), 500, 5));
    }

    @Test
    void salesReport_splitsDaysAtIndianMidnight() throws Exception {
        saleAt(LAST_MOMENT_OF_22_DEC, 1);
        saleAt(MIDNIGHT_23_DEC, 2);
        saleAt(LAST_MOMENT_OF_23_DEC, 3);
        saleAt(MIDNIGHT_24_DEC, 4);

        salesReport("2026-12-22", "2026-12-24", "DAY")
                .andExpect(jsonPath("$.length()").value(3))
                .andExpect(jsonPath("$[0].period").value("2026-12-22"))
                .andExpect(jsonPath("$[0].revenue").value(110.00))
                .andExpect(jsonPath("$[1].period").value("2026-12-23"))
                .andExpect(jsonPath("$[1].revenue").value(550.00))
                .andExpect(jsonPath("$[2].period").value("2026-12-24"))
                .andExpect(jsonPath("$[2].revenue").value(440.00));

        salesReport("2026-12-23", "2026-12-23", "DAY")
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].orderCount").value(2))
                .andExpect(jsonPath("$[0].revenue").value(550.00));
    }

    @Test
    void salesReport_splitsMonthsAtIndianMidnight() throws Exception {
        saleAt("2026-11-30 18:29:59.999999", 1);
        saleAt("2026-11-30 18:30:00.000000", 2);

        salesReport("2026-11-01", "2026-12-31", "MONTH")
                .andExpect(jsonPath("$.length()").value(2))
                .andExpect(jsonPath("$[0].period").value("2026-11"))
                .andExpect(jsonPath("$[0].revenue").value(110.00))
                .andExpect(jsonPath("$[1].period").value("2026-12"))
                .andExpect(jsonPath("$[1].revenue").value(220.00));
    }

    @Test
    void salesReport_splitsYearsAtIndianMidnight() throws Exception {
        saleAt("2026-12-31 18:29:59.999999", 1);
        saleAt("2026-12-31 18:30:00.000000", 2);

        salesReport("2027-01-01", "2027-01-31", "DAY")
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].period").value("2027-01-01"))
                .andExpect(jsonPath("$[0].revenue").value(220.00));
        salesReport("2026-12-01", "2027-01-31", "MONTH")
                .andExpect(jsonPath("$[0].period").value("2026-12"))
                .andExpect(jsonPath("$[1].period").value("2027-01"));
    }

    @Test
    void salesReport_startsWeeksOnMondayInIndia() throws Exception {
        // 28 December 2026 is a Monday.
        saleAt("2026-12-27 18:29:59.999999", 1);
        saleAt("2026-12-27 18:30:00.000000", 2);

        salesReport("2026-12-21", "2027-01-03", "WEEK")
                .andExpect(jsonPath("$.length()").value(2))
                .andExpect(jsonPath("$[0].period").value("2026-W52"))
                .andExpect(jsonPath("$[0].revenue").value(110.00))
                .andExpect(jsonPath("$[1].period").value("2026-W53"))
                .andExpect(jsonPath("$[1].revenue").value(220.00));
    }

    @Test
    void salesReport_handlesDaylightSavingInOtherZones() throws Exception {
        // New York moves from UTC-4 to UTC-5 on 1 November 2026 at 06:00 UTC.
        saleAt("2026-11-01 03:30:00.000000", 1); // 31 October 23:30
        saleAt("2026-11-01 04:30:00.000000", 2); // 1 November 00:30, before the change
        saleAt("2026-11-02 04:30:00.000000", 3); // 1 November 23:30, after the change

        List<SalesReportRowResponse> rows = reportRepository.getSalesReport(
                LocalDateTime.parse("2026-10-31T04:00:00"), LocalDateTime.parse("2026-11-03T05:00:00"),
                SalesGroupBy.DAY, ZoneId.of("America/New_York"));

        assertThat(rows).extracting(SalesReportRowResponse::period).containsExactly("2026-10-31", "2026-11-01");
        assertThat(rows.get(1).revenue()).isEqualByComparingTo("550.00");
    }

    @Test
    void productAndCategoryReports_useTheSameDay() throws Exception {
        saleAt(LAST_MOMENT_OF_22_DEC, 1);
        saleAt(MIDNIGHT_23_DEC, 2);
        saleAt(MIDNIGHT_24_DEC, 4);

        for (String path : List.of("/api/reports/top-products", "/api/reports/sales-by-category")) {
            call(get(path).param("from", "2026-12-23").param("to", "2026-12-23"))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.length()").value(1))
                    .andExpect(jsonPath("$[0].unitsSold").value(2));
        }
    }

    @Test
    void salesCsv_matchesTheReport() throws Exception {
        saleAt(LAST_MOMENT_OF_22_DEC, 1);
        saleAt(MIDNIGHT_23_DEC, 2);

        call(get("/api/reports/sales/export").param("from", "2026-12-22").param("to", "2026-12-23"))
                .andExpect(status().isOk())
                .andExpect(content().string("""
                        Period,Order Count,Revenue,Average Order Value,Cost,Profit,Net Sales,Tax
                        2026-12-22,1,110.00,110.00,60.00,40.00,100.00,10.00
                        2026-12-23,1,220.00,220.00,120.00,80.00,200.00,20.00
                        """));
    }

    @Test
    void dashboardAndDefaultReportAgree_justAfterIndianMidnight() throws Exception {
        // 1 January 2027, 02:00 in India. The UTC date is still 31 December 2026.
        AdjustableBusinessClockConfig.setNow("2026-12-31T20:30:00Z");
        saleAt("2026-12-31 18:29:59.999999", 1);
        saleAt("2026-12-31 20:00:00.000000", 2);

        call(get("/api/dashboard/summary"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.todaySales").value(220.00))
                .andExpect(jsonPath("$.monthSales").value(220.00))
                .andExpect(jsonPath("$.ordersToday").value(1));
        // Without dates, the report covers the 30 days ending today.
        call(get("/api/reports/sales"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(2))
                .andExpect(jsonPath("$[1].period").value("2027-01-01"))
                .andExpect(jsonPath("$[1].revenue").value(220.00));
    }

    @Test
    void newOrderNumber_usesTheIndianDate_andExistingNumbersStay() throws Exception {
        AdjustableBusinessClockConfig.setNow("2026-12-31T18:29:59.999Z");
        long before = placeOrder(1);
        AdjustableBusinessClockConfig.setNow("2026-12-31T18:30:00Z");
        long after = placeOrder(1);

        assertThat(orderNumber(before)).isEqualTo(String.format("ORD-20261231-%04d", before));
        assertThat(orderNumber(after)).isEqualTo(String.format("ORD-20270101-%04d", after));

        jdbcTemplate.update("UPDATE orders SET order_number = 'ORD-20250101-LEGACY' WHERE id = ?", before);
        entityManager.clear(); // a real request would not see this test's cached copy
        call(patch("/api/orders/" + before + "/complete"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.orderNumber").value("ORD-20250101-LEGACY"));
    }

    @Test
    void orderDateFilter_withoutZoneMeansIndianTime() throws Exception {
        placeOrderAt(LAST_MOMENT_OF_22_DEC);
        long first = placeOrderAt(MIDNIGHT_23_DEC);
        long last = placeOrderAt(LAST_MOMENT_OF_23_DEC);
        placeOrderAt(MIDNIGHT_24_DEC);

        assertOrders("2026-12-23T00:00:00", "2026-12-23T23:59:59.999999", first, last);
        assertOrders("2026-12-22T18:30:00Z", "2026-12-23T18:29:59.999999Z", first, last);
        assertOrders("2026-12-23T00:00:00+05:30", "2026-12-23T23:59:59.999999+05:30", first, last);
    }

    @Test
    void stockHistoryAndPurchaseOrderFilters_useIndianTime() throws Exception {
        long before = placeOrderAt(LAST_MOMENT_OF_22_DEC);
        long inside = placeOrderAt(MIDNIGHT_23_DEC);
        jdbcTemplate.update("UPDATE stock_movements SET created_at = ? WHERE reference_id = ?",
                LAST_MOMENT_OF_22_DEC, before);
        jdbcTemplate.update("UPDATE stock_movements SET created_at = ? WHERE reference_id = ?",
                MIDNIGHT_23_DEC, inside);
        call(get("/api/inventory/" + productId + "/movements")
                .param("type", "OUT").param("from", "2026-12-23T00:00:00").param("to", "2026-12-23T23:59:59.999999"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(1))
                .andExpect(jsonPath("$.content[0].referenceId").value(inside));

        jdbcTemplate.update("INSERT INTO suppliers (name) VALUES ('Boundary supplier')");
        for (String[] po : new String[][] {{"PO-BEFORE", LAST_MOMENT_OF_22_DEC}, {"PO-INSIDE", MIDNIGHT_23_DEC}}) {
            jdbcTemplate.update("INSERT INTO purchase_orders (po_number, supplier_id, status, created_by, created_at) "
                    + "SELECT ?, s.id, 'DRAFT', u.id, ? FROM suppliers s, users u "
                    + "WHERE s.name = 'Boundary supplier' AND u.email = 'admin@inventory.local'", po[0], po[1]);
        }
        call(get("/api/purchase-orders")
                .param("dateFrom", "2026-12-23T00:00:00").param("dateTo", "2026-12-23T23:59:59.999999"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(1))
                .andExpect(jsonPath("$.content[0].poNumber").value("PO-INSIDE"));
    }

    @Test
    void invalidDateFilter_isABadRequest() throws Exception {
        call(get("/api/orders").param("dateFrom", "yesterday")).andExpect(status().isBadRequest());
    }

    @Test
    void savedTimestamps_areUtcWhateverTheComputerTimeZone() throws Exception {
        long id = placeOrder(1);

        Integer secondsFromUtcNow = jdbcTemplate.queryForObject(
                "SELECT ABS(TIMESTAMPDIFF(SECOND, created_at, UTC_TIMESTAMP(6))) FROM orders WHERE id = ?",
                Integer.class, id);
        assertThat(secondsFromUtcNow).isLessThan(60);
        call(get("/api/orders/" + id)).andExpect(jsonPath("$.orderNumber").value(startsWith("ORD-20261223-")));
    }

    private void saleAt(String utc, int quantity) throws Exception {
        long id = placeOrder(quantity);
        call(patch("/api/orders/" + id + "/complete")).andExpect(status().isOk());
        stamp(id, utc);
    }

    private long placeOrderAt(String utc) throws Exception {
        long id = placeOrder(1);
        stamp(id, utc);
        return id;
    }

    private long placeOrder(int quantity) throws Exception {
        return create("/api/orders", new CreateOrderRequest(
                null, List.of(new OrderItemRequest(productId, quantity)), BigDecimal.ZERO, null));
    }

    // Passed as text so that no driver or computer time zone can shift the value.
    private void stamp(long orderId, String utc) {
        jdbcTemplate.update("UPDATE orders SET created_at = ? WHERE id = ?", utc, orderId);
    }

    private String orderNumber(long id) {
        return jdbcTemplate.queryForObject("SELECT order_number FROM orders WHERE id = ?", String.class, id);
    }

    private void assertOrders(String from, String to, long first, long last) throws Exception {
        call(get("/api/orders").param("dateFrom", from).param("dateTo", to).param("sort", "id,asc"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(2))
                .andExpect(jsonPath("$.content[0].id").value(first))
                .andExpect(jsonPath("$.content[1].id").value(last));
    }

    private ResultActions salesReport(String from, String to, String groupBy) throws Exception {
        return call(get("/api/reports/sales").param("from", from).param("to", to).param("groupBy", groupBy))
                .andExpect(status().isOk());
    }

    private long create(String path, Object body) throws Exception {
        String response = call(post(path).contentType(MediaType.APPLICATION_JSON).content(json(body)))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        return objectMapper.readTree(response).get("id").asLong();
    }

    private ResultActions call(MockHttpServletRequestBuilder request) throws Exception {
        return mockMvc.perform(request.header(HttpHeaders.AUTHORIZATION, "Bearer " + token));
    }

    private String json(Object value) throws Exception {
        return objectMapper.writeValueAsString(value);
    }
}
