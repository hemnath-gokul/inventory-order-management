package com.inventory;

import com.inventory.dto.CreateOrderRequest;
import com.inventory.dto.CreateOrderResult;
import com.inventory.dto.OrderItemRequest;
import com.inventory.dto.UpdateProductRequest;
import com.inventory.entity.Category;
import com.inventory.entity.Product;
import com.inventory.exception.ConflictException;
import com.inventory.exception.InsufficientStockException;
import com.inventory.repository.CategoryRepository;
import com.inventory.repository.ProductRepository;
import com.inventory.service.IdempotentOrderService;
import com.inventory.service.ProductService;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.orm.ObjectOptimisticLockingFailureException;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.atomic.AtomicInteger;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Sprint 1 concurrency tests (BACKLOG.md S1-1, S1-2). These run against a real MySQL container
 * without a wrapping test transaction, so every thread commits like a real HTTP request would.
 */
@SpringBootTest
class IdempotencyAndOptimisticLockConcurrencyTest extends AbstractMySqlIntegrationTest {

    private static final String ADMIN = "admin@inventory.local";

    @Autowired
    private IdempotentOrderService idempotentOrderService;

    @Autowired
    private ProductService productService;

    @Autowired
    private CategoryRepository categoryRepository;

    @Autowired
    private ProductRepository productRepository;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    private final List<Long> productIds = new ArrayList<>();
    private final List<Long> categoryIds = new ArrayList<>();

    @AfterEach
    void cleanup() {
        for (Long productId : productIds) {
            List<Long> orderIds = jdbcTemplate.queryForList(
                    "SELECT DISTINCT order_id FROM order_items WHERE product_id = ?", Long.class, productId);
            for (Long orderId : orderIds) {
                jdbcTemplate.update("DELETE FROM order_items WHERE order_id = ?", orderId);
                jdbcTemplate.update("DELETE FROM orders WHERE id = ?", orderId);
            }
            jdbcTemplate.update("DELETE FROM stock_movements WHERE product_id = ?", productId);
            jdbcTemplate.update("DELETE FROM notifications WHERE product_id = ?", productId);
            jdbcTemplate.update("DELETE FROM products WHERE id = ?", productId);
        }
        for (Long categoryId : categoryIds) {
            jdbcTemplate.update("DELETE FROM categories WHERE id = ?", categoryId);
        }
        productIds.clear();
        categoryIds.clear();
    }

    @Test
    void tenRetriesWithSameIdempotencyKey_createOneOrderAndRemoveStockOnce() throws Exception {
        Product product = newProduct(50);
        String key = "retry-" + UUID.randomUUID();
        CreateOrderRequest request = new CreateOrderRequest(
                null, List.of(new OrderItemRequest(product.getId(), 2)), BigDecimal.ZERO, "Double-click test");

        Set<Long> orderIds = ConcurrentHashMap.newKeySet();
        AtomicInteger created = new AtomicInteger();
        AtomicInteger replayed = new AtomicInteger();

        runConcurrently(10, i -> {
            CreateOrderResult result = idempotentOrderService.createOrder(request, ADMIN, key);
            orderIds.add(result.order().id());
            (result.replayed() ? replayed : created).incrementAndGet();
        });

        assertThat(orderIds).hasSize(1);
        assertThat(created.get()).isEqualTo(1);
        assertThat(replayed.get()).isEqualTo(9);
        assertThat(productRepository.findById(product.getId()).orElseThrow().getQuantity()).isEqualTo(48);
        assertThat(jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM stock_movements WHERE product_id = ?", Integer.class, product.getId()))
                .isEqualTo(1);
        assertThat(jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM orders WHERE idempotency_key = ?", Integer.class, key))
                .isEqualTo(1);
    }

    @Test
    void twentyBuyersForFiveUnits_neverOversell() throws Exception {
        Product product = newProduct(5);
        AtomicInteger wins = new AtomicInteger();
        AtomicInteger soldOut = new AtomicInteger();

        runConcurrently(20, i -> {
            try {
                idempotentOrderService.createOrder(
                        new CreateOrderRequest(null, List.of(new OrderItemRequest(product.getId(), 1)), null, null),
                        ADMIN,
                        "buyer-" + i + "-" + UUID.randomUUID());
                wins.incrementAndGet();
            } catch (InsufficientStockException ex) {
                soldOut.incrementAndGet();
            }
        });

        assertThat(wins.get()).isEqualTo(5);
        assertThat(soldOut.get()).isEqualTo(15);
        assertThat(productRepository.findById(product.getId()).orElseThrow().getQuantity()).isZero();
    }

    @Test
    void eightEditorsWithSameVersion_onlyOneSaveWinsAndOthersGetConflict() throws Exception {
        Product product = newProduct(10);
        long readVersion = productRepository.findById(product.getId()).orElseThrow().getVersion();
        AtomicInteger saved = new AtomicInteger();
        AtomicInteger conflicts = new AtomicInteger();

        runConcurrently(8, i -> {
            try {
                productService.update(product.getId(), new UpdateProductRequest(
                        product.getSku(), "Edited by editor " + i, null, product.getCategory().getId(), null,
                        new BigDecimal(100 + i), null, 5, readVersion));
                saved.incrementAndGet();
            } catch (ConflictException | ObjectOptimisticLockingFailureException ex) {
                // ConflictException: this editor read the row after the winner committed.
                // ObjectOptimisticLockingFailureException: both passed the check; @Version caught it at flush.
                conflicts.incrementAndGet();
            }
        });

        assertThat(saved.get()).isEqualTo(1);
        assertThat(conflicts.get()).isEqualTo(7);
        assertThat(productRepository.findById(product.getId()).orElseThrow().getVersion())
                .isEqualTo(readVersion + 1);
    }

    private Product newProduct(int quantity) {
        Category category = categoryRepository.save(Category.builder()
                .name("Sprint1-Cat-" + System.nanoTime())
                .active(true)
                .build());
        categoryIds.add(category.getId());
        Product product = productRepository.save(Product.builder()
                .sku("S1-" + System.nanoTime())
                .name("Sprint 1 item " + System.nanoTime())
                .category(category)
                .unitPrice(new BigDecimal("100.00"))
                .quantity(quantity)
                .reorderLevel(0)
                .lowStockAlerted(false)
                .active(true)
                .build());
        productIds.add(product.getId());
        return product;
    }

    @FunctionalInterface
    private interface IndexedTask {
        void run(int index) throws Exception;
    }

    private void runConcurrently(int threads, IndexedTask task) throws Exception {
        ExecutorService executor = Executors.newFixedThreadPool(threads);
        CountDownLatch ready = new CountDownLatch(threads);
        CountDownLatch start = new CountDownLatch(1);
        List<Future<?>> futures = new ArrayList<>();
        try {
            for (int i = 0; i < threads; i++) {
                int index = i;
                futures.add(executor.submit(() -> {
                    ready.countDown();
                    start.await();
                    task.run(index);
                    return null;
                }));
            }
            ready.await();
            start.countDown();
            for (Future<?> future : futures) {
                future.get();
            }
        } finally {
            executor.shutdownNow();
        }
    }
}
