package com.inventory.dto;

import java.math.BigDecimal;

public record OrderItemResponse(
        Long id,
        Long productId,
        String productNameSnapshot,
        String skuSnapshot,
        BigDecimal unitPrice,
        int quantity,
        BigDecimal lineTotal
) {
}
