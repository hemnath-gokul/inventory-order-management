package com.inventory.dto;

import com.fasterxml.jackson.annotation.JsonInclude;

import java.math.BigDecimal;

@JsonInclude(JsonInclude.Include.NON_NULL)
public record DashboardSummaryResponse(
        BigDecimal todaySales,
        BigDecimal monthSales,
        long ordersToday,
        long pendingOrders,
        long lowStockCount,
        long outOfStockCount,
        BigDecimal todayCost,
        BigDecimal todayProfit,
        BigDecimal monthCost,
        BigDecimal monthProfit,
        BigDecimal totalInventoryValue
) {
}
