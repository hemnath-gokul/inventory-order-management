package com.inventory.dto;

import com.inventory.util.StorageLimits;
import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;
import java.util.List;

public record CreateOrderRequest(
        @Schema(example = "1", description = "Optional customer ID (null for walk-in orders)")
        Long customerId,

        @NotEmpty(message = "Order must contain at least one item")
        @Valid
        List<@NotNull(message = "Item must not be empty") OrderItemRequest> items,

        @Schema(example = "10.00")
        @DecimalMin(value = "0.00", message = "Discount must be greater than or equal to 0")
        @Digits(integer = 10, fraction = 2, message = "Discount must have at most 10 integer digits and 2 decimal places")
        @DecimalMax(value = StorageLimits.MAX_AMOUNT, message = "Discount must not be more than " + StorageLimits.MAX_AMOUNT)
        BigDecimal discount,

        @Schema(example = "Deliver to loading bay B")
        @Size(max = 500, message = "Notes must not exceed 500 characters")
        String notes
) {
}
