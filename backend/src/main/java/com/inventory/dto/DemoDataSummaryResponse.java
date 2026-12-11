package com.inventory.dto;

public record DemoDataSummaryResponse(
        int categories,
        int suppliers,
        int products,
        int customers,
        int orders,
        int purchaseOrders
) {
}
