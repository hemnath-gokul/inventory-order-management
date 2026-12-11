package com.inventory.service;

import com.inventory.dto.InventoryItemResponse;
import com.inventory.dto.PageResponse;
import com.inventory.dto.StockMovementResponse;
import com.inventory.entity.MovementType;
import com.inventory.entity.Product;
import com.inventory.entity.StockMovement;
import com.inventory.entity.StockStatus;
import com.inventory.entity.User;
import com.inventory.exception.BadRequestException;
import com.inventory.exception.InsufficientStockException;
import com.inventory.exception.ResourceNotFoundException;
import com.inventory.repository.ProductRepository;
import com.inventory.repository.StockMovementRepository;
import com.inventory.repository.UserRepository;
import com.inventory.util.InventoryMapper;
import com.inventory.util.QueryUtils;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;

@Service
@RequiredArgsConstructor
public class InventoryService {

    private static final String DEFAULT_MANUAL_REF = "MANUAL";

    private final ProductRepository productRepository;
    private final StockMovementRepository stockMovementRepository;
    private final UserRepository userRepository;
    private final NotificationService notificationService;
    private final InventoryMapper inventoryMapper;

    @Transactional
    public StockMovementResponse receiveStock(Long productId, int quantity, String reason, String actingUserEmail) {
        return receiveStock(productId, quantity, reason, DEFAULT_MANUAL_REF, null, actingUserEmail);
    }

    @Transactional
    public StockMovementResponse receiveStock(
            Long productId,
            int quantity,
            String reason,
            String referenceType,
            Long referenceId,
            String actingUserEmail) {
        if (quantity <= 0) {
            throw new BadRequestException("Receive quantity must be positive");
        }
        String resolvedRefType = QueryUtils.trimToNull(referenceType);
        String finalRefType = resolvedRefType != null ? resolvedRefType : DEFAULT_MANUAL_REF;

        // Order cancellations must restore stock even if the product was later soft-deleted.
        Product product = "ORDER".equals(finalRefType)
                ? findProductById(productId)
                : findActiveProduct(productId);
        User actor = findUserByEmail(actingUserEmail);
        int before = currentQuantity(product);
        int after = before + quantity;

        return applyQuantityChange(
                product, MovementType.IN, quantity, before, after,
                QueryUtils.trimToNull(reason), finalRefType, referenceId, actor);
    }

    @Transactional
    public StockMovementResponse adjustStock(
            Long productId,
            Integer newQuantity,
            Integer delta,
            String reason,
            String actingUserEmail) {
        String trimmedReason = QueryUtils.trimToNull(reason);
        if (trimmedReason == null) {
            throw new BadRequestException("Reason is required for stock adjustments");
        }
        if ((newQuantity == null) == (delta == null)) {
            throw new BadRequestException("Provide either newQuantity or delta, not both");
        }

        Product product = findActiveProduct(productId);
        User actor = findUserByEmail(actingUserEmail);
        int before = currentQuantity(product);
        int after = newQuantity != null ? newQuantity : before + delta;

        if (after < 0) {
            throw new InsufficientStockException(
                    "Adjustment would result in negative stock for product '" + product.getSku() + "'");
        }
        if (after == before) {
            throw new BadRequestException("Adjusted quantity matches current stock quantity");
        }

        int movementQty = Math.abs(after - before);
        return applyQuantityChange(
                product, MovementType.ADJUSTMENT, movementQty, before, after,
                trimmedReason, DEFAULT_MANUAL_REF, null, actor);
    }

    @Transactional
    public StockMovementResponse removeStock(
            Long productId,
            int quantity,
            String reason,
            String referenceType,
            Long referenceId,
            String actingUserEmail) {
        if (quantity <= 0) {
            throw new BadRequestException("Removal quantity must be positive");
        }
        Product product = findActiveProduct(productId);
        User actor = findUserByEmail(actingUserEmail);
        int before = currentQuantity(product);

        if (before < quantity) {
            throw new InsufficientStockException(
                    String.format("Insufficient stock for product '%s'. Available: %d, requested: %d",
                            product.getSku(), before, quantity));
        }

        int after = before - quantity;
        String resolvedRefType = QueryUtils.trimToNull(referenceType);
        return applyQuantityChange(
                product, MovementType.OUT, quantity, before, after,
                QueryUtils.trimToNull(reason),
                resolvedRefType != null ? resolvedRefType : DEFAULT_MANUAL_REF,
                referenceId,
                actor);
    }

    @Transactional(readOnly = true)
    public PageResponse<InventoryItemResponse> listInventory(
            String search,
            Long categoryId,
            StockStatus status,
            Pageable pageable) {
        String statusFilter = status != null ? status.name() : null;
        Page<InventoryItemResponse> page = productRepository
                .searchInventory(
                        QueryUtils.trimToNull(search),
                        categoryId,
                        statusFilter,
                        QueryUtils.capPageSize(pageable))
                .map(inventoryMapper::toInventoryItemResponse);
        return PageResponse.from(page);
    }

    @Transactional(readOnly = true)
    public PageResponse<StockMovementResponse> listMovements(
            Long productId,
            MovementType type,
            LocalDateTime from,
            LocalDateTime to,
            Pageable pageable) {
        if (!productRepository.existsById(productId)) {
            throw new ResourceNotFoundException("Product", "id", productId);
        }
        Page<StockMovementResponse> page = stockMovementRepository
                .findMovements(productId, type, from, to, QueryUtils.capPageSize(pageable))
                .map(inventoryMapper::toStockMovementResponse);
        return PageResponse.from(page);
    }

    private StockMovementResponse applyQuantityChange(
            Product product,
            MovementType type,
            int movementQty,
            int quantityBefore,
            int quantityAfter,
            String reason,
            String referenceType,
            Long referenceId,
            User actor) {
        product.applyStockQuantity(quantityAfter);

        int reorderLevel = product.getReorderLevel() != null ? product.getReorderLevel() : 0;
        if (quantityAfter > reorderLevel) {
            product.setLowStockAlerted(false);
        } else if (quantityAfter < quantityBefore) {
            notificationService.createLowStockAlertIfNeeded(product);
        }

        // Flush immediately so @Version conflicts surface before recording the movement.
        Product savedProduct = productRepository.saveAndFlush(product);

        StockMovement movement = StockMovement.builder()
                .product(savedProduct)
                .type(type)
                .quantity(movementQty)
                .quantityBefore(quantityBefore)
                .quantityAfter(quantityAfter)
                .reason(reason)
                .referenceType(referenceType)
                .referenceId(referenceId)
                .createdBy(actor)
                .build();

        return inventoryMapper.toStockMovementResponse(stockMovementRepository.save(movement));
    }

    private Product findProductById(Long productId) {
        return productRepository.findWithDetailsById(productId)
                .orElseThrow(() -> new ResourceNotFoundException("Product", "id", productId));
    }

    private Product findActiveProduct(Long productId) {
        Product product = findProductById(productId);
        if (!Boolean.TRUE.equals(product.getActive())) {
            throw new BadRequestException("Product with id '" + productId + "' is inactive");
        }
        return product;
    }

    private User findUserByEmail(String email) {
        return userRepository.findByEmailIgnoreCase(email)
                .orElseThrow(() -> new ResourceNotFoundException("User", "email", email));
    }

    private int currentQuantity(Product product) {
        return product.getQuantity() != null ? product.getQuantity() : 0;
    }
}
