-- DATA-001: the creator of an order is checked by the database again.
-- Since MySQL 9.6 the foreign key on created_by is not checked when the first index that starts with it
-- has a second column that is empty. That was (created_by, idempotency_key), and most orders made by hand
-- have no key. The rule stays the same: one order for each user and key. Only the order of the columns
-- changes, and the foreign key gets an index of its own. The name stays, because the server recognises a
-- repeated order by it.
ALTER TABLE orders
    DROP INDEX uk_orders_created_by_idempotency_key,
    ADD CONSTRAINT uk_orders_created_by_idempotency_key UNIQUE (idempotency_key, created_by),
    ADD INDEX idx_orders_created_by (created_by);
