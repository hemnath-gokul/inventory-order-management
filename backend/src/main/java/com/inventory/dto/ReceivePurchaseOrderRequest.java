package com.inventory.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotEmpty;

import java.util.List;

public record ReceivePurchaseOrderRequest(
        @NotEmpty(message = "At least one item must be received")
        @Valid
        List<ReceivePurchaseOrderItemRequest> items
) {
}
