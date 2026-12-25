package com.inventory;

import com.inventory.service.InventoryService;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.dao.OptimisticLockingFailureException;
import org.springframework.jdbc.core.JdbcTemplate;

import java.util.Collections;
import java.util.List;
import java.util.concurrent.Callable;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.catchThrowable;

/**
 * DEPS-003: the product must be written before its low-stock notice. Then a request that comes too late
 * stops with the normal conflict (409). Otherwise several requests try to create the same notice, and
 * the database refuses all but one with a "duplicate entry" or a deadlock.
 *
 * <p>Uses real transactions, one for each request. Repeated, because one attempt can miss the moment.
 */
@SpringBootTest
class LowStockNoticeConcurrencyTest extends AbstractMySqlIntegrationTest {

    private static final int ROUNDS = 20;
    private static final int REQUESTS = 20;
    private static final int STOCK = 30;
    private static final int REORDER_LEVEL = 29;

    @Autowired
    private InventoryService inventoryService;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @BeforeEach
    @AfterEach
    void clearTables() {
        TestDataHelper.clearDomainTables(jdbcTemplate);
    }

    @Test
    void simultaneousAdjustments_createOneNoticeAndRefuseOnlyWithAConflict() throws Exception {
        jdbcTemplate.update("INSERT INTO categories (name, active) VALUES ('Notices', TRUE)");
        try (ExecutorService pool = Executors.newFixedThreadPool(REQUESTS)) {
            for (int round = 0; round < ROUNDS; round++) {
                adjustOneProductAtOnce(pool, "NOTICE-" + round);
            }
        }
    }

    private void adjustOneProductAtOnce(ExecutorService pool, String sku) throws Exception {
        jdbcTemplate.update("INSERT INTO products (sku, name, category_id, unit_price, quantity, reorder_level) "
                + "SELECT ?, ?, id, 5.00, ?, ? FROM categories", sku, sku, STOCK, REORDER_LEVEL);
        long productId = number("SELECT id FROM products WHERE sku = ?", sku);

        CyclicBarrier together = new CyclicBarrier(REQUESTS);
        Callable<Throwable> request = () -> {
            together.await();
            return catchThrowable(() ->
                    inventoryService.adjustStock(productId, null, -1, "Count", "admin@inventory.local"));
        };
        int saved = 0;
        for (Future<Throwable> result : pool.invokeAll(Collections.nCopies(REQUESTS, request))) {
            if (result.get() == null) {
                saved++;
            } else {
                assertThat(result.get()).as(sku).isInstanceOf(OptimisticLockingFailureException.class);
            }
        }

        assertThat(saved).as(sku).isPositive();
        assertThat(number("SELECT COUNT(*) FROM notifications WHERE product_id = ?", productId)).as(sku).isEqualTo(1);
        assertThat(number("SELECT quantity FROM products WHERE id = ?", productId)).as(sku).isEqualTo(STOCK - saved);
        // Every saved request left one movement, each starting where another one ended, so no update was lost.
        List<Integer> stockBefore = jdbcTemplate.queryForList("SELECT quantity_before FROM stock_movements "
                + "WHERE product_id = ? AND quantity_after = quantity_before - 1 ORDER BY quantity_before DESC",
                Integer.class, productId);
        assertThat(stockBefore).as(sku).hasSize(saved).doesNotHaveDuplicates().first().isEqualTo(STOCK);
        assertThat(stockBefore.get(saved - 1)).as(sku).isEqualTo(STOCK - saved + 1);
    }

    private long number(String sql, Object argument) {
        return jdbcTemplate.queryForObject(sql, Long.class, argument);
    }
}
