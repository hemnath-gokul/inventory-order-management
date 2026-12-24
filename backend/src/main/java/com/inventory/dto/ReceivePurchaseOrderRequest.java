package com.inventory.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;

import java.util.List;

public record ReceivePurchaseOrderRequest(
        @NotEmpty(message = "At least one item must be received")
        @Valid
        List<@NotNull(message = "Item must not be empty") ReceivePurchaseOrderItemRequest> items
) {
}
