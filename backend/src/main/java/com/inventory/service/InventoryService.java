package com.inventory.service;

import com.inventory.config.BusinessClock;
import com.inventory.dto.InventoryItemResponse;
import com.inventory.dto.PageResponse;
import com.inventory.dto.StockMovementResponse;
import com.inventory.entity.MovementType;
import com.inventory.entity.Product;
import com.inventory.entity.StockMovement;
import com.inventory.entity.StockStatus;
import com.inventory.entity.User;
import com.inventory.exception.BadRequestException;
import com.inventory.exception.ConflictException;
import com.inventory.exception.InsufficientStockException;
import com.inventory.exception.ResourceNotFoundException;
import com.inventory.repository.ProductRepository;
import com.inventory.repository.StockMovementRepository;
import com.inventory.repository.UserRepository;
import com.inventory.util.InventoryMapper;
import com.inventory.util.QueryUtils;
import com.inventory.util.StorageLimits;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.Set;

@Slf4j
@Service
@RequiredArgsConstructor
public class InventoryService {

    private static final String DEFAULT_MANUAL_REF = "MANUAL";
    private static final Set<String> INVENTORY_ALLOWED_SORT_FIELDS = Set.of(
            "id", "sku", "name", "quantity", "reorderLevel", "unitPrice", "createdAt", "updatedAt");
    private static final Set<String> MOVEMENT_ALLOWED_SORT_FIELDS = Set.of(
            "id", "type", "quantity", "createdAt");

    private final ProductRepository productRepository;
    private final StockMovementRepository stockMovementRepository;
    private final UserRepository userRepository;
    private final NotificationService notificationService;
    private final InventoryMapper inventoryMapper;
    private final BusinessClock businessClock;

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
        long after = (long) before + quantity;
        // The caller of a cancellation sent no quantity to correct. The stock itself is in the way.
        if ("ORDER".equals(finalRefType) && after > StorageLimits.MAX_QUANTITY) {
            throw new ConflictException("Stock of product '" + product.getSku()
                    + "' has no room for the returned items. It must not be more than " + StorageLimits.MAX_QUANTITY);
        }

        return applyQuantityChange(
                product, MovementType.IN, quantity, before,
                StorageLimits.requireStorableStock(after, "quantity", product.getSku()),
                QueryUtils.trimToNull(reason), finalRefType, referenceId, actor);
    }

    @Transactional
    public StockMovementResponse adjustStock(
            Long productId,
            Integer newQuantity,
            Integer delta,
            String reason,
            String actingUserEmail) {
        return adjustStock(productId, newQuantity, delta, reason, null, actingUserEmail);
    }

    /**
     * Adjusts stock. When expectedVersion is given, the adjustment is rejected with 409 if the
     * product changed after the client read it (for example an order sold units meanwhile).
     */
    @Transactional
    public StockMovementResponse adjustStock(
            Long productId,
            Integer newQuantity,
            Integer delta,
            String reason,
            Long expectedVersion,
            String actingUserEmail) {
        String trimmedReason = QueryUtils.trimToNull(reason);
        if (trimmedReason == null) {
            throw new BadRequestException("Reason is required for stock adjustments");
        }
        if ((newQuantity == null) == (delta == null)) {
            throw new BadRequestException("Provide either newQuantity or delta, not both");
        }

        Product product = findActiveProduct(productId);
        VersionCheck.requireVersion(product, expectedVersion);
        User actor = findUserByEmail(actingUserEmail);
        int before = currentQuantity(product);
        long target = newQuantity != null ? newQuantity : (long) before + delta;

        if (target < 0) {
            throw new InsufficientStockException(
                    "Adjustment would result in negative stock for product '" + product.getSku() + "'");
        }
        int after = StorageLimits.requireStorableStock(target, "delta", product.getSku());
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
            log.warn("Insufficient stock: sku={} available={} requested={} refType={} refId={}",
                    product.getSku(), before, quantity, referenceType, referenceId);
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
        Pageable safePageable = QueryUtils.sanitizePageable(pageable, INVENTORY_ALLOWED_SORT_FIELDS, "name");
        Page<InventoryItemResponse> page = productRepository
                .searchInventory(
                        QueryUtils.trimToNull(search),
                        categoryId,
                        statusFilter,
                        safePageable)
                .map(inventoryMapper::toInventoryItemResponse);
        return PageResponse.from(page);
    }

    @Transactional(readOnly = true)
    public PageResponse<StockMovementResponse> listMovements(
            Long productId,
            MovementType type,
            String from,
            String to,
            Pageable pageable) {
        if (!productRepository.existsById(productId)) {
            throw new ResourceNotFoundException("Product", "id", productId);
        }
        Pageable safePageable = QueryUtils.sanitizePageable(pageable, MOVEMENT_ALLOWED_SORT_FIELDS, "createdAt");
        Page<StockMovementResponse> page = stockMovementRepository
                .findMovements(
                        productId,
                        type,
                        businessClock.parseFilterToUtc(from),
                        businessClock.parseFilterToUtc(to),
                        safePageable)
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

        StockMovement savedMovement = stockMovementRepository.save(movement);
        log.info("Stock movement recorded: type={} sku={} qty={} before={} after={} refType={} refId={} actor={}",
                type, savedProduct.getSku(), movementQty, quantityBefore, quantityAfter,
                referenceType, referenceId, actor.getEmail());

        return inventoryMapper.toStockMovementResponse(savedMovement);
    }

    private Product findProductById(Long productId) {
        // An order has loaded and locked its products already. This finds them without a further query.
        return productRepository.findById(productId)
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
