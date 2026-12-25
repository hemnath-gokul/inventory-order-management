package com.inventory;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.inventory.dto.CategoryRequest;
import com.inventory.dto.CreateOrderRequest;
import com.inventory.dto.CreateProductRequest;
import com.inventory.dto.CreateUserRequest;
import com.inventory.dto.LoginRequest;
import com.inventory.dto.OrderItemRequest;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Random;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

/**
 * Gross profit = sales after discount and without tax, minus the cost at the time of the sale.
 * The expected amounts are written down or added up here, never taken from the application.
 */
@SpringBootTest
@AutoConfigureMockMvc
@Import(AdjustableBusinessClockConfig.class)
@Transactional
class GrossProfitIntegrationTest extends AbstractMySqlIntegrationTest {

    private static final LocalDate TODAY = LocalDate.of(2026, 12, 23);

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    private String admin;
    private long food;
    private long home;
    private long rice;
    private long soap;
    private int orderCounter;

    private record Line(long productId, int quantity, String price, String cost) {
        BigDecimal total() {
            return new BigDecimal(price).multiply(BigDecimal.valueOf(quantity));
        }

        BigDecimal totalCost() {
            return new BigDecimal(cost).multiply(BigDecimal.valueOf(quantity));
        }
    }

    @BeforeEach
    void setUp() throws Exception {
        TestDataHelper.clearDomainTables(jdbcTemplate);
        AdjustableBusinessClockConfig.setNow("2026-12-23T06:30:00Z");
        admin = login("admin@inventory.local", "Admin1234");
        food = create("/api/categories", new CategoryRequest("GP Food", null));
        home = create("/api/categories", new CategoryRequest("GP Home", null));
        rice = product("GP-RICE", food, "100.00", "60.00");
        soap = product("GP-SOAP", home, "100.00", "95.00");
    }

    /** The first row is the example the rule was approved with. */
    @ParameterizedTest(name = "price {0}, discount {1}, tax {2}, cost {3}: profit {4}")
    @CsvSource({
            "1000.00, 100.00, 162.00, 600.00, 300.00",
            "200.00, 0.00, 20.00, 120.00, 80.00",
            "200.00, 20.00, 0.00, 120.00, 60.00",
            "200.00, 0.00, 0.00, 120.00, 80.00",
            "100.00, 10.00, 9.00, 95.00, -5.00",
            "200.00, 200.00, 0.00, 120.00, -120.00",
            "0.00, 0.00, 0.00, 60.00, -60.00",
            "9999999999.99, 0.00, 0.00, 0.01, 9999999999.98",
    })
    void oneOrderHasTheSameProfitEverywhere(
            String price, String discount, String tax, String cost, String expected) throws Exception {
        sale("COMPLETED", TODAY + " 05:00:00", discount, tax, new Line(rice, 1, price, cost));

        assertAmount(read("/api/dashboard/summary").get("todayProfit"), expected);
        assertAmount(read("/api/dashboard/summary").get("monthProfit"), expected);
        for (String group : List.of("DAY", "WEEK", "MONTH")) {
            assertAmount(read(report("sales") + "&groupBy=" + group).at("/0/profit"), expected);
        }
        assertAmount(read(report("top-products")).at("/0/profit"), expected);
        assertAmount(read(report("sales-by-category")).at("/0/profit"), expected);
        assertThat(csv().get(1).split(",")[5]).isEqualTo(expected);
    }

