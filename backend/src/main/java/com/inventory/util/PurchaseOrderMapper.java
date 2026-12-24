package com.inventory.util;

import com.inventory.dto.PurchaseOrderItemResponse;
import com.inventory.dto.PurchaseOrderResponse;
import com.inventory.dto.PurchaseOrderSummaryResponse;
import com.inventory.dto.ReorderSuggestionResponse;
import com.inventory.entity.Product;
import com.inventory.entity.PurchaseOrder;
import com.inventory.entity.PurchaseOrderItem;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.List;

@Component
public class PurchaseOrderMapper {

    public PurchaseOrderSummaryResponse toSummaryResponse(PurchaseOrder po) {
        return new PurchaseOrderSummaryResponse(
                po.getId(),
                po.getPoNumber(),
                po.getSupplier().getId(),
                po.getSupplier().getName(),
                po.getStatus(),
                po.getExpectedDate(),
                po.getItems().size(),
                calculateTotalCost(po.getItems()),
                po.getCreatedBy().getEmail(),
                po.getCreatedAt());
    }

    public PurchaseOrderResponse toResponse(PurchaseOrder po) {
        List<PurchaseOrderItemResponse> itemResponses = po.getItems().stream()
                .map(this::toItemResponse)
                .toList();

        return new PurchaseOrderResponse(
                po.getId(),
                po.getPoNumber(),
                po.getSupplier().getId(),
                po.getSupplier().getName(),
                po.getStatus(),
                po.getExpectedDate(),
                po.getNotes(),
                calculateTotalCost(po.getItems()),
                po.getCreatedBy().getId(),
                po.getCreatedBy().getEmail(),
                itemResponses,
                po.getCreatedAt(),
                po.getUpdatedAt());
    }

    public ReorderSuggestionResponse toReorderSuggestionResponse(Product product) {
        int currentQty = product.getQuantity() != null ? product.getQuantity() : 0;
        int reorderLevel = product.getReorderLevel() != null ? product.getReorderLevel() : 0;
        int suggestedQty = Math.clamp(2L * reorderLevel - currentQty, 1, StorageLimits.MAX_QUANTITY);

        return new ReorderSuggestionResponse(
                product.getId(),
                product.getSku(),
                product.getName(),
                product.getCategory().getId(),
                product.getCategory().getName(),
                currentQty,
                reorderLevel,
                suggestedQty,
                product.getCostPrice());
    }

    private PurchaseOrderItemResponse toItemResponse(PurchaseOrderItem item) {
        int ordered = item.getQuantityOrdered() != null ? item.getQuantityOrdered() : 0;
        int received = item.getQuantityReceived() != null ? item.getQuantityReceived() : 0;
        BigDecimal unitCost = item.getUnitCost().setScale(2, RoundingMode.HALF_UP);
        BigDecimal lineTotal = unitCost.multiply(BigDecimal.valueOf(ordered)).setScale(2, RoundingMode.HALF_UP);

        return new PurchaseOrderItemResponse(
                item.getId(),
                item.getProduct().getId(),
                item.getProduct().getSku(),
                item.getProduct().getName(),
                ordered,
                received,
                Math.max(0, ordered - received),
                unitCost,
                lineTotal);
    }

    private BigDecimal calculateTotalCost(List<PurchaseOrderItem> items) {
        return items.stream()
                .map(item -> item.getUnitCost()
                        .multiply(BigDecimal.valueOf(item.getQuantityOrdered()))
                        .setScale(2, RoundingMode.HALF_UP))
                .reduce(BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP), BigDecimal::add);
    }
}
