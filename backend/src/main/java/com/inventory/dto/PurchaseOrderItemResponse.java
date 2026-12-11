package com.inventory.dto;

import java.math.BigDecimal;

public record PurchaseOrderItemResponse(
        Long id,
        Long productId,
        String sku,
        String productName,
        int quantityOrdered,
        int quantityReceived,
        int remainingQuantity,
        BigDecimal unitCost,
        BigDecimal lineTotal
) {
}
