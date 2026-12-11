package com.inventory;

import org.springframework.jdbc.core.JdbcTemplate;

final class TestDataHelper {

    private TestDataHelper() {
    }

    // Must be called inside a @Transactional test method/@BeforeEach so deletes roll back after the test.
    static void clearDomainTables(JdbcTemplate jdbcTemplate) {
        jdbcTemplate.execute("DELETE FROM purchase_order_items");
        jdbcTemplate.execute("DELETE FROM purchase_orders");
        jdbcTemplate.execute("DELETE FROM order_items");
        jdbcTemplate.execute("DELETE FROM orders");
        jdbcTemplate.execute("DELETE FROM customers");
        jdbcTemplate.execute("DELETE FROM stock_movements");
        jdbcTemplate.execute("DELETE FROM notifications");
        jdbcTemplate.execute("DELETE FROM products");
        jdbcTemplate.execute("DELETE FROM suppliers");
        jdbcTemplate.execute("DELETE FROM categories");
    }
}
