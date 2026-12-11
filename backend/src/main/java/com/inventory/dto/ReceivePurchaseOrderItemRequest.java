package com.inventory.dto;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;

public record ReceivePurchaseOrderItemRequest(
        @Schema(example = "1")
        @NotNull(message = "Product ID is required")
        Long productId,

        @Schema(example = "10")
        @NotNull(message = "Quantity is required")
        @Min(value = 1, message = "Received quantity must be at least 1")
        Integer quantity
) {
}
