package com.inventory.dto;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.time.LocalDate;
import java.util.List;

public record CreatePurchaseOrderRequest(
        @Schema(example = "1")
        @NotNull(message = "Supplier ID is required")
        Long supplierId,

        @Schema(example = "2026-12-20")
        LocalDate expectedDate,

        @Schema(example = "Monthly replenishment PO")
        @Size(max = 500, message = "Notes must not exceed 500 characters")
        String notes,

        @NotEmpty(message = "Purchase order must contain at least one item")
        @Valid
        List<@NotNull(message = "Item must not be empty") CreatePurchaseOrderItemRequest> items
) {
}
