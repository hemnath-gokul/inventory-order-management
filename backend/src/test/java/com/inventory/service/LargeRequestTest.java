package com.inventory.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.catchThrowableOfType;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import com.inventory.config.BusinessClock;
import com.inventory.config.OrderProperties;
import com.inventory.dto.CreateOrderRequest;
import com.inventory.dto.OrderItemRequest;
import com.inventory.dto.ReceivePurchaseOrderItemRequest;
import com.inventory.dto.ReceivePurchaseOrderRequest;
import com.inventory.entity.Category;
import com.inventory.entity.Order;
import com.inventory.entity.Product;
import com.inventory.entity.PurchaseOrder;
import com.inventory.entity.PurchaseOrderItem;
import com.inventory.entity.PurchaseOrderStatus;
import com.inventory.entity.Role;
import com.inventory.entity.RoleName;
import com.inventory.entity.Supplier;
import com.inventory.entity.User;
import com.inventory.exception.BadRequestException;
import com.inventory.repository.CustomerRepository;
import com.inventory.repository.OrderRepository;
import com.inventory.repository.ProductRepository;
import com.inventory.repository.PurchaseOrderRepository;
import com.inventory.repository.SupplierRepository;
import com.inventory.repository.UserRepository;
import com.inventory.util.OrderMapper;
import com.inventory.util.PurchaseOrderMapper;
import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.Collection;
import java.util.Collections;
import java.util.List;
import java.util.Optional;
import java.util.Random;
import java.util.function.Function;
import java.util.stream.LongStream;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.mockito.ArgumentCaptor;

/**
 * Requests with many lines in any order. The lines are processed by product number, because the locks need that,
 * but an error must name the place in the request. Finding that place must not cost a search for every line.
 * The tests count searches and do not measure time, which would be unreliable.
 */
class LargeRequestTest {

    private static final int LINES = 2_000;
    private static final String EMAIL = "admin@inventory.local";
    private static final String TOO_EXPENSIVE = "9999999999.99";

    private final OrderRepository orders = mock(OrderRepository.class);
    private final PurchaseOrderRepository purchaseOrders = mock(PurchaseOrderRepository.class);
    private final ProductRepository products = mock(ProductRepository.class);
    private final UserRepository users = mock(UserRepository.class);
    private final InventoryService inventory = mock(InventoryService.class);

    private final Category category = Category.builder().id(1L).name("Any").active(true).build();
    private final User actor = User.builder().id(1L).fullName("Admin").email(EMAIL).passwordHash("hash")
            .role(Role.builder().id(1L).name(RoleName.ROLE_ADMIN).build()).enabled(true).build();
    private final List<Product> catalogue = new ArrayList<>();
    /** Every product once, mixed. The same order in each run. */
    private final List<Long> mixedIds = new ArrayList<>(LongStream.rangeClosed(1, LINES).boxed().toList());

    private OrderService orderService;
    private PurchaseOrderService purchaseOrderService;

    @BeforeEach
    void setUp() {
        Collections.shuffle(mixedIds, new Random(42));
        for (long id = 1; id <= LINES; id++) {
            catalogue.add(Product.builder().id(id).sku("SKU-" + id).name("Product " + id).category(category)
                    .unitPrice(new BigDecimal("1.00")).quantity(10).reorderLevel(0).active(true).build());
        }
        when(users.findByEmailIgnoreCase(EMAIL)).thenReturn(Optional.of(actor));
        when(products.findAllByIdInOrderByIdAscForUpdate(anyList())).thenReturn(catalogue);
        when(orders.save(any(Order.class))).thenAnswer(call -> {
            Order order = call.getArgument(0);
            order.setId(7L);
            return order;
        });
        when(orders.saveAndFlush(any(Order.class))).thenAnswer(call -> call.getArgument(0));
        when(purchaseOrders.save(any(PurchaseOrder.class))).thenAnswer(call -> call.getArgument(0));

        OrderProperties properties = new OrderProperties();
        properties.setTaxRate(new BigDecimal("0.10"));
        BusinessClock clock = new BusinessClock("Asia/Kolkata");
        orderService = new OrderService(orders, mock(CustomerRepository.class), products, users, inventory,
                new OrderMapper(), properties, clock);
        purchaseOrderService = new PurchaseOrderService(purchaseOrders, mock(SupplierRepository.class), products, users,
                inventory, new PurchaseOrderMapper(), clock);
    }

    @ParameterizedTest
    @ValueSource(ints = {0, LINES / 2, LINES - 1})
    void order_namesTheRefusedLineAsItWasSent(int place) {
        product(mixedIds.get(place)).setUnitPrice(new BigDecimal(TOO_EXPENSIVE));
        SearchedList<OrderItemRequest> lines = lines(id -> new OrderItemRequest(id, 2));

        BadRequestException refused = refusedOrder(lines);

        assertThat(refused.getField()).isEqualTo("items[" + place + "].quantity");
        assertThat(refused).hasMessageContaining("'SKU-" + mixedIds.get(place) + "'").hasMessageContaining(TOO_EXPENSIVE);
        assertThat(lines.searches).isLessThanOrEqualTo(1);
        verify(orders, never()).save(any());
        verifyNoInteractions(inventory);
    }

