package com.inventory.dto;

import java.math.BigDecimal;

public record TopProductReportResponse(
        Long productId,
        String sku,
        String name,
        String categoryName,
        long unitsSold,
        BigDecimal revenue,
        BigDecimal cost,
        BigDecimal profit
) {
}