    @Test
    void aSaleMadeInTheShopFollowsTheRule() throws Exception {
        // 2 rice and 1 soap: 300.00, less 30.00, tax 10% of 270.00 = 27.00, cost 2 * 60 + 95 = 215.00.
        long order = create("/api/orders", new CreateOrderRequest(null,
                List.of(new OrderItemRequest(rice, 2), new OrderItemRequest(soap, 1)), new BigDecimal("30.00"), null));
        assertThat(call(patch("/api/orders/" + order + "/complete"), admin).getStatus()).isEqualTo(200);
        jdbcTemplate.update("UPDATE orders SET created_at = ? WHERE id = ?", TODAY + " 05:00:00", order);
        // Neither a later cost nor a later tax rate may change what was sold.
        jdbcTemplate.update("UPDATE products SET cost_price = 999.00");

        JsonNode dashboard = read("/api/dashboard/summary");
        assertAmount(dashboard.get("todaySales"), "297.00");
        assertAmount(dashboard.get("todayCost"), "215.00");
        assertAmount(dashboard.get("todayProfit"), "55.00");

        JsonNode row = read(report("sales")).get(0);
        assertAmount(row.get("revenue"), "297.00");
        assertAmount(row.get("averageOrderValue"), "297.00");
        assertAmount(row.get("netSales"), "270.00");
        assertAmount(row.get("tax"), "27.00");
        assertAmount(row.get("cost"), "215.00");
        assertAmount(row.get("profit"), "55.00");

        // The discount is shared by the value of the lines: 20.00 for the rice, 10.00 for the soap.
        JsonNode products = read(report("top-products"));
        assertAmount(products.at("/0/revenue"), "200.00");
        assertAmount(products.at("/0/netSales"), "180.00");
        assertAmount(products.at("/0/profit"), "60.00");
        assertAmount(products.at("/1/revenue"), "100.00");
        assertAmount(products.at("/1/netSales"), "90.00");
        assertAmount(products.at("/1/profit"), "-5.00");

        JsonNode categories = read(report("sales-by-category"));
        assertAmount(categories.at("/0/netSales"), "180.00");
        assertAmount(categories.at("/0/profit"), "60.00");
        assertAmount(categories.at("/1/netSales"), "90.00");
        assertAmount(categories.at("/1/profit"), "-5.00");
    }

    @Test
    void theCsvKeepsItsColumnsAndAddsNetSalesAndTaxAtTheEnd() throws Exception {
        sale("COMPLETED", TODAY + " 05:00:00", "10.00", "9.00", new Line(soap, 1, "100.00", "95.00"));

        assertThat(csv()).containsExactly(
                "Period,Order Count,Revenue,Average Order Value,Cost,Profit,Net Sales,Tax",
                "2026-12-23,1,99.00,99.00,95.00,-5.00,90.00,9.00");
    }

    @Test
    void onlyCompletedOrdersOfThePeriodCount() throws Exception {
        sale("COMPLETED", TODAY + " 05:00:00", "0.00", "20.00", new Line(rice, 2, "100.00", "60.00"));
        sale("PENDING", TODAY + " 05:00:00", "0.00", "10.00", new Line(rice, 1, "100.00", "60.00"));
        sale("CANCELLED", TODAY + " 05:00:00", "0.00", "10.00", new Line(rice, 1, "100.00", "60.00"));
        // 23 December starts in India at 18:30 UTC on the 22nd.
        sale("COMPLETED", "2026-12-22 18:29:59", "5.00", "9.50", new Line(rice, 1, "100.00", "60.00"));
        sale("COMPLETED", "2026-12-22 18:30:00", "7.00", "9.30", new Line(rice, 1, "100.00", "60.00"));
        sale("COMPLETED", "2026-11-30 18:29:59", "0.00", "10.00", new Line(rice, 1, "100.00", "60.00"));

        JsonNode dashboard = read("/api/dashboard/summary");
        assertAmount(dashboard.get("todayProfit"), "113.00");
        assertAmount(dashboard.get("monthProfit"), "148.00");

        JsonNode days = read(report("sales"));
        assertThat(days.size()).isEqualTo(3);
        assertAmount(days.at("/0/profit"), "40.00");
        assertAmount(days.at("/1/profit"), "35.00");
        assertAmount(days.at("/2/profit"), "113.00");

        JsonNode oneDay = read("/api/reports/sales?from=2026-12-22&to=2026-12-22");
        assertThat(oneDay.size()).isEqualTo(1);
        assertAmount(oneDay.at("/0/profit"), "35.00");
    }

    @Test
    void withoutSalesEveryFigureIsZero() throws Exception {
        assertAmount(read("/api/dashboard/summary").get("todayProfit"), "0.00");
        assertThat(read(report("sales")).size()).isZero();
        assertThat(read(report("top-products")).size()).isZero();
        assertThat(csv()).hasSize(1);
    }

