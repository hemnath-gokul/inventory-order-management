package com.inventory.dto;

import com.inventory.entity.StockStatus;

public record LowStockReportResponse(
        Long productId,
        String sku,
        String name,
        String categoryName,
        String supplierName,
        int quantity,
        int reorderLevel,
        StockStatus status
) {
}
