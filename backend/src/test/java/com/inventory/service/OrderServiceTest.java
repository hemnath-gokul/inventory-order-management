package com.inventory.service;

import com.inventory.config.BusinessClock;
import com.inventory.config.OrderProperties;
import com.inventory.dto.CreateOrderRequest;
import com.inventory.dto.OrderItemRequest;
import com.inventory.dto.OrderResponse;
import com.inventory.entity.Category;
import com.inventory.entity.Order;
import com.inventory.entity.OrderStatus;
import com.inventory.entity.Product;
import com.inventory.entity.Role;
import com.inventory.entity.RoleName;
import com.inventory.entity.User;
import com.inventory.exception.BadRequestException;
import com.inventory.exception.ConflictException;
import com.inventory.exception.InsufficientStockException;
import com.inventory.repository.CustomerRepository;
import com.inventory.repository.OrderRepository;
import com.inventory.repository.ProductRepository;
import com.inventory.repository.UserRepository;
import com.inventory.util.OrderMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class OrderServiceTest {

    @Mock
    private OrderRepository orderRepository;

    @Mock
    private CustomerRepository customerRepository;

    @Mock
    private ProductRepository productRepository;

    @Mock
    private UserRepository userRepository;

    @Mock
    private InventoryService inventoryService;

    private OrderService orderService;
    private User actor;
    private Product productA;
    private Product productB;

    @BeforeEach
    void setUp() {
        OrderProperties props = new OrderProperties();
        props.setTaxRate(new BigDecimal("0.10"));

        orderService = new OrderService(
                orderRepository,
                customerRepository,
                productRepository,
                userRepository,
                inventoryService,
                new OrderMapper(),
                props,
                new BusinessClock("Asia/Kolkata"));

        actor = User.builder()
                .id(1L)
                .fullName("Admin")
                .email("admin@inventory.local")
                .passwordHash("hash")
                .role(Role.builder().id(1L).name(RoleName.ROLE_ADMIN).build())
                .enabled(true)
                .build();

        Category cat = Category.builder().id(1L).name("Electronics").active(true).build();
        productA = Product.builder()
                .id(1L)
                .sku("SKU-A")
                .name("Product A")
                .category(cat)
                .unitPrice(new BigDecimal("50.00"))
                .quantity(10)
                .reorderLevel(2)
                .active(true)
                .build();

        productB = Product.builder()
                .id(2L)
                .sku("SKU-B")
                .name("Product B")
                .category(cat)
                .unitPrice(new BigDecimal("25.00"))
                .quantity(1)
                .reorderLevel(2)
                .active(true)
                .build();
    }

    @Test
    void createOrder_calculatesTotalsServerSide() {
        when(userRepository.findByEmailIgnoreCase("admin@inventory.local")).thenReturn(Optional.of(actor));
        when(productRepository.findAllByIdInOrderByIdAscForUpdate(List.of(1L, 2L)))
                .thenReturn(List.of(productA, productB));
        when(orderRepository.save(any(Order.class))).thenAnswer(inv -> {
            Order o = inv.getArgument(0);
            o.setId(7L);
            return o;
        });
        when(orderRepository.saveAndFlush(any(Order.class))).thenAnswer(inv -> inv.getArgument(0));

        // 2 * 50.00 + 1 * 25.00 = 125.00 subtotal; discount = 25.00; taxable = 100.00; tax(10%) = 10.00; total = 110.00
        OrderResponse response = orderService.createOrder(
                new CreateOrderRequest(
                        null,
                        List.of(new OrderItemRequest(2L, 1), new OrderItemRequest(1L, 2)),
                        new BigDecimal("25.00"),
                        "Priority order"),
                "admin@inventory.local");

        assertThat(response.status()).isEqualTo(OrderStatus.PENDING);
        assertThat(response.subtotal()).isEqualByComparingTo("125.00");
        assertThat(response.discount()).isEqualByComparingTo("25.00");
        assertThat(response.tax()).isEqualByComparingTo("10.00");
        assertThat(response.total()).isEqualByComparingTo("110.00");
        assertThat(response.orderNumber()).endsWith("-0007");
        verify(inventoryService).removeStock(1L, 2, "Order " + response.orderNumber(), "ORDER", 7L, "admin@inventory.local");
        verify(inventoryService).removeStock(2L, 1, "Order " + response.orderNumber(), "ORDER", 7L, "admin@inventory.local");
    }

    @Test
    void createOrder_listsAllInsufficientProducts() {
        when(userRepository.findByEmailIgnoreCase("admin@inventory.local")).thenReturn(Optional.of(actor));
        when(productRepository.findAllByIdInOrderByIdAscForUpdate(List.of(1L, 2L)))
                .thenReturn(List.of(productA, productB));

        assertThatThrownBy(() -> orderService.createOrder(
                new CreateOrderRequest(
                        null,
                        List.of(new OrderItemRequest(1L, 20), new OrderItemRequest(2L, 5)),
                        BigDecimal.ZERO,
                        null),
                "admin@inventory.local"))
                .isInstanceOf(InsufficientStockException.class)
                .hasMessageContaining("SKU-A")
                .hasMessageContaining("SKU-B");
    }

    @Test
    void createOrder_rejectsDuplicateProductIdsAndExcessiveDiscount() {
        assertThatThrownBy(() -> orderService.createOrder(
                new CreateOrderRequest(
                        null,
                        List.of(new OrderItemRequest(1L, 1), new OrderItemRequest(1L, 2)),
                        BigDecimal.ZERO,
                        null),
                "admin@inventory.local"))
                .isInstanceOf(BadRequestException.class)
                .hasMessageContaining("Duplicate product ID");

        when(userRepository.findByEmailIgnoreCase("admin@inventory.local")).thenReturn(Optional.of(actor));
        when(productRepository.findAllByIdInOrderByIdAscForUpdate(List.of(2L)))
                .thenReturn(List.of(productB));

        assertThatThrownBy(() -> orderService.createOrder(
                new CreateOrderRequest(
                        null,
                        List.of(new OrderItemRequest(2L, 1)),
                        new BigDecimal("30.00"),
                        null),
                "admin@inventory.local"))
                .isInstanceOf(BadRequestException.class)
                .hasMessageContaining("Discount cannot exceed");
    }

    @Test
    void cancelAndComplete_rejectNonPendingOrders() {
        Order completed = Order.builder()
                .id(10L)
                .orderNumber("ORD-20261211-0010")
                .status(OrderStatus.COMPLETED)
                .createdBy(actor)
                .build();

        when(orderRepository.findWithDetailsById(10L)).thenReturn(Optional.of(completed));

        assertThatThrownBy(() -> orderService.cancelOrder(10L, "admin@inventory.local", true))
                .isInstanceOf(ConflictException.class);
        assertThatThrownBy(() -> orderService.completeOrder(10L, "admin@inventory.local", true))
                .isInstanceOf(ConflictException.class);
    }
}
