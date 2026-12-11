package com.inventory;

import com.inventory.dto.CreateOrderRequest;
import com.inventory.dto.OrderItemRequest;
import com.inventory.entity.Category;
import com.inventory.entity.Product;
import com.inventory.exception.InsufficientStockException;
import com.inventory.repository.CategoryRepository;
import com.inventory.repository.NotificationRepository;
import com.inventory.repository.OrderRepository;
import com.inventory.repository.ProductRepository;
import com.inventory.repository.StockMovementRepository;
import com.inventory.service.OrderService;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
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
class OrderConcurrencyTest extends AbstractMySqlIntegrationTest {

    @Autowired
    private OrderService orderService;

    @Autowired
    private OrderRepository orderRepository;

    @Autowired
    private CategoryRepository categoryRepository;

    @Autowired
    private ProductRepository productRepository;

    @Autowired
    private StockMovementRepository stockMovementRepository;

    @Autowired
    private NotificationRepository notificationRepository;

    private final List<Long> createdOrderIds = new ArrayList<>();
    private final List<Long> createdProductIds = new ArrayList<>();
    private final List<Long> createdCategoryIds = new ArrayList<>();

    @AfterEach
    void cleanup() {
        for (Long orderId : createdOrderIds) {
            orderRepository.deleteById(orderId);
        }
        createdOrderIds.clear();

        for (Long productId : createdProductIds) {
            stockMovementRepository.findMovements(productId, null, null, null, PageRequest.of(0, 100))
                    .forEach(stockMovementRepository::delete);
            notificationRepository.findNotifications(false, PageRequest.of(0, 100))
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
    void twoOrdersRacingForLastUnit_onlyOneWins() throws Exception {
        Category category = categoryRepository.save(Category.builder()
                .name("Order-Race-Cat-" + System.nanoTime())
                .active(true)
                .build());
        createdCategoryIds.add(category.getId());

        Product product = productRepository.save(Product.builder()
                .sku("RACE-" + System.nanoTime())
                .name("Last Unit Item")
                .category(category)
                .unitPrice(new BigDecimal("100.00"))
                .quantity(1)
                .reorderLevel(1)
                .lowStockAlerted(false)
                .active(true)
                .build());
        createdProductIds.add(product.getId());

        CountDownLatch ready = new CountDownLatch(2);
        CountDownLatch start = new CountDownLatch(1);
        ExecutorService executor = Executors.newFixedThreadPool(2);
        AtomicInteger wins = new AtomicInteger();
        AtomicInteger rejections = new AtomicInteger();
        List<Future<?>> futures = new ArrayList<>();

        try {
            for (int i = 0; i < 2; i++) {
                futures.add(executor.submit(() -> {
                    ready.countDown();
                    start.await();
                    try {
                        var created = orderService.createOrder(
                                new CreateOrderRequest(
                                        null,
                                        List.of(new OrderItemRequest(product.getId(), 1)),
                                        BigDecimal.ZERO,
                                        "Race order"),
                                "admin@inventory.local");
                        synchronized (createdOrderIds) {
                            createdOrderIds.add(created.id());
                        }
                        wins.incrementAndGet();
                    } catch (InsufficientStockException ex) {
                        rejections.incrementAndGet();
                    }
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

        assertThat(wins.get()).isEqualTo(1);
        assertThat(rejections.get()).isEqualTo(1);

        Product reloaded = productRepository.findById(product.getId()).orElseThrow();
        assertThat(reloaded.getQuantity()).isZero();
    }
}
