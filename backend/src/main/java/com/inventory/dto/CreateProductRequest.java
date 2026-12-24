package com.inventory.dto;

import com.inventory.util.StorageLimits;
import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;

public record CreateProductRequest(
        @Schema(example = "ELEC-KB-001")
        @NotBlank(message = "SKU is required")
        @Pattern(
                regexp = "^[A-Za-z0-9][A-Za-z0-9_-]{1,63}$",
                message = "SKU must be 2-64 characters, start with a letter or digit, and contain only letters, digits, hyphens, or underscores"
        )
        String sku,

        @Schema(example = "Mechanical Keyboard")
        @NotBlank(message = "Product name is required")
        @Size(max = 150, message = "Product name must not exceed 150 characters")
        String name,

        @Schema(example = "Hot-swappable 75% wireless mechanical keyboard")
        @Size(max = 1000, message = "Description must not exceed 1000 characters")
        String description,

        @Schema(example = "1")
        @NotNull(message = "Category ID is required")
        Long categoryId,

        @Schema(example = "1")
        Long supplierId,

        @Schema(example = "129.99")
        @NotNull(message = "Unit price is required")
        @DecimalMin(value = "0.00", message = "Unit price must be greater than or equal to 0")
        @Digits(integer = 10, fraction = 2, message = "Unit price must have at most 10 integer digits and 2 decimal places")
        @DecimalMax(value = StorageLimits.MAX_AMOUNT, message = "Unit price must not be more than " + StorageLimits.MAX_AMOUNT)
        BigDecimal unitPrice,

        @Schema(example = "74.50")
        @DecimalMin(value = "0.00", message = "Cost price must be greater than or equal to 0")
        @Digits(integer = 10, fraction = 2, message = "Cost price must have at most 10 integer digits and 2 decimal places")
        @DecimalMax(value = StorageLimits.MAX_AMOUNT, message = "Cost price must not be more than " + StorageLimits.MAX_AMOUNT)
        BigDecimal costPrice,

        @Schema(example = "25")
        @Min(value = 0, message = "Initial quantity must be greater than or equal to 0")
        Integer quantity,

        @Schema(example = "10")
        @Min(value = 0, message = "Reorder level must be greater than or equal to 0")
        Integer reorderLevel
) {
}
