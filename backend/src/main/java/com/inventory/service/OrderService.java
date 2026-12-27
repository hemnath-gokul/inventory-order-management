package com.inventory.service;

import com.inventory.config.BusinessClock;
import com.inventory.config.OrderProperties;
import com.inventory.dto.CreateOrderRequest;
import com.inventory.dto.OrderItemRequest;
import com.inventory.dto.OrderResponse;
import com.inventory.dto.OrderSummaryResponse;
import com.inventory.dto.PageResponse;
import com.inventory.entity.Customer;
import com.inventory.entity.Order;
import com.inventory.entity.OrderItem;
import com.inventory.entity.OrderStatus;
import com.inventory.entity.Product;
import com.inventory.entity.User;
import com.inventory.exception.BadRequestException;
import com.inventory.exception.ConflictException;
import com.inventory.exception.IdempotencyKeyReuseException;
import com.inventory.exception.InsufficientStockException;
import com.inventory.exception.ResourceNotFoundException;
import com.inventory.repository.CustomerRepository;
import com.inventory.repository.OrderRepository;
import com.inventory.repository.ProductRepository;
import com.inventory.repository.UserRepository;
import com.inventory.util.OrderMapper;
import com.inventory.util.QueryUtils;
import com.inventory.util.StorageLimits;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.support.PageableExecutionUtils;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;

@Slf4j
@Service
@RequiredArgsConstructor
public class OrderService {

    private static final DateTimeFormatter ORDER_DATE_FORMAT = DateTimeFormatter.BASIC_ISO_DATE;
    private static final Set<String> ALLOWED_SORT_FIELDS = Set.of(
            "id", "orderNumber", "status", "subtotal", "discount", "tax", "total", "createdAt", "updatedAt");

    private final OrderRepository orderRepository;
    private final CustomerRepository customerRepository;
    private final ProductRepository productRepository;
    private final UserRepository userRepository;
    private final InventoryService inventoryService;
    private final OrderMapper orderMapper;
    private final OrderProperties orderProperties;
    private final BusinessClock businessClock;

    @Transactional
    public OrderResponse createOrder(CreateOrderRequest request, String actingUserEmail) {
        return createOrder(request, actingUserEmail, null, null);
    }

    /**
     * Creates an order and, when an idempotency key is given, stores the key and request fingerprint
     * on the order. A second insert with the same (user, key) fails on the unique constraint
     * uk_orders_created_by_idempotency_key; {@link IdempotentOrderService} turns that into a replay.
     */
    @Transactional
    public OrderResponse createOrder(
            CreateOrderRequest request,
            String actingUserEmail,
            String idempotencyKey,
            String requestFingerprint) {
        List<OrderItemRequest> sortedItems = validateAndSortItems(request.items());
        User actor = findUser(actingUserEmail);

        Customer customer = resolveActiveCustomerOrNull(request.customerId());

        List<Long> sortedProductIds = sortedItems.stream()
                .map(OrderItemRequest::productId)
                .toList();

        // Lock product rows in ascending ID order to prevent deadlocks under concurrent orders.
        Map<Long, Product> lockedProducts = productRepository.findAllByIdInOrderByIdAscForUpdate(sortedProductIds)
                .stream()
                .collect(Collectors.toMap(Product::getId, Function.identity()));

        validateAllProductsExistAndActive(sortedProductIds, lockedProducts);
        validateStockAvailability(sortedItems, lockedProducts);

        BigDecimal subtotal = BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP);
        List<OrderItem> orderItems = new ArrayList<>();

        for (OrderItemRequest itemReq : sortedItems) {
            Product product = lockedProducts.get(itemReq.productId());
            BigDecimal unitPrice = product.getUnitPrice().setScale(2, RoundingMode.HALF_UP);
            BigDecimal costSnapshot = product.getCostPrice() != null
                    ? product.getCostPrice().setScale(2, RoundingMode.HALF_UP)
                    : BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP);
            BigDecimal lineTotal = StorageLimits.requireStorableAmount(
                    unitPrice.multiply(BigDecimal.valueOf(itemReq.quantity())).setScale(2, RoundingMode.HALF_UP),
                    () -> "items[" + request.items().indexOf(itemReq) + "].quantity",
                    () -> "Line total of product '" + product.getSku() + "'");
            subtotal = subtotal.add(lineTotal);

