package com.inventory;

import com.inventory.entity.Category;
import com.inventory.entity.Product;
import com.inventory.exception.BadRequestException;
import com.inventory.repository.CategoryRepository;
import com.inventory.repository.ProductRepository;
import com.inventory.service.InventoryService;
import java.math.BigDecimal;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.stream.IntStream;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.dao.OptimisticLockingFailureException;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.test.context.support.WithMockUser;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders;

import static com.jayway.jsonpath.JsonPath.read;
import static java.lang.Integer.MAX_VALUE;
import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.containsString;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * BUG-004: the largest values the database can hold are accepted, and one more is refused with 400.
 * The tests are not transactional, so a partly saved request would be visible.
 */
@SpringBootTest
@AutoConfigureMockMvc
@WithMockUser(username = "admin@inventory.local", roles = "ADMIN")
class NumericLimitsIntegrationTest extends AbstractMySqlIntegrationTest {

    private static final String MAX_MONEY = "9999999999.99";

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private JdbcTemplate jdbc;

    @Autowired
    private CategoryRepository categoryRepository;

    @Autowired
    private ProductRepository productRepository;

    @Autowired
    private InventoryService inventoryService;

    private Category category;
    private Long supplierId;

    @BeforeEach
    void createCategory() {
        category = categoryRepository.save(Category.builder().name("Limits " + System.nanoTime()).active(true).build());
        jdbc.update("INSERT INTO suppliers (name, active, created_at, updated_at) VALUES (?, true, NOW(6), NOW(6))",
                category.getName());
        supplierId = jdbc.queryForObject("SELECT id FROM suppliers WHERE name = ?", Long.class, category.getName());
    }

    @AfterEach
    void removeOwnRecords() {
        String own = "(SELECT id FROM products WHERE category_id = " + category.getId() + ")";
        List<Long> orders = jdbc.queryForList("SELECT DISTINCT order_id FROM order_items WHERE product_id IN " + own, Long.class);
        jdbc.update("DELETE FROM order_items WHERE product_id IN " + own);
        orders.forEach(id -> jdbc.update("DELETE FROM orders WHERE id = ?", id));
        jdbc.update("DELETE FROM purchase_order_items WHERE product_id IN " + own);
        jdbc.update("DELETE FROM purchase_orders WHERE supplier_id = ?", supplierId);
        jdbc.update("DELETE FROM notifications WHERE product_id IN " + own);
        jdbc.update("DELETE FROM stock_movements WHERE product_id IN " + own);
        jdbc.update("DELETE FROM products WHERE category_id = ?", category.getId());
        jdbc.update("DELETE FROM suppliers WHERE id = ?", supplierId);
        jdbc.update("DELETE FROM categories WHERE id = ?", category.getId());
    }

    // --- Receiving and adjusting stock ---

    @ParameterizedTest
    @CsvSource({
            "0,          1,          1",
            "0,          2147483647, 2147483647",
            "1,          2147483646, 2147483647",
            "2147483646, 1,          2147483647",
    })
    void receiving_acceptsUpToTheLargestStock(int before, int quantity, int after) throws Exception {
        Long id = product("10.00", before);
        receive(id, quantity).andExpect(status().isOk()).andExpect(jsonPath("$.quantityAfter").value(after));
        assertThat(stock(id)).isEqualTo(after);
    }

    @ParameterizedTest
    @CsvSource({"1, 2147483647", "2147483647, 1", "2147483646, 2", "2147483647, 2147483647"})
    void receiving_refusesMoreThanTheLargestStock(int before, int quantity) throws Exception {
        Long id = product("10.00", before);
        refusedWithoutChange(() -> receive(id, quantity), "quantity", "2147483647");
    }

    @ParameterizedTest
    @ValueSource(strings = {"0", "-1", "-2147483648"})
    void receiving_refusesLessThanOne(String quantity) throws Exception {
        Long id = product("10.00", 5);
        refusedWithoutChange(() -> post("/api/inventory/receive",
                "{\"productId\":%d,\"quantity\":%s}".formatted(id, quantity)), "quantity", "at least 1");
    }

    @ParameterizedTest
    @CsvSource({
            "5,          2147483642,  2147483647",
            "2147483647, -2147483647, 0",
            "5,          -5,          0",
            "0,          2147483647,  2147483647",
    })
    void adjustingByADifference_acceptsBothEndsOfTheRange(int before, int delta, int after) throws Exception {
        Long id = product("10.00", before);
        adjust(id, "delta", delta).andExpect(status().isOk());
        assertThat(stock(id)).isEqualTo(after);
    }

