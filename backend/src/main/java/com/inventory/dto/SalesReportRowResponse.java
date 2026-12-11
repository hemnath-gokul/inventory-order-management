package com.inventory.dto;

import java.math.BigDecimal;

public record SalesReportRowResponse(
        String period,
        long orderCount,
        BigDecimal revenue,
        BigDecimal averageOrderValue,
        BigDecimal cost,
        BigDecimal profit
) {
}
