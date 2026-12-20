package com.inventory.dto;

import com.inventory.entity.StockStatus;

public record InventoryItemResponse(
        Long productId,
        String sku,
        String name,
        Long categoryId,
        String categoryName,
        int quantity,
        int reorderLevel,
        StockStatus status,
        Long version
) {
}
