package com.inventory.service;

import com.inventory.entity.Product;
import com.inventory.exception.ConflictException;

import java.util.Objects;

/**
 * Optimistic-lock check across HTTP requests (ADR-001).
 *
 * <p>JPA {@code @Version} alone only protects two transactions that overlap in time. A user who
 * opened an edit form five minutes ago works from a value read in an earlier request, so the client
 * sends that version back and we compare it here. The {@code @Version} column still guards the
 * small window between this check and the commit.</p>
 */
final class VersionCheck {

    private VersionCheck() {
    }

    static void requireVersion(Product product, Long expectedVersion) {
        if (expectedVersion != null && !Objects.equals(product.getVersion(), expectedVersion)) {
            throw new ConflictException(String.format(
                    "Product '%s' was changed by someone else (you have version %d, current version is %d). "
                            + "Reload it and try again.",
                    product.getSku(), expectedVersion, product.getVersion()));
        }
    }
}
