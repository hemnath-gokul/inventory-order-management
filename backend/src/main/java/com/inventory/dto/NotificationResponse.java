package com.inventory.dto;

import com.inventory.entity.NotificationType;

import java.time.LocalDateTime;

public record NotificationResponse(
        Long id,
        NotificationType type,
        String message,
        Long productId,
        String sku,
        String productName,
        boolean read,
        LocalDateTime createdAt
) {
}
