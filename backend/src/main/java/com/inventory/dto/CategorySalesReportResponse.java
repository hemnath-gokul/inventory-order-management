package com.inventory.dto;

import java.math.BigDecimal;

public record CategorySalesReportResponse(
        Long categoryId,
        String categoryName,
        long unitsSold,
        long orderCount,
        BigDecimal revenue,
        BigDecimal cost,
        BigDecimal profit
) {
}
