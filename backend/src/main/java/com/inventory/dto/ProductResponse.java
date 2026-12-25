package com.inventory.dto;

import com.fasterxml.jackson.databind.annotation.JsonSerialize;

import java.math.BigDecimal;
import java.time.LocalDateTime;

public record ProductResponse(
        Long id,
        String sku,
        String name,
        String description,
        Long categoryId,
        String categoryName,
        Long supplierId,
        String supplierName,
        BigDecimal unitPrice,
        @JsonSerialize(using = AdminAmountSerializer.class) BigDecimal costPrice,
        int quantity,
        int reorderLevel,
        boolean lowStock,
        boolean active,
        Long version,
        LocalDateTime createdAt,
        LocalDateTime updatedAt
) {
}
