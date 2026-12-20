-- Idempotent order creation (Sprint 1, ADR-002).
-- A client sends an Idempotency-Key header with POST /api/orders. The key is stored on the order it
-- created, scoped to the user who sent it. The unique constraint is what makes two concurrent
-- requests with the same key safe: the second INSERT fails and the API replays the first order.
-- MySQL allows many NULLs in a UNIQUE index, so orders created without a key are unaffected.
ALTER TABLE orders
    ADD COLUMN idempotency_key VARCHAR(100) NULL,
    ADD COLUMN request_fingerprint VARCHAR(64) NULL,
    ADD CONSTRAINT uk_orders_created_by_idempotency_key UNIQUE (created_by, idempotency_key);
