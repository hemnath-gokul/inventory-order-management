package com.inventory.service;

import com.inventory.config.BusinessClock;
import com.inventory.dto.CreatePurchaseOrderItemRequest;
import com.inventory.dto.CreatePurchaseOrderRequest;
import com.inventory.dto.PageResponse;
import com.inventory.dto.PurchaseOrderResponse;
import com.inventory.dto.PurchaseOrderSummaryResponse;
import com.inventory.dto.ReceivePurchaseOrderItemRequest;
import com.inventory.dto.ReceivePurchaseOrderRequest;
import com.inventory.entity.Product;
import com.inventory.entity.PurchaseOrder;
import com.inventory.entity.PurchaseOrderItem;
import com.inventory.entity.PurchaseOrderStatus;
import com.inventory.entity.Supplier;
import com.inventory.entity.User;
import com.inventory.exception.BadRequestException;
import com.inventory.exception.ConflictException;
import com.inventory.exception.ResourceNotFoundException;
import com.inventory.repository.ProductRepository;
import com.inventory.repository.PurchaseOrderRepository;
import com.inventory.repository.SupplierRepository;
import com.inventory.repository.UserRepository;
import com.inventory.util.PurchaseOrderMapper;
import com.inventory.util.QueryUtils;
import com.inventory.util.StorageLimits;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.RoundingMode;
import java.time.format.DateTimeFormatter;
import java.util.Comparator;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;

@Slf4j
@Service
@RequiredArgsConstructor
public class PurchaseOrderService {

    private static final DateTimeFormatter PO_DATE_FORMAT = DateTimeFormatter.BASIC_ISO_DATE;
    private static final Set<String> ALLOWED_SORT_FIELDS = Set.of(
            "id", "poNumber", "status", "expectedDate", "createdAt", "updatedAt");

    private final PurchaseOrderRepository purchaseOrderRepository;
    private final SupplierRepository supplierRepository;
    private final ProductRepository productRepository;
    private final UserRepository userRepository;
    private final InventoryService inventoryService;
    private final PurchaseOrderMapper purchaseOrderMapper;
    private final BusinessClock businessClock;

    @Transactional
    public PurchaseOrderResponse createPurchaseOrder(CreatePurchaseOrderRequest request, String actingUserEmail) {
        if (request.expectedDate() != null) {
            BusinessClock.requireStorableYear(request.expectedDate().getYear());
        }
        Set<Long> seenProductIds = new HashSet<>();
        for (CreatePurchaseOrderItemRequest item : request.items()) {
            if (!seenProductIds.add(item.productId())) {
                throw new BadRequestException("Duplicate product ID in purchase order items: " + item.productId());
            }
        }

        User actor = userRepository.findByEmailIgnoreCase(actingUserEmail)
                .orElseThrow(() -> new ResourceNotFoundException("User", "email", actingUserEmail));

        Supplier supplier = supplierRepository.findById(request.supplierId())
                .orElseThrow(() -> new ResourceNotFoundException("Supplier", "id", request.supplierId()));
        if (!Boolean.TRUE.equals(supplier.getActive())) {
            throw new BadRequestException("Supplier with id '" + request.supplierId() + "' is inactive");
        }

        List<Long> productIds = request.items().stream()
                .map(CreatePurchaseOrderItemRequest::productId)
                .toList();
        Map<Long, Product> productsById = productRepository.findAllById(productIds).stream()
                .collect(Collectors.toMap(Product::getId, Function.identity()));

        PurchaseOrder po = PurchaseOrder.builder()
                .poNumber("TMP-" + UUID.randomUUID().toString().substring(0, 24))
                .supplier(supplier)
                .status(PurchaseOrderStatus.DRAFT)
                .expectedDate(request.expectedDate())
                .notes(QueryUtils.trimToNull(request.notes()))
                .createdBy(actor)
                .build();

        for (CreatePurchaseOrderItemRequest itemReq : request.items()) {
            Product product = productsById.get(itemReq.productId());
            if (product == null) {
                throw new ResourceNotFoundException("Product", "id", itemReq.productId());
            }
            if (!Boolean.TRUE.equals(product.getActive())) {
                throw new BadRequestException("Product '" + product.getSku() + "' is inactive");
            }
            po.addItem(PurchaseOrderItem.builder()
                    .product(product)
                    .quantityOrdered(itemReq.quantityOrdered())
                    .quantityReceived(0)
                    .unitCost(itemReq.unitCost().setScale(2, RoundingMode.HALF_UP))
                    .build());
        }

        PurchaseOrder savedPo = purchaseOrderRepository.save(po);
        String poNumber = String.format(
                "PO-%s-%04d", businessClock.today().format(PO_DATE_FORMAT), savedPo.getId());
        savedPo.setPoNumber(poNumber);
        savedPo = purchaseOrderRepository.saveAndFlush(savedPo);

        return purchaseOrderMapper.toResponse(savedPo);
    }

    @Transactional
    public PurchaseOrderResponse submitPurchaseOrder(Long id) {
        PurchaseOrder po = findWithDetails(id);
        if (po.getStatus() != PurchaseOrderStatus.DRAFT) {
            throw new ConflictException(
                    "Only DRAFT purchase orders can be ordered. Current status: " + po.getStatus());
        }
        po.setStatus(PurchaseOrderStatus.ORDERED);
        return purchaseOrderMapper.toResponse(purchaseOrderRepository.save(po));
    }

