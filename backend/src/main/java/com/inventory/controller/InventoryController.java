package com.inventory.controller;

import com.inventory.dto.AdjustStockRequest;
import com.inventory.dto.InventoryItemResponse;
import com.inventory.dto.PageResponse;
import com.inventory.dto.ReceiveStockRequest;
import com.inventory.dto.StockMovementResponse;
import com.inventory.entity.MovementType;
import com.inventory.entity.StockStatus;
import com.inventory.service.InventoryService;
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
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/inventory")
@RequiredArgsConstructor
@Tag(name = "Inventory", description = "Stock tracking, adjustments, and movement history")
public class InventoryController {

    private final InventoryService inventoryService;

    @PostMapping("/receive")
    @PreAuthorize("hasAnyRole('ADMIN', 'EMPLOYEE')")
    @Operation(summary = "Receive stock", description = "Adds incoming stock for a product and records an IN movement.")
    public ResponseEntity<StockMovementResponse> receiveStock(
            @Valid @RequestBody ReceiveStockRequest request,
            Authentication authentication) {
        return ResponseEntity.ok(inventoryService.receiveStock(
                request.productId(),
                request.quantity(),
                request.reason(),
                authentication.getName()));
    }

    @PostMapping("/adjust")
    @PreAuthorize("hasRole('ADMIN')")
    @Operation(summary = "Adjust stock", description = "Adjusts stock by target quantity or signed delta with a required reason (ADMIN only).")
    public ResponseEntity<StockMovementResponse> adjustStock(
            @Valid @RequestBody AdjustStockRequest request,
            Authentication authentication) {
        return ResponseEntity.ok(inventoryService.adjustStock(
                request.productId(),
                request.newQuantity(),
                request.delta(),
                request.reason(),
                request.expectedVersion(),
                authentication.getName()));
    }

    @GetMapping
    @PreAuthorize("hasAnyRole('ADMIN', 'EMPLOYEE', 'DEMO')")
    @Operation(summary = "List inventory overview", description = "Returns paged stock levels with status, category filter, search, and sorting.")
    public ResponseEntity<PageResponse<InventoryItemResponse>> listInventory(
            @RequestParam(required = false) String search,
            @RequestParam(required = false) Long categoryId,
            @RequestParam(required = false) StockStatus status,
            @ParameterObject @PageableDefault(size = 20, sort = "name") Pageable pageable) {
        return ResponseEntity.ok(inventoryService.listInventory(search, categoryId, status, pageable));
    }

    @GetMapping("/{productId}/movements")
    @PreAuthorize("hasAnyRole('ADMIN', 'EMPLOYEE', 'DEMO')")
    @Operation(summary = "List product stock movements", description = "Returns paged stock movement history for a product filtered by type and date range.")
    public ResponseEntity<PageResponse<StockMovementResponse>> listMovements(
            @PathVariable Long productId,
            @RequestParam(required = false) MovementType type,
            @RequestParam(required = false)
            @Parameter(description = "ISO date-time. Without a zone it means the store's business time.", schema = @Schema(type = "string", format = "date-time"))
            String from,
            @RequestParam(required = false)
            @Parameter(description = "ISO date-time. Without a zone it means the store's business time.", schema = @Schema(type = "string", format = "date-time"))
            String to,
            @ParameterObject @PageableDefault(size = 20, sort = "createdAt", direction = Sort.Direction.DESC) Pageable pageable) {
        return ResponseEntity.ok(inventoryService.listMovements(productId, type, from, to, pageable));
    }
}
