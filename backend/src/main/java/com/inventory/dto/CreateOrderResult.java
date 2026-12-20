package com.inventory.dto;

/**
 * Result of an idempotent create-order call.
 *
 * @param order    the order that the request created, or the original order when replayed
 * @param replayed true when an earlier request with the same Idempotency-Key already created the order
 */
public record CreateOrderResult(OrderResponse order, boolean replayed) {
}
