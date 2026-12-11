package com.inventory.entity;

public enum StockStatus {
    IN_STOCK,
    LOW,
    OUT_OF_STOCK;

    public static StockStatus from(int quantity, int reorderLevel) {
        if (quantity <= 0) {
            return OUT_OF_STOCK;
        }
        if (quantity <= reorderLevel) {
            return LOW;
        }
        return IN_STOCK;
    }
}