            orderItems.add(OrderItem.builder()
                    .product(product)
                    .productNameSnapshot(product.getName())
                    .skuSnapshot(product.getSku())
                    .unitPrice(unitPrice)
                    .costPriceSnapshot(costSnapshot)
                    .quantity(itemReq.quantity())
                    .lineTotal(lineTotal)
                    .build());
        }

        StorageLimits.requireStorableAmount(subtotal, "items", "Order subtotal");

        BigDecimal discount = request.discount() != null
                ? request.discount().setScale(2, RoundingMode.HALF_UP)
                : BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP);
        if (discount.compareTo(subtotal) > 0) {
            throw new BadRequestException("Discount cannot exceed order subtotal");
        }

        BigDecimal taxableAmount = subtotal.subtract(discount);
        BigDecimal taxRate = orderProperties.getTaxRate() != null
                ? orderProperties.getTaxRate()
                : BigDecimal.ZERO;
        BigDecimal tax = taxableAmount.multiply(taxRate).setScale(2, RoundingMode.HALF_UP);
        BigDecimal total = StorageLimits.requireStorableAmount(
                taxableAmount.add(tax).setScale(2, RoundingMode.HALF_UP), "items", "Order total with tax");

        Order order = Order.builder()
                .orderNumber("TMP-" + UUID.randomUUID().toString().substring(0, 24))
                .customer(customer)
                .status(OrderStatus.PENDING)
                .subtotal(subtotal)
                .discount(discount)
                .tax(tax)
                .total(total)
                .notes(QueryUtils.trimToNull(request.notes()))
                .createdBy(actor)
                .idempotencyKey(idempotencyKey)
                .requestFingerprint(idempotencyKey != null ? requestFingerprint : null)
                .build();

        orderItems.forEach(order::addItem);
        Order savedOrder = orderRepository.save(order);
        String orderNumber = String.format(
                "ORD-%s-%04d",
                businessClock.today().format(ORDER_DATE_FORMAT),
                savedOrder.getId());
        savedOrder.setOrderNumber(orderNumber);
        savedOrder = orderRepository.saveAndFlush(savedOrder);

        for (OrderItemRequest itemReq : sortedItems) {
            inventoryService.removeStock(
                    itemReq.productId(),
                    itemReq.quantity(),
                    "Order " + orderNumber,
                    "ORDER",
                    savedOrder.getId(),
                    actingUserEmail);
        }

        log.info("Order created: orderNumber={} items={} total={} actor={}",
                orderNumber, sortedItems.size(), total, actingUserEmail);
        return orderMapper.toOrderResponse(savedOrder);
    }

    /**
     * Looks up the order that an earlier request with this Idempotency-Key created for this user.
     *
     * @throws IdempotencyKeyReuseException when the key was used with a different request body
     */
    @Transactional(readOnly = true)
    public Optional<OrderResponse> findOrderByIdempotencyKey(
            String actingUserEmail,
            String idempotencyKey,
            String requestFingerprint) {
        User actor = findUser(actingUserEmail);
        return orderRepository.findWithDetailsByCreatedByIdAndIdempotencyKey(actor.getId(), idempotencyKey)
                .map(order -> {
                    if (!Objects.equals(order.getRequestFingerprint(), requestFingerprint)) {
                        throw new IdempotencyKeyReuseException(
                                "Idempotency-Key '" + idempotencyKey + "' was already used for order "
                                        + order.getOrderNumber() + " with a different request body. "
                                        + "Use a new key for a new order.");
                    }
                    return orderMapper.toOrderResponse(order);
                });
    }

    @Transactional(readOnly = true)
    public PageResponse<OrderSummaryResponse> listOrders(
            OrderStatus status,
            Long customerId,
            String dateFrom,
            String dateTo,
            String search,
            String callerEmail,
            boolean isAdmin,
            Pageable pageable) {
        Long createdById = isAdmin ? null : findUser(callerEmail).getId();
        LocalDateTime from = businessClock.parseFilterToUtc(dateFrom);
        LocalDateTime to = businessClock.parseFilterToUtc(dateTo);
        String text = QueryUtils.trimToNull(search);
        Pageable safePageable = QueryUtils.withIdLast(
                QueryUtils.sanitizePageable(pageable, ALLOWED_SORT_FIELDS, "createdAt"));

        List<Long> ids = orderRepository.findPageOfIds(status, customerId, from, to, text, createdById, safePageable);
        Map<Long, Order> orders = orderRepository.findForListByIdIn(ids).stream()
                .collect(Collectors.toMap(Order::getId, Function.identity()));
        Page<OrderSummaryResponse> page = PageableExecutionUtils.getPage(
                ids.stream().map(orders::get).map(orderMapper::toOrderSummaryResponse).toList(),
                safePageable,
                () -> orderRepository.countForList(status, customerId, from, to, text, createdById));
        return PageResponse.from(page);
    }

    @Transactional(readOnly = true)
    public OrderResponse getOrderById(Long id, String callerEmail, boolean isAdmin) {
        Order order = findOrderWithDetails(id);
        enforceOrderAccess(order, callerEmail, isAdmin);
        return orderMapper.toOrderResponse(order);
    }

    @Transactional
    public OrderResponse completeOrder(Long id, String callerEmail, boolean isAdmin) {
        Order order = findOrderWithDetails(id);
        enforceOrderAccess(order, callerEmail, isAdmin);

        if (order.getStatus() != OrderStatus.PENDING) {
            throw new ConflictException(
                    "Only PENDING orders can be completed. Current status: " + order.getStatus());
        }

        order.setStatus(OrderStatus.COMPLETED);
        Order savedOrder = orderRepository.save(order);
        log.info("Order completed: orderNumber={} actor={}", savedOrder.getOrderNumber(), callerEmail);
        return orderMapper.toOrderResponse(savedOrder);
    }

    @Transactional
    public OrderResponse cancelOrder(Long id, String callerEmail, boolean isAdmin) {
        Order order = findOrderWithDetails(id);
        enforceOrderAccess(order, callerEmail, isAdmin);

        if (order.getStatus() != OrderStatus.PENDING) {
            throw new ConflictException(
                    "Only PENDING orders can be cancelled. Current status: " + order.getStatus());
        }

        List<OrderItem> sortedItems = order.getItems().stream()
                .sorted(Comparator.comparing(item -> item.getProduct().getId()))
                .toList();
        List<Long> sortedProductIds = sortedItems.stream()
                .map(item -> item.getProduct().getId())
                .toList();
        productRepository.findAllByIdInOrderByIdAscForUpdate(sortedProductIds);

        order.setStatus(OrderStatus.CANCELLED);
        Order savedOrder = orderRepository.save(order);

        for (OrderItem item : sortedItems) {
            inventoryService.receiveStock(
                    item.getProduct().getId(),
                    item.getQuantity(),
                    "Order cancelled",
                    "ORDER",
                    savedOrder.getId(),
                    callerEmail);
        }

        log.info("Order cancelled and stock restored: orderNumber={} items={} actor={}",
                savedOrder.getOrderNumber(), sortedItems.size(), callerEmail);
        return orderMapper.toOrderResponse(savedOrder);
    }

    private List<OrderItemRequest> validateAndSortItems(List<OrderItemRequest> items) {
        Set<Long> seenIds = new HashSet<>();
        for (OrderItemRequest item : items) {
            if (!seenIds.add(item.productId())) {
                throw new BadRequestException("Duplicate product ID in order items: " + item.productId());
            }
        }
        return items.stream()
                .sorted(Comparator.comparing(OrderItemRequest::productId))
                .toList();
    }

    private Customer resolveActiveCustomerOrNull(Long customerId) {
        if (customerId == null) {
            return null;
        }
        Customer customer = customerRepository.findById(customerId)
                .orElseThrow(() -> new ResourceNotFoundException("Customer", "id", customerId));
        if (!Boolean.TRUE.equals(customer.getActive())) {
            throw new BadRequestException("Customer with id '" + customerId + "' is inactive");
        }
        return customer;
    }

    private void validateAllProductsExistAndActive(List<Long> sortedProductIds, Map<Long, Product> lockedProducts) {
        for (Long productId : sortedProductIds) {
            Product product = lockedProducts.get(productId);
            if (product == null) {
                throw new ResourceNotFoundException("Product", "id", productId);
            }
            if (!Boolean.TRUE.equals(product.getActive())) {
                throw new BadRequestException("Product '" + product.getSku() + "' is inactive");
            }
        }
    }

    private void validateStockAvailability(List<OrderItemRequest> sortedItems, Map<Long, Product> lockedProducts) {
        List<String> shortages = new ArrayList<>();
        for (OrderItemRequest item : sortedItems) {
            Product product = lockedProducts.get(item.productId());
            int available = product.getQuantity() != null ? product.getQuantity() : 0;
            if (available < item.quantity()) {
                shortages.add(String.format("%s (available: %d, requested: %d)",
                        product.getSku(), available, item.quantity()));
            }
        }
        if (!shortages.isEmpty()) {
            throw new InsufficientStockException(
                    "Insufficient stock for products: " + String.join(", ", shortages));
        }
    }

    private User findUser(String email) {
        return userRepository.findByEmailIgnoreCase(email)
                .orElseThrow(() -> new ResourceNotFoundException("User", "email", email));
    }

    private Order findOrderWithDetails(Long id) {
        return orderRepository.findWithDetailsById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Order", "id", id));
    }

    private void enforceOrderAccess(Order order, String callerEmail, boolean isAdmin) {
        if (!isAdmin && !order.getCreatedBy().getEmail().equalsIgnoreCase(callerEmail)) {
            throw new AccessDeniedException("You do not have permission to access this order");
        }
    }
}
