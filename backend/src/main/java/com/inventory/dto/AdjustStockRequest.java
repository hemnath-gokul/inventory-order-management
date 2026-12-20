package com.inventory.dto;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public record AdjustStockRequest(
        @Schema(example = "1")
        @NotNull(message = "Product ID is required")
        Long productId,

        @Schema(example = "18", description = "Target absolute stock quantity (provide either newQuantity or delta, not both)")
        @Min(value = 0, message = "New quantity must be greater than or equal to 0")
        Integer newQuantity,

        @Schema(example = "-2", description = "Signed stock delta (provide either newQuantity or delta, not both)")
        Integer delta,

        @Schema(example = "Cycle count shrinkage adjustment")
        @NotBlank(message = "Reason is required for stock adjustments")
        @Size(max = 255, message = "Reason must not exceed 255 characters")
        String reason,

        @Schema(example = "7", description = "Optional. The product version the client last read (from the inventory list). "
                + "If stock changed since, the adjustment is rejected with 409 Conflict so a stale count is not applied.")
        @Min(value = 0, message = "Expected version must be greater than or equal to 0")
        Long expectedVersion
) {

    /** Request without a version check, kept for callers that do not send expectedVersion. */
    public AdjustStockRequest(Long productId, Integer newQuantity, Integer delta, String reason) {
        this(productId, newQuantity, delta, reason, null);
    }
}