    @Transactional
    public PurchaseOrderResponse cancelPurchaseOrder(Long id) {
        PurchaseOrder po = findWithDetails(id);
        if (po.getStatus() != PurchaseOrderStatus.DRAFT && po.getStatus() != PurchaseOrderStatus.ORDERED) {
            throw new ConflictException(
                    "Only DRAFT or ORDERED purchase orders can be cancelled. Current status: " + po.getStatus());
        }
        boolean hasReceivedItems = po.getItems().stream()
                .anyMatch(item -> item.getQuantityReceived() != null && item.getQuantityReceived() > 0);
        if (hasReceivedItems) {
            throw new ConflictException("Cannot cancel a purchase order that has already received items");
        }

        po.setStatus(PurchaseOrderStatus.CANCELLED);
        return purchaseOrderMapper.toResponse(purchaseOrderRepository.save(po));
    }

    @Transactional
    public PurchaseOrderResponse receivePurchaseOrder(
            Long id,
            ReceivePurchaseOrderRequest request,
            String actingUserEmail) {
        PurchaseOrder po = findWithDetails(id);
        if (po.getStatus() != PurchaseOrderStatus.ORDERED) {
            throw new ConflictException(
                    "Only ORDERED purchase orders can be received. Current status: " + po.getStatus());
        }

        Set<Long> seenProductIds = new HashSet<>();
        for (ReceivePurchaseOrderItemRequest itemReq : request.items()) {
            if (!seenProductIds.add(itemReq.productId())) {
                throw new BadRequestException("Duplicate product ID in receive request: " + itemReq.productId());
            }
        }

        Map<Long, PurchaseOrderItem> poItemsByProductId = po.getItems().stream()
                .collect(Collectors.toMap(item -> item.getProduct().getId(), Function.identity()));

        List<ReceivePurchaseOrderItemRequest> sortedReceiveItems = request.items().stream()
                .sorted(Comparator.comparing(ReceivePurchaseOrderItemRequest::productId))
                .toList();

        for (ReceivePurchaseOrderItemRequest itemReq : sortedReceiveItems) {
            PurchaseOrderItem poItem = poItemsByProductId.get(itemReq.productId());
            if (poItem == null) {
                throw new BadRequestException(
                        "Product ID " + itemReq.productId() + " is not part of purchase order " + po.getPoNumber());
            }
            int remaining = poItem.getQuantityOrdered() - poItem.getQuantityReceived();
            if (itemReq.quantity() > remaining) {
                throw new BadRequestException(String.format(
                        "Cannot receive %d units for product '%s': only %d remaining",
                        itemReq.quantity(), poItem.getProduct().getSku(), remaining));
            }
        }

        List<Long> sortedProductIds = sortedReceiveItems.stream()
                .map(ReceivePurchaseOrderItemRequest::productId)
                .toList();
        productRepository.findAllByIdInOrderByIdAscForUpdate(sortedProductIds);

        for (ReceivePurchaseOrderItemRequest itemReq : sortedReceiveItems) {
            PurchaseOrderItem poItem = poItemsByProductId.get(itemReq.productId());
            Product product = poItem.getProduct();
            StorageLimits.requireStorableStock((long) product.getQuantity() + itemReq.quantity(),
                    () -> "items[" + request.items().indexOf(itemReq) + "].quantity", product.getSku());
            poItem.setQuantityReceived(poItem.getQuantityReceived() + itemReq.quantity());

            inventoryService.receiveStock(
                    itemReq.productId(),
                    itemReq.quantity(),
                    "PO " + po.getPoNumber(),
                    "PURCHASE_ORDER",
                    po.getId(),
                    actingUserEmail);
        }

        boolean allFullyReceived = po.getItems().stream()
                .allMatch(item -> item.getQuantityReceived() >= item.getQuantityOrdered());
        if (allFullyReceived) {
            po.setStatus(PurchaseOrderStatus.RECEIVED);
        }

        PurchaseOrder savedPo = purchaseOrderRepository.save(po);
        log.info("Purchase order receipt processed: poNumber={} status={} lines={} actor={}",
                savedPo.getPoNumber(), savedPo.getStatus(), sortedReceiveItems.size(), actingUserEmail);
        return purchaseOrderMapper.toResponse(savedPo);
    }

    @Transactional(readOnly = true)
    public PageResponse<PurchaseOrderSummaryResponse> listPurchaseOrders(
            PurchaseOrderStatus status,
            Long supplierId,
            String dateFrom,
            String dateTo,
            String search,
            Pageable pageable) {
        Pageable safePageable = QueryUtils.sanitizePageable(pageable, ALLOWED_SORT_FIELDS, "createdAt");
        Page<PurchaseOrderSummaryResponse> page = purchaseOrderRepository
                .searchPurchaseOrders(
                        status,
                        supplierId,
                        businessClock.parseFilterToUtc(dateFrom),
                        businessClock.parseFilterToUtc(dateTo),
                        QueryUtils.trimToNull(search),
                        safePageable)
                .map(purchaseOrderMapper::toSummaryResponse);
        return PageResponse.from(page);
    }

    @Transactional(readOnly = true)
    public PurchaseOrderResponse getPurchaseOrderById(Long id) {
        return purchaseOrderMapper.toResponse(findWithDetails(id));
    }

    private PurchaseOrder findWithDetails(Long id) {
        return purchaseOrderRepository.findWithDetailsById(id)
                .orElseThrow(() -> new ResourceNotFoundException("PurchaseOrder", "id", id));
    }
}
