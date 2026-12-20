package com.inventory.util;

import com.inventory.dto.CreateOrderRequest;
import com.inventory.dto.OrderItemRequest;

import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.Comparator;
import java.util.HexFormat;
import java.util.stream.Collectors;

/**
 * Builds a stable SHA-256 fingerprint of a create-order request so that a retried request can be
 * told apart from a different request that reuses the same Idempotency-Key.
 * Item order, trailing zeros in the discount and surrounding whitespace in notes do not change it.
 */
public final class OrderRequestFingerprint {

    private OrderRequestFingerprint() {
    }

    public static String of(CreateOrderRequest request) {
        String items = request.items() == null ? "" : request.items().stream()
                .sorted(Comparator.comparing(OrderItemRequest::productId,
                        Comparator.nullsFirst(Comparator.naturalOrder())))
                .map(item -> item.productId() + "x" + item.quantity())
                .collect(Collectors.joining(","));
        BigDecimal discount = request.discount() != null ? request.discount() : BigDecimal.ZERO;
        String notes = QueryUtils.trimToNull(request.notes());

        String canonical = "customer=" + request.customerId()
                + "|discount=" + discount.stripTrailingZeros().toPlainString()
                + "|notes=" + (notes == null ? "" : notes)
                + "|items=" + items;
        return sha256Hex(canonical);
    }

    private static String sha256Hex(String value) {
        try {
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            return HexFormat.of().formatHex(digest.digest(value.getBytes(StandardCharsets.UTF_8)));
        } catch (NoSuchAlgorithmException ex) {
            throw new IllegalStateException("SHA-256 is not available", ex);
        }
    }
}
