package com.inventory.dto;

import com.fasterxml.jackson.databind.annotation.JsonSerialize;
import com.inventory.entity.PurchaseOrderStatus;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

public record PurchaseOrderResponse(
        Long id,
        String poNumber,
        Long supplierId,
        String supplierName,
        PurchaseOrderStatus status,
        LocalDate expectedDate,
        String notes,
        @JsonSerialize(using = AdminAmountSerializer.class) BigDecimal totalCost,
        Long createdById,
        @JsonSerialize(using = StaffEmailSerializer.class) String createdByEmail,
        List<PurchaseOrderItemResponse> items,
        LocalDateTime createdAt,
        LocalDateTime updatedAt
) {
}
