package com.inventory.service;

import com.inventory.dto.NotificationResponse;
import com.inventory.dto.PageResponse;
import com.inventory.dto.UnreadCountResponse;
import com.inventory.entity.Notification;
import com.inventory.entity.NotificationType;
import com.inventory.entity.Product;
import com.inventory.exception.ResourceNotFoundException;
import com.inventory.repository.NotificationRepository;
import com.inventory.repository.ProductRepository;
import com.inventory.util.InventoryMapper;
import com.inventory.util.QueryUtils;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Set;

@Service
@RequiredArgsConstructor
public class NotificationService {

    private static final Set<String> ALLOWED_SORT_FIELDS = Set.of(
            "id", "type", "read", "createdAt");

    private final NotificationRepository notificationRepository;
    private final ProductRepository productRepository;
    private final InventoryMapper inventoryMapper;

    @Transactional
    public boolean createLowStockAlertIfNeeded(Product product) {
        if (Boolean.TRUE.equals(product.getLowStockAlerted())) {
            return false;
        }
        // Write the changed product first. When several requests change it at the same moment, the late ones
        // stop here with a version conflict (409) instead of all creating the same notice.
        productRepository.flush();
        if (notificationRepository.existsByProductIdAndTypeAndReadFalse(
                product.getId(), NotificationType.LOW_STOCK)) {
            product.setLowStockAlerted(true);
            return false;
        }

        int quantity = product.getQuantity() != null ? product.getQuantity() : 0;
        int reorderLevel = product.getReorderLevel() != null ? product.getReorderLevel() : 0;
        String message = String.format(
                "Low stock alert for %s (%s): %d remaining (reorder level: %d)",
                product.getName(), product.getSku(), quantity, reorderLevel);

        Notification notification = Notification.builder()
                .type(NotificationType.LOW_STOCK)
                .message(message)
                .product(product)
                .read(false)
                .build();

        notificationRepository.save(notification);
        product.setLowStockAlerted(true);
        return true;
    }

    @Transactional(readOnly = true)
    public PageResponse<NotificationResponse> list(boolean unreadOnly, Pageable pageable) {
        Pageable safePageable = QueryUtils.sanitizePageable(pageable, ALLOWED_SORT_FIELDS, "createdAt");
        Page<NotificationResponse> page = notificationRepository
                .findNotifications(unreadOnly, safePageable)
                .map(inventoryMapper::toNotificationResponse);
        return PageResponse.from(page);
    }

    @Transactional(readOnly = true)
    public UnreadCountResponse getUnreadCount() {
        return new UnreadCountResponse(notificationRepository.countByReadFalse());
    }

    @Transactional
    public NotificationResponse markAsRead(Long id) {
        Notification notification = notificationRepository.findWithProductById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Notification", "id", id));
        if (!Boolean.TRUE.equals(notification.getRead())) {
            notification.setRead(true);
            notification = notificationRepository.save(notification);
        }
        return inventoryMapper.toNotificationResponse(notification);
    }

    @Transactional
    public int markAllAsRead() {
        return notificationRepository.markAllAsRead();
    }

    @Transactional
    public int rebuildMissingAlerts() {
        List<Product> products = productRepository.findLowStockProductsNeedingAlert();
        int createdCount = 0;
        for (Product product : products) {
            if (createLowStockAlertIfNeeded(product)) {
                productRepository.save(product);
                createdCount++;
            }
        }
        return createdCount;
    }
}
