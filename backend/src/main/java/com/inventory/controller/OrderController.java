package com.inventory.controller;

import com.inventory.config.SecurityRoles;
import com.inventory.dto.CreateOrderRequest;
import com.inventory.dto.CreateOrderResult;
import com.inventory.dto.OrderResponse;
import com.inventory.dto.OrderSummaryResponse;
import com.inventory.dto.PageResponse;
import com.inventory.entity.OrderStatus;
import com.inventory.service.IdempotentOrderService;
import com.inventory.service.OrderService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springdoc.core.annotations.ParameterObject;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.web.PageableDefault;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/orders")
@PreAuthorize("hasAnyRole('ADMIN', 'EMPLOYEE')")
@RequiredArgsConstructor
@Tag(name = "Orders", description = "Order creation, tracking, completion, and cancellation")
public class OrderController {

    static final String IDEMPOTENT_REPLAYED_HEADER = "Idempotent-Replayed";

    private final OrderService orderService;
    private final IdempotentOrderService idempotentOrderService;

    @PostMapping
    @Operation(summary = "Create order", description = "Creates a PENDING order, reserves stock via InventoryService, and calculates totals server-side. "
            + "Send an Idempotency-Key header (for example a UUID) to make retries safe: a repeat with the same key and body "
            + "returns the original order with header Idempotent-Replayed: true; the same key with a different body returns 422.")
    public ResponseEntity<OrderResponse> createOrder(
            @Valid @RequestBody CreateOrderRequest request,
            @Parameter(description = "Optional client-generated key, unique per order attempt (max 100 chars)")
            @RequestHeader(value = IdempotentOrderService.IDEMPOTENCY_KEY_HEADER, required = false) String idempotencyKey,
            Authentication authentication) {
        CreateOrderResult result = idempotentOrderService.createOrder(request, authentication.getName(), idempotencyKey);
        ResponseEntity.BodyBuilder response = ResponseEntity.status(HttpStatus.CREATED);
        if (result.replayed()) {
            response.header(IDEMPOTENT_REPLAYED_HEADER, "true");
        }
        return response.body(result.order());
    }

    @GetMapping
    @Operation(summary = "List orders", description = "Lists orders with filtering and sorting. Employees see only orders they created; admins see all.")
    @PreAuthorize("hasAnyRole('ADMIN', 'EMPLOYEE', 'DEMO')")
    public ResponseEntity<PageResponse<OrderSummaryResponse>> listOrders(
            @RequestParam(required = false) OrderStatus status,
            @RequestParam(required = false) Long customerId,
            @RequestParam(required = false)
            @Parameter(description = "ISO date-time. Without a zone it means the store's business time.", schema = @Schema(type = "string", format = "date-time"))
            String dateFrom,
            @RequestParam(required = false)
            @Parameter(description = "ISO date-time. Without a zone it means the store's business time.", schema = @Schema(type = "string", format = "date-time"))
            String dateTo,
            @RequestParam(required = false) String search,
            @ParameterObject @PageableDefault(size = 20, sort = "createdAt", direction = Sort.Direction.DESC) Pageable pageable,
            Authentication authentication) {
        return ResponseEntity.ok(orderService.listOrders(
                status, customerId, dateFrom, dateTo, search,
                authentication.getName(), isAdmin(authentication), pageable));
    }

    @GetMapping("/{id}")
    @Operation(summary = "Get order by ID", description = "Returns full order details including item snapshots.")
    @PreAuthorize("hasAnyRole('ADMIN', 'EMPLOYEE', 'DEMO')")
    public ResponseEntity<OrderResponse> getOrderById(
            @PathVariable Long id,
            Authentication authentication) {
        return ResponseEntity.ok(orderService.getOrderById(id, authentication.getName(), isAdmin(authentication)));
    }

    @PatchMapping("/{id}/complete")
    @Operation(summary = "Complete order", description = "Transitions a PENDING order to COMPLETED.")
    public ResponseEntity<OrderResponse> completeOrder(
            @PathVariable Long id,
            Authentication authentication) {
        return ResponseEntity.ok(orderService.completeOrder(id, authentication.getName(), isAdmin(authentication)));
    }

    @PatchMapping("/{id}/cancel")
    @Operation(summary = "Cancel order", description = "Transitions a PENDING order to CANCELLED and restores stock via InventoryService.")
    public ResponseEntity<OrderResponse> cancelOrder(
            @PathVariable Long id,
            Authentication authentication) {
        return ResponseEntity.ok(orderService.cancelOrder(id, authentication.getName(), isAdmin(authentication)));
    }

    /** Admins and the read-only demo user see every order; employees see only their own. */
    private boolean isAdmin(Authentication authentication) {
        return SecurityRoles.canViewAllData(authentication);
    }
}
