package com.inventory.dto;

import com.fasterxml.jackson.databind.annotation.JsonSerialize;

import java.math.BigDecimal;

public record ReorderSuggestionResponse(
        Long productId,
        String sku,
        String name,
        Long categoryId,
        String categoryName,
        int currentQuantity,
        int reorderLevel,
        int suggestedOrderQuantity,
        @JsonSerialize(using = AdminAmountSerializer.class) BigDecimal costPrice
) {
}
