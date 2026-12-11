ALTER TABLE products
    ADD COLUMN low_stock_alerted BOOLEAN NOT NULL DEFAULT FALSE;

CREATE TABLE stock_movements (
    id BIGINT NOT NULL AUTO_INCREMENT,
    product_id BIGINT NOT NULL,
    type VARCHAR(20) NOT NULL,
    quantity INT NOT NULL,
    quantity_before INT NOT NULL,
    quantity_after INT NOT NULL,
    reason VARCHAR(255),
    reference_type VARCHAR(50),
    reference_id BIGINT,
    created_by BIGINT NOT NULL,
    created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    CONSTRAINT pk_stock_movements PRIMARY KEY (id),
    CONSTRAINT fk_stock_movements_product FOREIGN KEY (product_id) REFERENCES products (id),
    CONSTRAINT fk_stock_movements_created_by FOREIGN KEY (created_by) REFERENCES users (id)
);

CREATE INDEX idx_stock_movements_product_created ON stock_movements (product_id, created_at);

CREATE TABLE notifications (
    id BIGINT NOT NULL AUTO_INCREMENT,
    type VARCHAR(30) NOT NULL,
    message VARCHAR(500) NOT NULL,
    product_id BIGINT NOT NULL,
    `read` BOOLEAN NOT NULL DEFAULT FALSE,
    unread_product_id BIGINT GENERATED ALWAYS AS (IF(`read` = 0, product_id, NULL)) VIRTUAL,
    created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    CONSTRAINT pk_notifications PRIMARY KEY (id),
    CONSTRAINT fk_notifications_product FOREIGN KEY (product_id) REFERENCES products (id),
    CONSTRAINT uk_notifications_unread_product UNIQUE (type, unread_product_id)
);

CREATE INDEX idx_notifications_read_created ON notifications (`read`, created_at);