    /** Many mixed orders. The discounts do not divide evenly, so this also checks the rounding. */
    @Test
    void allReportsAgreeForManyOrders() throws Exception {
        long oil = product("GP-OIL", food, "33.33", "21.17");
        List<Long> products = List.of(rice, soap, oil);
        Random random = new Random(20261223);
        BigDecimal net = BigDecimal.ZERO;
        BigDecimal tax = BigDecimal.ZERO;
        BigDecimal cost = BigDecimal.ZERO;
        for (int i = 0; i < 200; i++) {
            List<Line> lines = new ArrayList<>();
            for (long product : products.subList(random.nextInt(2), 2 + random.nextInt(2))) {
                lines.add(new Line(product, 1 + random.nextInt(7),
                        paise(1 + random.nextInt(20_000)), paise(random.nextInt(20_000))));
            }
            BigDecimal subtotal = lines.stream().map(Line::total).reduce(BigDecimal.ZERO, BigDecimal::add);
            BigDecimal discount = i % 3 == 0 ? new BigDecimal("0.00")
                    : new BigDecimal(paise(random.nextInt(subtotal.movePointRight(2).intValueExact() + 1)));
            BigDecimal orderTax = subtotal.subtract(discount)
                    .multiply(new BigDecimal(i % 2 == 0 ? "0.10" : "0.18")).setScale(2, RoundingMode.HALF_UP);
            sale("COMPLETED", TODAY.minusDays(random.nextInt(25)) + " 05:00:00",
                    discount.toPlainString(), orderTax.toPlainString(), lines.toArray(Line[]::new));
            net = net.add(subtotal).subtract(discount);
            tax = tax.add(orderTax);
            cost = cost.add(lines.stream().map(Line::totalCost).reduce(BigDecimal.ZERO, BigDecimal::add));
        }
        BigDecimal profit = net.subtract(cost);

        for (String group : List.of("DAY", "WEEK", "MONTH")) {
            JsonNode rows = read(report("sales") + "&groupBy=" + group);
            assertThat(sum(rows, "netSales")).isEqualByComparingTo(net);
            assertThat(sum(rows, "tax")).isEqualByComparingTo(tax);
            assertThat(sum(rows, "revenue")).isEqualByComparingTo(net.add(tax));
            assertThat(sum(rows, "cost")).isEqualByComparingTo(cost);
            assertThat(sum(rows, "profit")).isEqualByComparingTo(profit);
        }
        BigDecimal fromCsv = csv().stream().skip(1).map(line -> new BigDecimal(line.split(",")[5]))
                .reduce(BigDecimal.ZERO, BigDecimal::add);
        assertThat(fromCsv).isEqualByComparingTo(profit);

        // Each product and category is rounded once, so the lists may differ by half a paisa for each row.
        for (String list : List.of("top-products", "sales-by-category")) {
            JsonNode rows = read(report(list));
            BigDecimal allowed = new BigDecimal("0.005").multiply(BigDecimal.valueOf(rows.size()));
            assertThat(sum(rows, "netSales").subtract(net).abs()).isLessThanOrEqualTo(allowed);
            assertThat(sum(rows, "profit").subtract(profit).abs()).isLessThanOrEqualTo(allowed);
            for (JsonNode row : rows) {
                assertThat(row.get("netSales").decimalValue().subtract(row.get("cost").decimalValue()))
                        .isEqualByComparingTo(row.get("profit").decimalValue());
            }
        }
    }

