package com.inventory.util;

import com.inventory.dto.CreateOrderRequest;
import com.inventory.dto.OrderItemRequest;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

class OrderRequestFingerprintTest {

    @Test
    void sameOrderWrittenDifferently_hasSameFingerprint() {
        CreateOrderRequest a = new CreateOrderRequest(7L,
                List.of(new OrderItemRequest(1L, 2), new OrderItemRequest(3L, 1)),
                new BigDecimal("10.00"), "  Deliver to bay B ");
        CreateOrderRequest b = new CreateOrderRequest(7L,
                List.of(new OrderItemRequest(3L, 1), new OrderItemRequest(1L, 2)),
                new BigDecimal("10"), "Deliver to bay B");

        assertThat(OrderRequestFingerprint.of(a)).isEqualTo(OrderRequestFingerprint.of(b)).hasSize(64);
    }

    @Test
    void differentQuantity_changesFingerprint() {
        CreateOrderRequest a = new CreateOrderRequest(null, List.of(new OrderItemRequest(1L, 2)), null, null);
        CreateOrderRequest b = new CreateOrderRequest(null, List.of(new OrderItemRequest(1L, 3)), null, null);

        assertThat(OrderRequestFingerprint.of(a)).isNotEqualTo(OrderRequestFingerprint.of(b));
    }

    @Test
    void missingDiscountEqualsZeroDiscount() {
        CreateOrderRequest a = new CreateOrderRequest(null, List.of(new OrderItemRequest(1L, 2)), null, null);
        CreateOrderRequest b = new CreateOrderRequest(null, List.of(new OrderItemRequest(1L, 2)), BigDecimal.ZERO, "");

        assertThat(OrderRequestFingerprint.of(a)).isEqualTo(OrderRequestFingerprint.of(b));
    }
}