    @ParameterizedTest
    @ValueSource(ints = {0, LINES / 2, LINES - 1})
    void receiving_namesTheRefusedLineAsItWasSent(int place) {
        product(mixedIds.get(place)).applyStockQuantity(Integer.MAX_VALUE);
        PurchaseOrder purchaseOrder = purchaseOrderForEverything();
        SearchedList<ReceivePurchaseOrderItemRequest> lines = lines(id -> new ReceivePurchaseOrderItemRequest(id, 1));

        BadRequestException refused = refusedReceipt(lines);

        assertThat(refused.getField()).isEqualTo("items[" + place + "].quantity");
        assertThat(refused).hasMessageContaining("'SKU-" + mixedIds.get(place) + "'");
        assertThat(lines.searches).isLessThanOrEqualTo(1);
        assertThat(purchaseOrder.getStatus()).isEqualTo(PurchaseOrderStatus.ORDERED);
        verify(purchaseOrders, never()).save(any());
    }

    @Test
    void whenSeveralLinesAreWrong_theLowestProductNumberIsNamed() {
        List.of(700L, 30L, 1500L).forEach(id -> product(id).setUnitPrice(new BigDecimal(TOO_EXPENSIVE)));
        assertThat(refusedOrder(lines(id -> new OrderItemRequest(id, 2))).getField())
                .isEqualTo("items[" + mixedIds.indexOf(30L) + "].quantity");
    }

    @Test
    void aValidOrder_isProcessedInProductOrderWithoutSearching() {
        SearchedList<OrderItemRequest> lines = lines(id -> new OrderItemRequest(id, 2));

        assertThat(orderService.createOrder(order(lines), EMAIL).subtotal()).isEqualByComparingTo("4000.00");

        assertThat(lines.searches).isZero();
        ArgumentCaptor<List<Long>> locked = ArgumentCaptor.captor();
        verify(products).findAllByIdInOrderByIdAscForUpdate(locked.capture());
        ArgumentCaptor<Long> removed = ArgumentCaptor.captor();
        verify(inventory, times(LINES)).removeStock(removed.capture(), eq(2), anyString(), eq("ORDER"), eq(7L), eq(EMAIL));
        assertThat(locked.getValue()).hasSize(LINES).isSorted();
        assertThat(removed.getAllValues()).hasSize(LINES).isSorted();
    }

    @Test
    void aValidReceipt_isProcessedInProductOrderWithoutSearching() {
        purchaseOrderForEverything();
        SearchedList<ReceivePurchaseOrderItemRequest> lines = lines(id -> new ReceivePurchaseOrderItemRequest(id, 1));

        assertThat(purchaseOrderService.receivePurchaseOrder(1L, new ReceivePurchaseOrderRequest(lines), EMAIL).status())
                .isEqualTo(PurchaseOrderStatus.RECEIVED);

        assertThat(lines.searches).isZero();
        ArgumentCaptor<Long> received = ArgumentCaptor.captor();
        verify(inventory, times(LINES))
                .receiveStock(received.capture(), eq(1), anyString(), eq("PURCHASE_ORDER"), eq(1L), eq(EMAIL));
        assertThat(received.getAllValues()).hasSize(LINES).isSorted();
    }

    @Test
    void aProductThatIsSentTwice_isStillFoundInALongRequest() {
        purchaseOrderForEverything();
        Long twice = mixedIds.get(3);
        SearchedList<OrderItemRequest> orderLines = lines(id -> new OrderItemRequest(id, 1));
        orderLines.add(new OrderItemRequest(twice, 5));
        SearchedList<ReceivePurchaseOrderItemRequest> receiptLines = lines(id -> new ReceivePurchaseOrderItemRequest(id, 1));
        receiptLines.add(new ReceivePurchaseOrderItemRequest(twice, 5));

        assertThat(refusedOrder(orderLines)).hasMessage("Duplicate product ID in order items: " + twice);
        assertThat(refusedReceipt(receiptLines)).hasMessage("Duplicate product ID in receive request: " + twice);
        verify(inventory, never()).receiveStock(anyLong(), anyInt(), any(), any(), any(), any());
        verifyNoInteractions(inventory);
    }

    /** Counts how often someone searches the whole list. */
    private static final class SearchedList<T> extends ArrayList<T> {
        private int searches;

        private SearchedList(Collection<T> content) {
            super(content);
        }

        @Override
        public int indexOf(Object wanted) {
            searches++;
            return super.indexOf(wanted);
        }
    }

    private <T> SearchedList<T> lines(Function<Long, T> line) {
        return new SearchedList<>(mixedIds.stream().map(line).toList());
    }

    private Product product(long id) {
        return catalogue.get((int) id - 1);
    }

    private PurchaseOrder purchaseOrderForEverything() {
        PurchaseOrder purchaseOrder = PurchaseOrder.builder().id(1L).poNumber("PO-1").createdBy(actor)
                .supplier(Supplier.builder().id(1L).name("Any").active(true).build())
                .status(PurchaseOrderStatus.ORDERED).build();
        catalogue.forEach(product -> purchaseOrder.addItem(PurchaseOrderItem.builder().id(product.getId()).product(product)
                .quantityOrdered(1).quantityReceived(0).unitCost(BigDecimal.ONE).build()));
        when(purchaseOrders.findWithDetailsById(1L)).thenReturn(Optional.of(purchaseOrder));
        return purchaseOrder;
    }

    private static CreateOrderRequest order(List<OrderItemRequest> lines) {
        return new CreateOrderRequest(null, lines, null, null);
    }

    private BadRequestException refusedOrder(List<OrderItemRequest> lines) {
        return catchThrowableOfType(BadRequestException.class, () -> orderService.createOrder(order(lines), EMAIL));
    }

    private BadRequestException refusedReceipt(List<ReceivePurchaseOrderItemRequest> lines) {
        return catchThrowableOfType(BadRequestException.class,
                () -> purchaseOrderService.receivePurchaseOrder(1L, new ReceivePurchaseOrderRequest(lines), EMAIL));
    }
}
