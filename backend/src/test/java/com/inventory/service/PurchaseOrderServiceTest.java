package com.inventory.service;

import com.inventory.config.BusinessClock;
import com.inventory.dto.CreatePurchaseOrderItemRequest;
import com.inventory.dto.CreatePurchaseOrderRequest;
import com.inventory.dto.PurchaseOrderResponse;
import com.inventory.dto.ReceivePurchaseOrderItemRequest;
import com.inventory.dto.ReceivePurchaseOrderRequest;
import com.inventory.entity.Category;
import com.inventory.entity.Product;
import com.inventory.entity.PurchaseOrder;
import com.inventory.entity.PurchaseOrderItem;
import com.inventory.entity.PurchaseOrderStatus;
import com.inventory.entity.Role;
import com.inventory.entity.RoleName;
import com.inventory.entity.Supplier;
import com.inventory.entity.User;
import com.inventory.exception.BadRequestException;
import com.inventory.exception.ConflictException;
import com.inventory.repository.ProductRepository;
import com.inventory.repository.PurchaseOrderRepository;
import com.inventory.repository.SupplierRepository;
import com.inventory.repository.UserRepository;
import com.inventory.util.PurchaseOrderMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class PurchaseOrderServiceTest {

    @Mock
    private PurchaseOrderRepository purchaseOrderRepository;

    @Mock
    private SupplierRepository supplierRepository;

    @Mock
    private ProductRepository productRepository;

    @Mock
    private UserRepository userRepository;

    @Mock
    private InventoryService inventoryService;

    private PurchaseOrderService purchaseOrderService;
    private PurchaseOrder orderedPo;
    private PurchaseOrderItem itemA;
    private PurchaseOrderItem itemB;

    @BeforeEach
    void setUp() {
        purchaseOrderService = new PurchaseOrderService(
                purchaseOrderRepository,
                supplierRepository,
                productRepository,
                userRepository,
                inventoryService,
                new PurchaseOrderMapper(),
                new BusinessClock(Clock.systemUTC(), ZoneId.of("Asia/Kolkata")));

        Supplier supplier = Supplier.builder().id(1L).name("Acme Supply").active(true).build();
        User actor = User.builder()
                .id(1L)
                .fullName("Admin")
                .email("admin@inventory.local")
                .passwordHash("hash")
                .role(Role.builder().id(1L).name(RoleName.ROLE_ADMIN).build())
                .enabled(true)
                .build();
        Category category = Category.builder().id(1L).name("Electronics").active(true).build();

        Product prodA = Product.builder().id(10L).sku("SKU-A").name("Item A").category(category)
                .unitPrice(new BigDecimal("20.00")).quantity(5).reorderLevel(10).active(true).build();
        Product prodB = Product.builder().id(11L).sku("SKU-B").name("Item B").category(category)
                .unitPrice(new BigDecimal("30.00")).quantity(2).reorderLevel(10).active(true).build();

        orderedPo = PurchaseOrder.builder()
                .id(100L)
                .poNumber("PO-20261211-0100")
                .supplier(supplier)
                .status(PurchaseOrderStatus.ORDERED)
                .createdBy(actor)
                .build();

        itemA = PurchaseOrderItem.builder()
                .id(1L).product(prodA).quantityOrdered(10).quantityReceived(0)
                .unitCost(new BigDecimal("10.00")).build();
        itemB = PurchaseOrderItem.builder()
                .id(2L).product(prodB).quantityOrdered(5).quantityReceived(0)
                .unitCost(new BigDecimal("15.00")).build();
        orderedPo.addItem(itemA);
        orderedPo.addItem(itemB);
    }

    @Test
    void partialReceive_updatesReceivedCountAndKeepsOrderedStatusUntilAllLinesComplete() {
        when(purchaseOrderRepository.findWithDetailsById(100L)).thenReturn(Optional.of(orderedPo));
        when(purchaseOrderRepository.save(any(PurchaseOrder.class))).thenAnswer(inv -> inv.getArgument(0));

        // Partial receive: 4 of 10 on SKU-A
        PurchaseOrderResponse partial = purchaseOrderService.receivePurchaseOrder(
                100L,
                new ReceivePurchaseOrderRequest(List.of(new ReceivePurchaseOrderItemRequest(10L, 4))),
                "staff@inventory.local");

        assertThat(partial.status()).isEqualTo(PurchaseOrderStatus.ORDERED);
        assertThat(itemA.getQuantityReceived()).isEqualTo(4);
        assertThat(itemB.getQuantityReceived()).isZero();
        verify(inventoryService).receiveStock(
                10L, 4, "PO PO-20261211-0100", "PURCHASE_ORDER", 100L, "staff@inventory.local");

        // Final receive: remaining 6 of SKU-A and 5 of SKU-B -> status becomes RECEIVED
        PurchaseOrderResponse completed = purchaseOrderService.receivePurchaseOrder(
                100L,
                new ReceivePurchaseOrderRequest(List.of(
                        new ReceivePurchaseOrderItemRequest(10L, 6),
                        new ReceivePurchaseOrderItemRequest(11L, 5))),
                "staff@inventory.local");

        assertThat(completed.status()).isEqualTo(PurchaseOrderStatus.RECEIVED);
        assertThat(itemA.getQuantityReceived()).isEqualTo(10);
        assertThat(itemB.getQuantityReceived()).isEqualTo(5);
    }

    @Test
    void overReceive_rejectedWithoutCallingInventoryService() {
        itemA.setQuantityReceived(6);
        when(purchaseOrderRepository.findWithDetailsById(100L)).thenReturn(Optional.of(orderedPo));

        assertThatThrownBy(() -> purchaseOrderService.receivePurchaseOrder(
                100L,
                new ReceivePurchaseOrderRequest(List.of(new ReceivePurchaseOrderItemRequest(10L, 5))),
                "admin@inventory.local"))
                .isInstanceOf(BadRequestException.class)
                .hasMessageContaining("only 4 remaining");

        verify(inventoryService, never()).receiveStock(
                anyLong(), anyInt(), anyString(), anyString(), anyLong(), anyString());
    }

    @Test
    void receiveDraftPurchaseOrder_throwsConflict() {
        orderedPo.setStatus(PurchaseOrderStatus.DRAFT);
        when(purchaseOrderRepository.findWithDetailsById(100L)).thenReturn(Optional.of(orderedPo));

        assertThatThrownBy(() -> purchaseOrderService.receivePurchaseOrder(
                100L,
                new ReceivePurchaseOrderRequest(List.of(new ReceivePurchaseOrderItemRequest(10L, 1))),
                "admin@inventory.local"))
                .isInstanceOf(ConflictException.class);
    }

    @Test
    void createPurchaseOrder_datesPoNumberInIndiaTime() {
        // 12 Dec 2026, 01:00 IST is still 11 Dec 19:30 UTC: the PO number must carry 12 Dec.
        Clock clock = Clock.fixed(Instant.parse("2026-12-11T19:30:00Z"), ZoneOffset.UTC);
        PurchaseOrderService service = new PurchaseOrderService(
                purchaseOrderRepository,
                supplierRepository,
                productRepository,
                userRepository,
                inventoryService,
                new PurchaseOrderMapper(),
                new BusinessClock(clock, ZoneId.of("Asia/Kolkata")));

        User actor = orderedPo.getCreatedBy();
        Supplier supplier = orderedPo.getSupplier();
        Product product = itemA.getProduct();
        when(userRepository.findByEmailIgnoreCase("admin@inventory.local")).thenReturn(Optional.of(actor));
        when(supplierRepository.findById(1L)).thenReturn(Optional.of(supplier));
        when(productRepository.findAllById(List.of(10L))).thenReturn(List.of(product));
        when(purchaseOrderRepository.save(any(PurchaseOrder.class))).thenAnswer(inv -> {
            PurchaseOrder po = inv.getArgument(0);
            po.setId(7L);
            return po;
        });
        when(purchaseOrderRepository.saveAndFlush(any(PurchaseOrder.class))).thenAnswer(inv -> inv.getArgument(0));

        PurchaseOrderResponse created = service.createPurchaseOrder(
                new CreatePurchaseOrderRequest(1L, null, null,
                        List.of(new CreatePurchaseOrderItemRequest(10L, 3, new BigDecimal("10.00")))),
                "admin@inventory.local");

        assertThat(created.poNumber()).isEqualTo("PO-20261212-0007");
    }
}
