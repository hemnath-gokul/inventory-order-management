package com.inventory;

import com.inventory.entity.Category;
import com.inventory.entity.MovementType;
import com.inventory.entity.NotificationType;
import com.inventory.entity.Product;
import com.inventory.exception.InsufficientStockException;
import com.inventory.repository.CategoryRepository;
import com.inventory.repository.NotificationRepository;
import com.inventory.repository.ProductRepository;
import com.inventory.repository.StockMovementRepository;
import com.inventory.service.InventoryService;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.dao.OptimisticLockingFailureException;
import org.springframework.data.domain.PageRequest;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.atomic.AtomicInteger;

import static org.assertj.core.api.Assertions.assertThat;

@SpringBootTest
class InventoryConcurrencyTest extends AbstractMySqlIntegrationTest {

    @Autowired
    private InventoryService inventoryService;

    @Autowired
    private CategoryRepository categoryRepository;

    @Autowired
    private ProductRepository productRepository;

    @Autowired
    private StockMovementRepository stockMovementRepository;

    @Autowired
    private NotificationRepository notificationRepository;

    private final List<Long> createdProductIds = new ArrayList<>();
    private final List<Long> createdCategoryIds = new ArrayList<>();

    @AfterEach
    void cleanup() {
        for (Long productId : createdProductIds) {
            stockMovementRepository.findMovements(productId, null, null, null, PageRequest.of(0, 200))
                    .forEach(stockMovementRepository::delete);
            notificationRepository.findNotifications(false, PageRequest.of(0, 200))
                    .stream()
                    .filter(n -> n.getProduct().getId().equals(productId))
                    .forEach(notificationRepository::delete);
            productRepository.deleteById(productId);
        }
        createdProductIds.clear();

        for (Long categoryId : createdCategoryIds) {
            categoryRepository.deleteById(categoryId);
        }
        createdCategoryIds.clear();
    }

    @Test
    void twentyThreadsRemovingStock_preservesExactFinalQuantityAndPreventsDuplicateAlerts() throws Exception {
        Category category = categoryRepository.save(Category.builder()
                .name("Concurrency-Cat-" + System.nanoTime())
                .active(true)
                .build());
        createdCategoryIds.add(category.getId());

        Product product = productRepository.save(Product.builder()
                .sku("CONC-" + System.nanoTime())
                .name("Concurrent Widget")
                .category(category)
                .unitPrice(new BigDecimal("25.00"))
                .quantity(50)
                .reorderLevel(10)
                .lowStockAlerted(false)
                .active(true)
                .build());
        createdProductIds.add(product.getId());

        int threadCount = 20;
        int qtyPerThread = 2;
        AtomicInteger successCount = new AtomicInteger();

        runConcurrently(threadCount, i -> {
            removeWithOptimisticLockRetry(product.getId(), qtyPerThread, "Order #" + i, (long) i);
            successCount.incrementAndGet();
        });

        assertThat(successCount.get()).isEqualTo(threadCount);

        Product reloaded = productRepository.findById(product.getId()).orElseThrow();
        assertThat(reloaded.getQuantity()).isEqualTo(50 - (threadCount * qtyPerThread)); // 10

        var movements = stockMovementRepository.findMovements(
                product.getId(), MovementType.OUT, null, null, PageRequest.of(0, 50));
        assertThat(movements.getTotalElements()).isEqualTo(threadCount);

        // Final quantity is 10 (<= reorderLevel 10), so exactly 1 unread LOW_STOCK notification must exist.
        long unreadAlerts = notificationRepository.findNotifications(true, PageRequest.of(0, 50))
                .stream()
                .filter(n -> n.getProduct().getId().equals(product.getId())
                        && n.getType() == NotificationType.LOW_STOCK)
                .count();
        assertThat(unreadAlerts).isEqualTo(1);
    }

    @Test
    void twentyThreadsRemovingLimitedStock_neverGoesNegative() throws Exception {
        Category category = categoryRepository.save(Category.builder()
                .name("Concurrency-Limited-" + System.nanoTime())
                .active(true)
                .build());
        createdCategoryIds.add(category.getId());

        Product product = productRepository.save(Product.builder()
                .sku("CONC-LIM-" + System.nanoTime())
                .name("Limited Widget")
                .category(category)
                .unitPrice(new BigDecimal("19.99"))
                .quantity(12)
                .reorderLevel(5)
                .lowStockAlerted(false)
                .active(true)
                .build());
        createdProductIds.add(product.getId());

        int threadCount = 20;
        AtomicInteger successCount = new AtomicInteger();
        AtomicInteger insufficientCount = new AtomicInteger();

        runConcurrently(threadCount, i -> {
            try {
                removeWithOptimisticLockRetry(product.getId(), 1, "Order #" + i, (long) i);
                successCount.incrementAndGet();
            } catch (InsufficientStockException ex) {
                insufficientCount.incrementAndGet();
            }
        });

        assertThat(successCount.get()).isEqualTo(12);
        assertThat(insufficientCount.get()).isEqualTo(8);

        Product reloaded = productRepository.findById(product.getId()).orElseThrow();
        assertThat(reloaded.getQuantity()).isZero();
    }

    private void removeWithOptimisticLockRetry(Long productId, int qty, String reason, Long refId) {
        int attempts = 0;
        while (true) {
            try {
                inventoryService.removeStock(productId, qty, reason, "ORDER", refId, "admin@inventory.local");
                return;
            } catch (OptimisticLockingFailureException ex) {
                attempts++;
                if (attempts >= 50) {
                    throw ex;
                }
                try {
                    Thread.sleep(5L);
                } catch (InterruptedException ie) {
                    Thread.currentThread().interrupt();
                    throw new IllegalStateException(ie);
                }
            }
        }
    }

    @FunctionalInterface
    interface IndexedTask {
        void run(int index) throws Exception;
    }

    private void runConcurrently(int threadCount, IndexedTask task) throws Exception {
        CountDownLatch ready = new CountDownLatch(threadCount);
        CountDownLatch start = new CountDownLatch(1);
        ExecutorService executor = Executors.newFixedThreadPool(threadCount);
        List<Future<?>> futures = new ArrayList<>();

        try {
            for (int i = 0; i < threadCount; i++) {
                final int index = i;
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