    @Test
    void employeesStillGetNoProfit() throws Exception {
        sale("COMPLETED", TODAY + " 05:00:00", "0.00", "20.00", new Line(rice, 2, "100.00", "60.00"));
        create("/api/users", new CreateUserRequest("GP Staff", "gp.staff@inventory.local", "Employee1", "EMPLOYEE"));
        String employee = login("gp.staff@inventory.local", "Employee1");

        JsonNode dashboard = objectMapper.readTree(call(get("/api/dashboard/summary"), employee).getContentAsString());
        assertAmount(dashboard.get("todaySales"), "220.00");
        for (String hidden : List.of("todayCost", "todayProfit", "monthCost", "monthProfit")) {
            assertThat(dashboard.path(hidden).isNumber()).as(hidden).isFalse();
        }
        for (String name : List.of("sales", "sales/export", "top-products", "sales-by-category")) {
            assertThat(call(get("/api/reports/" + name), employee).getStatus()).as(name).isEqualTo(403);
        }
        assertThat(mockMvc.perform(get("/api/reports/sales")).andReturn().getResponse().getStatus()).isEqualTo(401);
    }

    private static String paise(int amount) {
        return BigDecimal.valueOf(amount, 2).toPlainString();
    }

    private static BigDecimal sum(JsonNode rows, String field) {
        BigDecimal sum = BigDecimal.ZERO;
        for (JsonNode row : rows) {
            sum = sum.add(row.get(field).decimalValue());
        }
        return sum;
    }

    private static void assertAmount(JsonNode amount, String expected) {
        assertThat(amount).as("amount").isNotNull();
        assertThat(amount.decimalValue()).isEqualByComparingTo(expected);
    }

    /** Stores a sale as it is, so that an example can have any tax rate, date and state. */
    private void sale(String status, String createdAt, String discount, String tax, Line... lines) {
        BigDecimal subtotal = List.of(lines).stream().map(Line::total).reduce(BigDecimal.ZERO, BigDecimal::add);
        BigDecimal total = subtotal.subtract(new BigDecimal(discount)).add(new BigDecimal(tax));
        String number = "GP-" + ++orderCounter;
        jdbcTemplate.update("""
                INSERT INTO orders (order_number, status, subtotal, discount, tax, total, created_by, created_at)
                SELECT ?, ?, ?, ?, ?, ?, MIN(id), ? FROM users
                """, number, status, subtotal, discount, tax, total, createdAt);
        Long orderId = jdbcTemplate.queryForObject("SELECT id FROM orders WHERE order_number = ?", Long.class, number);
        for (Line line : lines) {
            jdbcTemplate.update("""
                    INSERT INTO order_items (order_id, product_id, product_name_snapshot, sku_snapshot,
                                             unit_price, quantity, line_total, cost_price_snapshot)
                    VALUES (?, ?, 'x', 'x', ?, ?, ?, ?)
                    """, orderId, line.productId(), line.price(), line.quantity(), line.total(), line.cost());
        }
    }

    private static String report(String name) {
        return "/api/reports/" + name + "?from=" + TODAY.minusDays(30) + "&to=" + TODAY;
    }

    private List<String> csv() throws Exception {
        return call(get(report("sales").replace("sales?", "sales/export?")), admin).getContentAsString().lines().toList();
    }

    private long product(String sku, long categoryId, String price, String cost) throws Exception {
        return create("/api/products", new CreateProductRequest(
                sku, sku, null, categoryId, null, new BigDecimal(price), new BigDecimal(cost), 50, 5));
    }

    private JsonNode read(String address) throws Exception {
        MockHttpServletResponse response = call(get(address), admin);
        assertThat(response.getStatus()).as(address).isEqualTo(200);
        return objectMapper.readTree(response.getContentAsString());
    }

    private long create(String address, Object body) throws Exception {
        MockHttpServletResponse response = call(post(address).contentType(MediaType.APPLICATION_JSON)
                .content(objectMapper.writeValueAsString(body)), admin);
        assertThat(response.getStatus()).as(response.getContentAsString()).isEqualTo(201);
        return objectMapper.readTree(response.getContentAsString()).get("id").asLong();
    }

    private MockHttpServletResponse call(MockHttpServletRequestBuilder request, String token) throws Exception {
        return mockMvc.perform(request.header(HttpHeaders.AUTHORIZATION, "Bearer " + token)).andReturn().getResponse();
    }

    private String login(String email, String password) throws Exception {
        String body = mockMvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new LoginRequest(email, password))))
                .andReturn().getResponse().getContentAsString();
        return objectMapper.readTree(body).get("accessToken").asText();
    }
}
