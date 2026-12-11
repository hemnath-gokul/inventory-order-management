package com.inventory.dto;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public record ReceiveStockRequest(
        @Schema(example = "1")
        @NotNull(message = "Product ID is required")
        Long productId,

        @Schema(example = "25")
        @NotNull(message = "Quantity is required")
        @Min(value = 1, message = "Quantity must be at least 1")
        Integer quantity,

        @Schema(example = "Supplier restock delivery #PO-104")
        @Size(max = 255, message = "Reason must not exceed 255 characters")
        String reason
) {
}