    @ParameterizedTest
    @CsvSource({"5, 2147483647", "5, 2147483643", "2147483647, 1", "2147483647, 2147483647"})
    void adjustingByADifference_refusesMoreThanTheLargestStock(int before, int delta) throws Exception {
        Long id = product("10.00", before);
        refusedWithoutChange(() -> adjust(id, "delta", delta), "delta", "2147483647");
    }

    @ParameterizedTest
    @CsvSource({"5, -6", "0, -1", "5, -2147483648", "2147483647, -2147483648"})
    void adjustingBelowZero_isStillAConflict(int before, int delta) throws Exception {
        Long id = product("10.00", before);
        adjust(id, "delta", delta).andExpect(status().isConflict())
                .andExpect(jsonPath("$.message").value(containsString("negative stock")));
        assertThat(stock(id)).isEqualTo(before);
    }

    @Test
    void adjustingToACount_acceptsTheLargestStockAndRefusesANegativeOne() throws Exception {
        Long id = product("10.00", 5);
        adjust(id, "newQuantity", MAX_VALUE).andExpect(status().isOk());
        assertThat(stock(id)).isEqualTo(MAX_VALUE);
        refusedWithoutChange(() -> adjust(id, "newQuantity", -1), "newQuantity", "0");
    }

    @ParameterizedTest
    @CsvSource({"2147483648", "-2147483649", "99999999999999999999"})
    void wholeNumberOutsideTheRange_isRefusedAndTheRangeIsNamed(String quantity) throws Exception {
        Long id = product("10.00", 5);
        post("/api/inventory/receive", "{\"productId\":%d,\"quantity\":%s}".formatted(id, quantity))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value(containsString("'quantity'")))
                .andExpect(jsonPath("$.message").value(containsString("2147483647")));
        assertThat(stock(id)).isEqualTo(5);
    }

    @Test
    void productNumberOutsideTheRange_isRefused() throws Exception {
        post("/api/inventory/receive", "{\"productId\":9223372036854775808,\"quantity\":1}")
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value(containsString("'productId'")))
                .andExpect(jsonPath("$.message").value(containsString("to 9223372036854775807")));
    }

    @Test
    void receivingAtTheSameTime_neverPassesTheLargestStock() throws Exception {
        Long id = product("10.00", MAX_VALUE - 10);
        int threads = 8;
        AtomicInteger saved = new AtomicInteger();
        AtomicInteger refused = new AtomicInteger();
        CountDownLatch start = new CountDownLatch(1);
        try (var pool = Executors.newFixedThreadPool(threads)) {
            var results = IntStream.range(0, threads).mapToObj(i -> pool.submit(() -> {
                start.await();
                while (true) {
                    try {
                        inventoryService.receiveStock(id, 3, "Limit test", "admin@inventory.local");
                        return saved.incrementAndGet();
                    } catch (OptimisticLockingFailureException ex) {
                        Thread.sleep(5);
                    } catch (BadRequestException ex) {
                        return refused.incrementAndGet();
                    }
                }
            })).toList();
            start.countDown();
            for (var result : results) {
                result.get();
            }
        }
        assertThat(saved).hasValue(3);
        assertThat(refused).hasValue(5);
        assertThat(stock(id)).isEqualTo(MAX_VALUE - 1);
        assertThat(count("stock_movements")).isEqualTo(3);
    }

    // --- Products ---

    @Test
    void newProduct_acceptsTheLargestNumbers() throws Exception {
        createProduct(MAX_MONEY, MAX_MONEY, "2147483647", "2147483647").andExpect(status().isCreated())
                .andExpect(jsonPath("$.unitPrice").value(Double.valueOf(MAX_MONEY)))
                .andExpect(jsonPath("$.quantity").value(MAX_VALUE))
                .andExpect(jsonPath("$.reorderLevel").value(MAX_VALUE));
        createProduct("0.00", "0.00", "0", "0").andExpect(status().isCreated());
    }

    @ParameterizedTest
    @ValueSource(strings = {"10000000000.00", "10000000000", "9999999999.991", "0.001", "1E+10", "1E+2147483647",
            "10E+2147483646", "1E+999999999", "1E-999999999", "1E-2147483647", "-0.01", "-1E+2147483647"})
    void priceTheDatabaseCannotHold_isRefusedEverywhere(String price) throws Exception {
        Long id = product("10.00", 5);
        refusedWithoutChange(() -> createProduct(price, "1", "1", "1"), "unitPrice", "Unit price");
        refusedWithoutChange(() -> createProduct("1", price, "1", "1"), "costPrice", "Cost price");
        refusedWithoutChange(() -> put("/api/products/" + id, """
                {"sku":"LIMIT-PUT","name":"Put","categoryId":%d,"unitPrice":%s}""".formatted(category.getId(), price)),
                "unitPrice", "Unit price");
        refusedWithoutChange(() -> order("\"discount\":" + price + ",", id, 1), "discount", "Discount");
        refusedWithoutChange(() -> purchaseOrder(price, id, "1"), "items[0].unitCost", "Unit cost");
    }

    @ParameterizedTest
    @CsvSource({"2147483648, 1", "1, 2147483648", "-1, 1", "1, -1"})
    void stockNumbersOutsideTheRange_areRefusedForANewProduct(String quantity, String reorderLevel) throws Exception {
        int before = count("products");
        createProduct("1", "1", quantity, reorderLevel).andExpect(status().isBadRequest());
        assertThat(count("products")).isEqualTo(before);
    }

    @Test
    void longNumberInAPriceField_isRefusedQuickly() throws Exception {
        long start = System.nanoTime();
        createProduct("9".repeat(200_000), "1", "1", "1").andExpect(status().isBadRequest());
        assertThat(System.nanoTime() - start).isLessThan(2_000_000_000L);
    }

    // --- Orders ---

    @Test
    void order_acceptsTheLargestTotal() throws Exception {
        // 9,090,909,090.90 and 10 % tax make exactly 9,999,999,999.99.
        order("", product("9090909090.90", 3), 1).andExpect(status().isCreated())
                .andExpect(jsonPath("$.tax").value(909090909.09))
                .andExpect(jsonPath("$.total").value(Double.valueOf(MAX_MONEY)));
    }

    @Test
    void order_refusesATotalOneCentAboveTheLimit() throws Exception {
        Long id = product("9090909090.91", 3);
        refusedWithoutChange(() -> order("", id, 1), "items", MAX_MONEY);
    }

    @ParameterizedTest
    @CsvSource({"4999999999.99, 2, 201", "5000000000.00, 2, 400", "0.01, 2147483647, 201", "4.66, 2147483647, 400",
            "9999999999.99, 2147483647, 400"})
    void order_checksTheTotalOfEachLine(String price, int quantity, int expected) throws Exception {
        Long id = product(price, MAX_VALUE);
        // The discount brings the final total down, so only the line and the subtotal can be too large.
        String discount = expected == 201 && quantity == 2 ? "\"discount\":9000000000.00," : "";
        if (expected == 201) {
            order(discount, id, quantity).andExpect(status().isCreated());
        } else {
            refusedWithoutChange(() -> order("\"discount\":9999999999.99,", id, quantity), "items[0].quantity", MAX_MONEY);
        }
    }

    @Test
    void order_checksTheSumOfTheLinesBeforeTheDiscount() throws Exception {
        Long first = product("5000000000.00", 9);
        Long fits = product("4999999999.99", 9);
        order("\"discount\":9999999999.99,", first, 1, fits, 1).andExpect(status().isCreated())
                .andExpect(jsonPath("$.total").value(0.0));
        Long tooMuch = product("5000000000.00", 9);
        refusedWithoutChange(() -> order("\"discount\":9999999999.99,", first, 1, tooMuch, 1), "items", MAX_MONEY);
    }

    @Test
    void order_namesTheLineAsItWasSent() throws Exception {
        Long low = product("1.00", 9);
        Long high = product("9999999999.99", 9);
        refusedWithoutChange(() -> order("", high, 2, low, 1), "items[0].quantity", MAX_MONEY);
    }

    /** The request is not sorted by product number, but the server works in that order. */
    @ParameterizedTest
    @ValueSource(ints = {0, 1, 2})
    void unsortedRequest_isRefusedAtTheRightPlaceAndChangesNothing(int wrong) throws Exception {
        Long first = product("1.00", 9);
        Long second = product("1.00", 9);
        Long third = product("1.00", 9);
        Long[] sent = {second, third, first};
        String place = "items[" + wrong + "].quantity";

        jdbc.update("UPDATE products SET unit_price = ? WHERE id = ?", new BigDecimal(MAX_MONEY), sent[wrong]);
        refusedWithoutChange(() -> order("", second, 2, third, 2, first, 2), place, MAX_MONEY);

        String ordered = "{\"productId\":%d,\"quantityOrdered\":5,\"unitCost\":1}";
        Integer id = read(post("/api/purchase-orders", "{\"supplierId\":%d,\"items\":[%s,%s,%s]}".formatted(supplierId,
                ordered.formatted(first), ordered.formatted(second), ordered.formatted(third)))
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString(), "$.id");
        patch("/api/purchase-orders/" + id + "/order").andExpect(status().isOk());
        jdbc.update("UPDATE products SET quantity = ? WHERE id = ?", MAX_VALUE, sent[wrong]);
        String received = "{\"productId\":%d,\"quantity\":2}";
        refusedWithoutChange(() -> post("/api/purchase-orders/" + id + "/receive", "{\"items\":[%s,%s,%s]}".formatted(
                received.formatted(second), received.formatted(third), received.formatted(first))), place, "2147483647");
    }

    @Test
    void order_forMoreThanTheStock_isStillAConflict() throws Exception {
        Long id = product(MAX_MONEY, 1);
        int orders = count("orders");
        order("", id, 2).andExpect(status().isConflict());
        assertThat(count("orders")).isEqualTo(orders);
        assertThat(stock(id)).isEqualTo(1);
    }

    @Test
    void refusedOrder_doesNotUseUpItsIdempotencyKey() throws Exception {
        Long id = product("9090909090.91", 3);
        String key = "limit-" + System.nanoTime();
        String body = "{\"items\":[{\"productId\":%d,\"quantity\":1}]}".formatted(id);
        for (int attempt = 0; attempt < 2; attempt++) {
            mockMvc.perform(MockMvcRequestBuilders.post("/api/orders")
                    .header("Idempotency-Key", key).contentType(MediaType.APPLICATION_JSON).content(body))
                    .andExpect(status().isBadRequest());
        }
        jdbc.update("UPDATE products SET unit_price = 1.00 WHERE id = ?", id);
        mockMvc.perform(MockMvcRequestBuilders.post("/api/orders")
                .header("Idempotency-Key", key).contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isCreated());
        assertThat(stock(id)).isEqualTo(2);
    }

    @Test
    void cancellingAnOrder_isAConflictWhileTheStockHasNoRoom() throws Exception {
        Long id = product("1.00", 10);
        Integer orderId = read(order("", id, 10).andReturn().getResponse().getContentAsString(), "$.id");
        receive(id, MAX_VALUE).andExpect(status().isOk());

        patch("/api/orders/" + orderId + "/cancel").andExpect(status().isConflict())
                .andExpect(jsonPath("$.message").value(containsString("2147483647")));
        assertThat(stock(id)).isEqualTo(MAX_VALUE);
        assertThat(jdbc.queryForObject("SELECT status FROM orders WHERE id = ?", String.class, orderId)).isEqualTo("PENDING");

        adjust(id, "delta", -10).andExpect(status().isOk());
        patch("/api/orders/" + orderId + "/cancel").andExpect(status().isOk());
        assertThat(stock(id)).isEqualTo(MAX_VALUE);
    }

    // --- Purchase orders ---

    /** Nothing stores this total, so the database sets no limit for it. It must only be exact. */
    @Test
    void purchaseOrder_calculatesTheLargestTotalExactly() throws Exception {
        String body = purchaseOrder(MAX_MONEY, product("1.00", 0), "2147483647").andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        String exact = new BigDecimal(MAX_MONEY).multiply(BigDecimal.valueOf(MAX_VALUE)).toPlainString();
        assertThat(exact).isEqualTo("21474836469978525163.53");
        assertThat(body).contains("\"totalCost\":" + exact).contains("\"lineTotal\":" + exact);
    }

    @ParameterizedTest
    @ValueSource(strings = {"0", "-1", "2147483648"})
    void purchaseOrder_refusesQuantitiesOutsideTheRange(String quantity) throws Exception {
        Long id = product("1.00", 0);
        purchaseOrder("1.00", id, quantity).andExpect(status().isBadRequest());
        assertThat(count("purchase_order_items")).isZero();
    }

    @Test
    void receivingAPurchaseOrder_changesNothingWhenOneLineDoesNotFit() throws Exception {
        Long fits = product("1.00", 0);
        Long full = product("1.00", MAX_VALUE - 1);
        Integer id = read(post("/api/purchase-orders", """
                {"supplierId":%d,"items":[{"productId":%d,"quantityOrdered":5,"unitCost":1},
                 {"productId":%d,"quantityOrdered":5,"unitCost":1}]}""".formatted(supplierId, fits, full))
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString(), "$.id");
        patch("/api/purchase-orders/" + id + "/order").andExpect(status().isOk());

        String receive = "{\"items\":[{\"productId\":%d,\"quantity\":%d},{\"productId\":%d,\"quantity\":5}]}";
        refusedWithoutChange(() -> post("/api/purchase-orders/" + id + "/receive", receive.formatted(full, 2, fits)),
                "items[0].quantity", "2147483647");
        assertThat(stock(fits)).isZero();
        assertThat(jdbc.queryForObject("SELECT SUM(quantity_received) FROM purchase_order_items WHERE purchase_order_id = ?",
                Integer.class, id)).isZero();

        post("/api/purchase-orders/" + id + "/receive", receive.formatted(full, 1, fits)).andExpect(status().isOk());
        assertThat(stock(full)).isEqualTo(MAX_VALUE);
    }

    @Test
    void reorderSuggestion_staysInsideTheRange() throws Exception {
        Long id = product("1.00", 0);
        jdbc.update("UPDATE products SET reorder_level = ?, supplier_id = ? WHERE id = ?", MAX_VALUE, supplierId, id);
        String body = mockMvc.perform(get("/api/suppliers/" + supplierId + "/reorder-suggestions")).andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        List<Integer> suggested = read(body, "$..[?(@.productId == " + id + ")].suggestedOrderQuantity");
        assertThat(suggested).containsExactly(MAX_VALUE);
    }

    @Test
    void reports_addUpTheLargestValues() throws Exception {
        Long id = product(MAX_MONEY, MAX_VALUE);
        jdbc.update("UPDATE products SET cost_price = ? WHERE id = ?", new BigDecimal(MAX_MONEY), id);
        for (String address : List.of("/api/dashboard/summary", "/api/reports/inventory-valuation?size=100",
                "/api/reports/inventory-valuation/export", "/api/reports/low-stock")) {
            mockMvc.perform(get(address)).andExpect(status().isOk());
        }
    }

    // --- Dates. Asia/Kolkata is 5:30 ahead of UTC, and in the year 0000 Java counts with its old solar time, 5:53:28. ---

    @ParameterizedTest
    @ValueSource(strings = {
            "9999-12-31T23:59:59.999999",
            "9999-12-31T23:59:59Z",
            "9999-12-31T18:59:59-05:00",
            "0000-01-01T05:53:28",
            "0000-01-01T00:00:00Z",
    })
    void dateFilterAtTheEdgeOfTheCalendar_isAccepted(String moment) throws Exception {
        for (String[] filter : dateFilters()) {
            mockMvc.perform(get(filter[0]).param(filter[1], moment)).andExpect(status().isOk());
        }
    }

    @ParameterizedTest
    @ValueSource(strings = {
            "9999-12-31T23:59:59-05:00",
            "9999-12-31T19:00:00-05:00",
            "9999-12-31T06:00:00-18:00",
            "0000-01-01T05:53:27",
            "0000-01-01T00:00:00+00:01",
            "+10000-01-01T00:00:00+18:00",
    })
    void dateFilterThatLeavesTheCalendarInUtc_isRefused(String moment) throws Exception {
        for (String[] filter : dateFilters()) {
            mockMvc.perform(get(filter[0]).param(filter[1], moment)).andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.message").value(containsString("year")));
        }
    }

    @Test
    void reportDates_followTheSameLimits() throws Exception {
        mockMvc.perform(get("/api/reports/sales?from=9999-12-31&to=9999-12-31")).andExpect(status().isOk());
        mockMvc.perform(get("/api/reports/sales?from=0000-01-02&to=0000-01-02")).andExpect(status().isOk());
        mockMvc.perform(get("/api/reports/sales?from=0000-01-01&to=0000-01-02")).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value(containsString("year")));
        mockMvc.perform(get("/api/reports/sales?to=0000-01-10")).andExpect(status().isBadRequest());
    }

    private String[][] dateFilters() {
        Long id = product("1.00", 0);
        return new String[][] {{"/api/orders", "dateFrom"}, {"/api/orders", "dateTo"},
                {"/api/purchase-orders", "dateFrom"}, {"/api/purchase-orders", "dateTo"},
                {"/api/inventory/" + id + "/movements", "from"}, {"/api/inventory/" + id + "/movements", "to"}};
    }

    // --- Helpers ---

    private interface Call {
        ResultActions send() throws Exception;
    }

    /** The answer names the field and the limit, and no table has changed. */
    private void refusedWithoutChange(Call call, String field, String text) throws Exception {
        List<Map<String, Object>> before = snapshot();
        call.send().andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value("Validation failed"))
                .andExpect(jsonPath("$.fieldErrors['" + field + "']").value(containsString(text)));
        assertThat(snapshot()).isEqualTo(before);
    }

    private List<Map<String, Object>> snapshot() {
        return jdbc.queryForList("""
                SELECT (SELECT COUNT(*) FROM orders) o, (SELECT COUNT(*) FROM order_items) oi,
                       (SELECT COUNT(*) FROM purchase_orders) po, (SELECT SUM(quantity_received) FROM purchase_order_items) por,
                       (SELECT COUNT(*) FROM stock_movements) m, (SELECT COUNT(*) FROM products) p,
                       (SELECT SUM(quantity) FROM products) q, (SELECT SUM(version) FROM products) v""");
    }

    private Long product(String price, int quantity) {
        String unique = "LIMIT-" + System.nanoTime();
        return productRepository.save(Product.builder().sku(unique).name(unique).category(category)
                .unitPrice(new BigDecimal(price)).quantity(quantity).reorderLevel(0).active(true).build()).getId();
    }

    private Integer stock(Long id) {
        return jdbc.queryForObject("SELECT quantity FROM products WHERE id = ?", Integer.class, id);
    }

    private int count(String table) {
        return jdbc.queryForObject(table.equals("products") || table.equals("orders")
                ? "SELECT COUNT(*) FROM " + table
                : "SELECT COUNT(*) FROM " + table + " WHERE product_id IN (SELECT id FROM products WHERE category_id = "
                        + category.getId() + ")", Integer.class);
    }

    private ResultActions receive(Long id, int quantity) throws Exception {
        return post("/api/inventory/receive", "{\"productId\":%d,\"quantity\":%d}".formatted(id, quantity));
    }

    private ResultActions adjust(Long id, String field, int value) throws Exception {
        return post("/api/inventory/adjust",
                "{\"productId\":%d,\"%s\":%d,\"reason\":\"Limit test\"}".formatted(id, field, value));
    }

    private ResultActions createProduct(String price, String cost, String quantity, String reorderLevel) throws Exception {
        String unique = "LIMIT-" + System.nanoTime();
        return post("/api/products", """
                {"sku":"%s","name":"%s","categoryId":%d,"unitPrice":%s,"costPrice":%s,"quantity":%s,"reorderLevel":%s}"""
                .formatted(unique, unique, category.getId(), price, cost, quantity, reorderLevel));
    }

    private ResultActions order(String discount, Object... productsAndQuantities) throws Exception {
        StringBuilder items = new StringBuilder();
        for (int i = 0; i < productsAndQuantities.length; i += 2) {
            items.append(i == 0 ? "" : ",").append("{\"productId\":").append(productsAndQuantities[i])
                    .append(",\"quantity\":").append(productsAndQuantities[i + 1]).append('}');
        }
        return post("/api/orders", "{" + discount + "\"items\":[" + items + "]}");
    }

    private ResultActions purchaseOrder(String unitCost, Long productId, String quantity) throws Exception {
        return post("/api/purchase-orders", """
                {"supplierId":%d,"items":[{"productId":%d,"quantityOrdered":%s,"unitCost":%s}]}"""
                .formatted(supplierId, productId, quantity, unitCost));
    }

    private ResultActions post(String address, String body) throws Exception {
        return mockMvc.perform(MockMvcRequestBuilders.post(address)
                .contentType(MediaType.APPLICATION_JSON).content(body));
    }

    private ResultActions patch(String address) throws Exception {
        return mockMvc.perform(MockMvcRequestBuilders.patch(address));
    }

    private ResultActions put(String address, String body) throws Exception {
        return mockMvc.perform(MockMvcRequestBuilders.put(address)
                .contentType(MediaType.APPLICATION_JSON).content(body));
    }
}
