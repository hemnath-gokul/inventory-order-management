package com.inventory.dto;

import com.inventory.entity.PurchaseOrderStatus;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;

public record PurchaseOrderSummaryResponse(
        Long id,
        String poNumber,
        Long supplierId,
        String supplierName,
        PurchaseOrderStatus status,
        LocalDate expectedDate,
        int itemCount,
        BigDecimal totalCost,
        String createdByEmail,
        LocalDateTime createdAt
) {
}
