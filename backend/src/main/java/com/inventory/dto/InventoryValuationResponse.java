package com.inventory.dto;

import java.math.BigDecimal;

public record InventoryValuationResponse(
        Long productId,
        String sku,
        String name,
        String categoryName,
        int quantity,
        BigDecimal costPrice,
        BigDecimal unitPrice,
        BigDecimal totalCostValue,
        BigDecimal totalRetailValue
) {
}
