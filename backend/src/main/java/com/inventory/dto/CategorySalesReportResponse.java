package com.inventory.dto;

import java.math.BigDecimal;

/** {@code revenue} is before the discount of the orders, {@code netSales} after it. Both are without tax. */
public record CategorySalesReportResponse(
        Long categoryId,
        String categoryName,
        long unitsSold,
        long orderCount,
        BigDecimal revenue,
        BigDecimal cost,
        BigDecimal profit,
        BigDecimal netSales
) {
}
