package com.inventory.dto;

import com.fasterxml.jackson.databind.annotation.JsonSerialize;
import com.inventory.entity.OrderStatus;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;

public record OrderResponse(
        Long id,
        String orderNumber,
        Long customerId,
        String customerName,
        OrderStatus status,
        BigDecimal subtotal,
        BigDecimal discount,
        BigDecimal tax,
        BigDecimal total,
        String notes,
        Long createdById,
        @JsonSerialize(using = StaffEmailSerializer.class) String createdByEmail,
        List<OrderItemResponse> items,
        LocalDateTime createdAt,
        LocalDateTime updatedAt
) {
}
