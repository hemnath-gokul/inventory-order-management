package com.inventory.exception;

/**
 * Thrown when a client reuses an Idempotency-Key with a request body that differs from the
 * request that first used the key. Mapped to HTTP 422, as the IETF Idempotency-Key draft suggests.
 */
public class IdempotencyKeyReuseException extends RuntimeException {

    public IdempotencyKeyReuseException(String message) {
        super(message);
    }
}
