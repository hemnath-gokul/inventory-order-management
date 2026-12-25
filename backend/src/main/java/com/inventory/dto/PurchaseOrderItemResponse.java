package com.inventory.dto;

import com.fasterxml.jackson.databind.annotation.JsonSerialize;

import java.math.BigDecimal;

public record PurchaseOrderItemResponse(
        Long id,
        Long productId,
        String sku,
        String productName,
        int quantityOrdered,
        int quantityReceived,
        int remainingQuantity,
        @JsonSerialize(using = AdminAmountSerializer.class) BigDecimal unitCost,
        @JsonSerialize(using = AdminAmountSerializer.class) BigDecimal lineTotal
) {
}
