package com.inventory.service;

import com.inventory.config.BusinessClock;
import com.inventory.dto.StockMovementResponse;
import com.inventory.entity.Category;
import com.inventory.entity.MovementType;
import com.inventory.entity.Product;
import com.inventory.entity.Role;
import com.inventory.entity.RoleName;
import com.inventory.entity.StockMovement;
import com.inventory.entity.User;
import com.inventory.exception.InsufficientStockException;
import com.inventory.repository.NotificationRepository;
import com.inventory.repository.ProductRepository;
import com.inventory.repository.StockMovementRepository;
import com.inventory.repository.UserRepository;
import com.inventory.util.InventoryMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class InventoryServiceTest {

    @Mock
    private ProductRepository productRepository;

    @Mock
    private StockMovementRepository stockMovementRepository;

    @Mock
    private UserRepository userRepository;

    @Mock
    private NotificationRepository notificationRepository;

    private InventoryService inventoryService;
    private Product product;
    private User actor;

    @BeforeEach
    void setUp() {
        InventoryMapper mapper = new InventoryMapper();
        NotificationService notificationService =
                new NotificationService(notificationRepository, productRepository, mapper);
        inventoryService = new InventoryService(
                productRepository, stockMovementRepository, userRepository, notificationService, mapper,
                new BusinessClock("Asia/Kolkata"));

        Category category = Category.builder().id(1L).name("Electronics").active(true).build();
        product = Product.builder()
                .id(10L)
                .sku("ELEC-100")
                .name("USB-C Hub")
                .category(category)
                .unitPrice(new BigDecimal("49.99"))
                .quantity(15)
                .reorderLevel(10)
                .lowStockAlerted(false)
                .active(true)
                .version(0L)
                .build();

        actor = User.builder()
                .id(1L)
                .fullName("Admin")
                .email("admin@inventory.local")
                .passwordHash("hash")
                .role(Role.builder().id(1L).name(RoleName.ROLE_ADMIN).build())
                .enabled(true)
                .build();
    }

    @Test
    void removeStock_rejectsNegativeResult() {
        when(productRepository.findWithDetailsById(10L)).thenReturn(Optional.of(product));
        when(userRepository.findByEmailIgnoreCase("admin@inventory.local")).thenReturn(Optional.of(actor));

        assertThatThrownBy(() -> inventoryService.removeStock(
                10L, 20, "Order fulfillment", "ORDER", 99L, "admin@inventory.local"))
                .isInstanceOf(InsufficientStockException.class)
                .hasMessageContaining("Insufficient stock");

        assertThat(product.getQuantity()).isEqualTo(15);
        verify(stockMovementRepository, never()).save(any());
    }

    @Test
    void adjustStock_rejectsNegativeResultFromDelta() {
        when(productRepository.findWithDetailsById(10L)).thenReturn(Optional.of(product));
        when(userRepository.findByEmailIgnoreCase("admin@inventory.local")).thenReturn(Optional.of(actor));

        assertThatThrownBy(() -> inventoryService.adjustStock(
                10L, null, -16, "Damage write-off", "admin@inventory.local"))
                .isInstanceOf(InsufficientStockException.class)
                .hasMessageContaining("negative stock");

        assertThat(product.getQuantity()).isEqualTo(15);
        verify(stockMovementRepository, never()).save(any());
    }

    @Test
    void receiveAndRemove_recordAccurateBeforeAndAfterQuantities() {
        when(productRepository.findWithDetailsById(10L)).thenReturn(Optional.of(product));
        when(userRepository.findByEmailIgnoreCase("admin@inventory.local")).thenReturn(Optional.of(actor));
        when(productRepository.saveAndFlush(any(Product.class))).thenAnswer(inv -> inv.getArgument(0));
        when(stockMovementRepository.save(any(StockMovement.class))).thenAnswer(inv -> {
            StockMovement m = inv.getArgument(0);
            m.setId(101L);
            return m;
        });

        StockMovementResponse received = inventoryService.receiveStock(
                10L, 10, "Supplier delivery", "admin@inventory.local");
        assertThat(received.type()).isEqualTo(MovementType.IN);
        assertThat(received.quantity()).isEqualTo(10);
        assertThat(received.quantityBefore()).isEqualTo(15);
        assertThat(received.quantityAfter()).isEqualTo(25);

        StockMovementResponse removed = inventoryService.removeStock(
                10L, 5, "Manual dispatch", "MANUAL", null, "admin@inventory.local");
        assertThat(removed.type()).isEqualTo(MovementType.OUT);
        assertThat(removed.quantity()).isEqualTo(5);
        assertThat(removed.quantityBefore()).isEqualTo(25);
        assertThat(removed.quantityAfter()).isEqualTo(20);
    }

    @Test
    void lowStockAlert_createdOnceUntilRestockedAboveReorderLevelThenRearmed() {
        when(productRepository.findWithDetailsById(10L)).thenReturn(Optional.of(product));
        when(userRepository.findByEmailIgnoreCase("admin@inventory.local")).thenReturn(Optional.of(actor));
        when(productRepository.saveAndFlush(any(Product.class))).thenAnswer(inv -> inv.getArgument(0));
        when(stockMovementRepository.save(any(StockMovement.class))).thenAnswer(inv -> inv.getArgument(0));
        when(notificationRepository.existsByProductIdAndTypeAndReadFalse(any(), any())).thenReturn(false);

        // Decrease from 15 -> 9 (<= reorderLevel 10): creates alert #1
        inventoryService.removeStock(10L, 6, "Sale 1", "ORDER", 1L, "admin@inventory.local");
        assertThat(product.getLowStockAlerted()).isTrue();
        verify(notificationRepository, times(1)).save(any());

        // Decrease again 9 -> 4: no duplicate alert created
        inventoryService.removeStock(10L, 5, "Sale 2", "ORDER", 2L, "admin@inventory.local");
        verify(notificationRepository, times(1)).save(any());

        // Restock 4 -> 14 (> reorderLevel 10): re-arms alert
        inventoryService.receiveStock(10L, 10, "Restock", "admin@inventory.local");
        assertThat(product.getLowStockAlerted()).isFalse();

        // Decrease again 14 -> 8 (<= reorderLevel 10): creates alert #2
        inventoryService.removeStock(10L, 6, "Sale 3", "ORDER", 3L, "admin@inventory.local");
        assertThat(product.getLowStockAlerted()).isTrue();
        verify(notificationRepository, times(2)).save(any());
    }
}
