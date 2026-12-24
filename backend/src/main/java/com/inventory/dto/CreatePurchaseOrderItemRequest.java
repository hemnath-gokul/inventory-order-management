package com.inventory.dto;

import com.inventory.util.StorageLimits;
import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;

import java.math.BigDecimal;

public record CreatePurchaseOrderItemRequest(
        @Schema(example = "1")
        @NotNull(message = "Product ID is required")
        Long productId,

        @Schema(example = "20")
        @NotNull(message = "Quantity ordered is required")
        @Min(value = 1, message = "Quantity ordered must be at least 1")
        Integer quantityOrdered,

        @Schema(example = "72.50")
        @NotNull(message = "Unit cost is required")
        @DecimalMin(value = "0.00", message = "Unit cost must be greater than or equal to 0")
        @Digits(integer = 10, fraction = 2, message = "Unit cost must have at most 10 integer digits and 2 decimal places")
        @DecimalMax(value = StorageLimits.MAX_AMOUNT, message = "Unit cost must not be more than " + StorageLimits.MAX_AMOUNT)
        BigDecimal unitCost
) {
}
