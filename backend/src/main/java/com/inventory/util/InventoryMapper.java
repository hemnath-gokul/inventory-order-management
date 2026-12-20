package com.inventory.util;

import com.inventory.dto.InventoryItemResponse;
import com.inventory.dto.NotificationResponse;
import com.inventory.dto.StockMovementResponse;
import com.inventory.entity.Category;
import com.inventory.entity.Notification;
import com.inventory.entity.Product;
import com.inventory.entity.StockMovement;
import com.inventory.entity.StockStatus;
import com.inventory.entity.User;
import org.springframework.stereotype.Component;

@Component
public class InventoryMapper {

    public InventoryItemResponse toInventoryItemResponse(Product product) {
        Category category = product.getCategory();
        int quantity = product.getQuantity() != null ? product.getQuantity() : 0;
        int reorderLevel = product.getReorderLevel() != null ? product.getReorderLevel() : 0;

        return new InventoryItemResponse(
                product.getId(),
                product.getSku(),
                product.getName(),
                category.getId(),
                category.getName(),
                quantity,
                reorderLevel,
                StockStatus.from(quantity, reorderLevel),
                product.getVersion());
    }

    public StockMovementResponse toStockMovementResponse(StockMovement movement) {
        Product product = movement.getProduct();
        User createdBy = movement.getCreatedBy();

        return new StockMovementResponse(
                movement.getId(),
                product.getId(),
                product.getSku(),
                product.getName(),
                movement.getType(),
                movement.getQuantity(),
                movement.getQuantityBefore(),
                movement.getQuantityAfter(),
                movement.getReason(),
                movement.getReferenceType(),
                movement.getReferenceId(),
                createdBy.getId(),
                createdBy.getEmail(),
                movement.getCreatedAt());
    }

    public NotificationResponse toNotificationResponse(Notification notification) {
        Product product = notification.getProduct();
        return new NotificationResponse(
                notification.getId(),
                notification.getType(),
                notification.getMessage(),
                product.getId(),
                product.getSku(),
                product.getName(),
                Boolean.TRUE.equals(notification.getRead()),
                notification.getCreatedAt());
    }
}
