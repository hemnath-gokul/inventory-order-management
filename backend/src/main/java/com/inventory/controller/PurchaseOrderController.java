package com.inventory.controller;

import com.inventory.dto.CreatePurchaseOrderRequest;
import com.inventory.dto.PageResponse;
import com.inventory.dto.PurchaseOrderResponse;
import com.inventory.dto.PurchaseOrderSummaryResponse;
import com.inventory.dto.ReceivePurchaseOrderRequest;
import com.inventory.entity.PurchaseOrderStatus;
import com.inventory.service.PurchaseOrderService;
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
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/purchase-orders")
@RequiredArgsConstructor
@Tag(name = "Purchase Orders", description = "Supplier purchase order lifecycle and receiving")
public class PurchaseOrderController {

    private final PurchaseOrderService purchaseOrderService;

    @PostMapping
    @PreAuthorize("hasRole('ADMIN')")
    @Operation(summary = "Create purchase order", description = "Creates a DRAFT purchase order for a supplier (ADMIN only).")
    public ResponseEntity<PurchaseOrderResponse> create(
            @Valid @RequestBody CreatePurchaseOrderRequest request,
            Authentication authentication) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(purchaseOrderService.createPurchaseOrder(request, authentication.getName()));
    }

    @PatchMapping("/{id}/order")
    @PreAuthorize("hasRole('ADMIN')")
    @Operation(summary = "Submit purchase order", description = "Transitions a DRAFT purchase order to ORDERED (ADMIN only).")
    public ResponseEntity<PurchaseOrderResponse> submitOrder(@PathVariable Long id) {
        return ResponseEntity.ok(purchaseOrderService.submitPurchaseOrder(id));
    }

    @PatchMapping("/{id}/cancel")
    @PreAuthorize("hasRole('ADMIN')")
    @Operation(summary = "Cancel purchase order", description = "Cancels a DRAFT or ORDERED purchase order if no items have been received (ADMIN only).")
    public ResponseEntity<PurchaseOrderResponse> cancel(@PathVariable Long id) {
        return ResponseEntity.ok(purchaseOrderService.cancelPurchaseOrder(id));
    }

    @PostMapping("/{id}/receive")
    @PreAuthorize("hasAnyRole('ADMIN', 'EMPLOYEE')")
    @Operation(summary = "Receive purchase order items", description = "Receives full or partial quantities into inventory via InventoryService (ADMIN or EMPLOYEE).")
    public ResponseEntity<PurchaseOrderResponse> receive(
            @PathVariable Long id,
            @Valid @RequestBody ReceivePurchaseOrderRequest request,
            Authentication authentication) {
        return ResponseEntity.ok(purchaseOrderService.receivePurchaseOrder(id, request, authentication.getName()));
    }

    @GetMapping
    @PreAuthorize("hasAnyRole('ADMIN', 'EMPLOYEE', 'DEMO')")
    @Operation(summary = "List purchase orders", description = "Lists purchase orders with pagination, sorting, search, and status/supplier/date filters.")
    public ResponseEntity<PageResponse<PurchaseOrderSummaryResponse>> list(
            @RequestParam(required = false) PurchaseOrderStatus status,
            @RequestParam(required = false) Long supplierId,
            @RequestParam(required = false)
            @Parameter(description = "ISO date-time. Without a zone it means the store's business time.", schema = @Schema(type = "string", format = "date-time"))
            String dateFrom,
            @RequestParam(required = false)
            @Parameter(description = "ISO date-time. Without a zone it means the store's business time.", schema = @Schema(type = "string", format = "date-time"))
            String dateTo,
            @RequestParam(required = false) String search,
            @ParameterObject @PageableDefault(size = 20, sort = "createdAt", direction = Sort.Direction.DESC) Pageable pageable) {
        return ResponseEntity.ok(
                purchaseOrderService.listPurchaseOrders(status, supplierId, dateFrom, dateTo, search, pageable));
    }

    @GetMapping("/{id}")
    @PreAuthorize("hasAnyRole('ADMIN', 'EMPLOYEE', 'DEMO')")
    @Operation(summary = "Get purchase order by ID", description = "Returns full purchase order details including line items.")
    public ResponseEntity<PurchaseOrderResponse> getById(@PathVariable Long id) {
        return ResponseEntity.ok(purchaseOrderService.getPurchaseOrderById(id));
    }
}
