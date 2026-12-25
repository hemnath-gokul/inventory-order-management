package com.inventory.dto;

import java.math.BigDecimal;

/** {@code revenue} is what customers paid, so it includes {@code tax}. Net sales minus cost is the profit. */
public record SalesReportRowResponse(
        String period,
        long orderCount,
        BigDecimal revenue,
        BigDecimal averageOrderValue,
        BigDecimal cost,
        BigDecimal profit,
        BigDecimal netSales,
        BigDecimal tax
) {
}
