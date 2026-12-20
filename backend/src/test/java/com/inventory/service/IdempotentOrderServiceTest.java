package com.inventory.service;

import com.inventory.dto.CreateOrderRequest;
import com.inventory.dto.CreateOrderResult;
import com.inventory.dto.OrderItemRequest;
import com.inventory.dto.OrderResponse;
import com.inventory.exception.BadRequestException;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.dao.DataIntegrityViolationException;

import java.sql.SQLIntegrityConstraintViolationException;
import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class IdempotentOrderServiceTest {

    private static final String USER = "clerk@inventory.local";
    private static final CreateOrderRequest REQUEST =
            new CreateOrderRequest(null, List.of(new OrderItemRequest(1L, 2)), null, null);

    @Mock
    private OrderService orderService;

    @InjectMocks
    private IdempotentOrderService idempotentOrderService;

    @Test
    void withoutKey_createsOrderNormally() {
        OrderResponse order = mock(OrderResponse.class);
        when(orderService.createOrder(REQUEST, USER)).thenReturn(order);

        CreateOrderResult result = idempotentOrderService.createOrder(REQUEST, USER, null);

        assertThat(result.order()).isSameAs(order);
        assertThat(result.replayed()).isFalse();
        verify(orderService, never()).findOrderByIdempotencyKey(anyString(), anyString(), anyString());
    }

    @Test
    void knownKey_replaysExistingOrderWithoutCreating() {
        OrderResponse order = mock(OrderResponse.class);
        when(orderService.findOrderByIdempotencyKey(eq(USER), eq("key-1"), anyString()))
                .thenReturn(Optional.of(order));

        CreateOrderResult result = idempotentOrderService.createOrder(REQUEST, USER, "  key-1 ");

        assertThat(result.order()).isSameAs(order);
        assertThat(result.replayed()).isTrue();
        verify(orderService, never()).createOrder(any(), anyString(), anyString(), anyString());
    }

    @Test
    void concurrentDuplicateOnInsert_replaysTheWinningOrder() {
        OrderResponse winner = mock(OrderResponse.class);
        when(orderService.findOrderByIdempotencyKey(eq(USER), eq("key-2"), anyString()))
                .thenReturn(Optional.empty())
                .thenReturn(Optional.of(winner));
        when(orderService.createOrder(eq(REQUEST), eq(USER), eq("key-2"), anyString()))
                .thenThrow(new DataIntegrityViolationException("could not execute statement",
                        new SQLIntegrityConstraintViolationException(
                                "Duplicate entry '3-key-2' for key 'orders.uk_orders_created_by_idempotency_key'")));

        CreateOrderResult result = idempotentOrderService.createOrder(REQUEST, USER, "key-2");

        assertThat(result.order()).isSameAs(winner);
        assertThat(result.replayed()).isTrue();
    }

    @Test
    void otherIntegrityViolation_isNotSwallowed() {
        when(orderService.findOrderByIdempotencyKey(eq(USER), eq("key-3"), anyString()))
                .thenReturn(Optional.empty());
        DataIntegrityViolationException other = new DataIntegrityViolationException("boom",
                new SQLIntegrityConstraintViolationException("Duplicate entry for key 'uk_orders_order_number'"));
        when(orderService.createOrder(eq(REQUEST), eq(USER), eq("key-3"), anyString())).thenThrow(other);

        assertThatThrownBy(() -> idempotentOrderService.createOrder(REQUEST, USER, "key-3")).isSameAs(other);
    }

    @Test
    void invalidKey_isRejectedBeforeTouchingTheDatabase() {
        assertThatThrownBy(() -> idempotentOrderService.createOrder(REQUEST, USER, "has spaces"))
                .isInstanceOf(BadRequestException.class);
        assertThatThrownBy(() -> idempotentOrderService.createOrder(REQUEST, USER, "x".repeat(101)))
                .isInstanceOf(BadRequestException.class);
        assertThatThrownBy(() -> idempotentOrderService.createOrder(REQUEST, USER, "   "))
                .isInstanceOf(BadRequestException.class);
        verifyNoInteractions(orderService);
    }
}
