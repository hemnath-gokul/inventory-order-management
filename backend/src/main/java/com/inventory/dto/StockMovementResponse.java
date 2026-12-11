package com.inventory.dto;

import com.inventory.entity.MovementType;

import java.time.LocalDateTime;

public record StockMovementResponse(
        Long id,
        Long productId,
        String sku,
        String productName,
        MovementType type,
        int quantity,
        int quantityBefore,
        int quantityAfter,
        String reason,
        String referenceType,
        Long referenceId,
        Long createdById,
        String createdByEmail,
        LocalDateTime createdAt
) {
}
