package com.inventory.dto;

import java.math.BigDecimal;

/** {@code revenue} is before the discount of the orders, {@code netSales} after it. Both are without tax. */
public record TopProductReportResponse(
        Long productId,
        String sku,
        String name,
        String categoryName,
        long unitsSold,
        BigDecimal revenue,
        BigDecimal cost,
        BigDecimal profit,
        BigDecimal netSales
) {
}
