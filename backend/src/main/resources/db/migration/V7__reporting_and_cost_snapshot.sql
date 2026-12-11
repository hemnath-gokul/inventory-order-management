-- Capture historical product cost on order items so profit reports remain accurate
-- even if a product's cost_price is updated later.
ALTER TABLE order_items
    ADD COLUMN cost_price_snapshot DECIMAL(12, 2) NOT NULL DEFAULT 0.00;

-- Index 1: Composite index on orders(status, created_at).
-- Dashboard summary, sales time-series, top-products, and sales-by-category reports
-- filter by status = 'COMPLETED' within a created_at date window (plus PENDING count).
-- Putting status first enables a tight index range scan on COMPLETED orders only.
CREATE INDEX idx_orders_status_created_at ON orders (status, created_at);

-- Index 2: Composite index on order_items(order_id, product_id).
-- Aggregate reports join date-filtered COMPLETED orders into order_items on order_id
-- and group or join onward to products on product_id.
CREATE INDEX idx_order_items_order_product ON order_items (order_id, product_id);

-- Index 3: Composite index on products(active, quantity, reorder_level).
-- Dashboard counts (low-stock, out-of-stock), low-stock reports, and inventory valuation
-- filter on active = true and evaluate quantity against 0 and reorder_level.
CREATE INDEX idx_products_active_qty_reorder ON products (active, quantity, reorder_level);
