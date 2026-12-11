package com.inventory.dto;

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
        BigDecimal costPrice
) {
}
