package com.inventory.dto;

import com.inventory.entity.OrderStatus;
import tools.jackson.databind.annotation.JsonSerialize;

import java.math.BigDecimal;
import java.time.LocalDateTime;

public record OrderSummaryResponse(
        Long id,
        String orderNumber,
        Long customerId,
        String customerName,
        OrderStatus status,
        BigDecimal subtotal,
        BigDecimal discount,
        BigDecimal tax,
        BigDecimal total,
        @JsonSerialize(using = StaffEmailSerializer.class) String createdByEmail,
        LocalDateTime createdAt
) {
}
