package com.inventory.util;

import com.inventory.exception.BadRequestException;
import java.math.BigDecimal;

/** The largest values the database columns can hold. These are technical limits, not business rules. */
public final class StorageLimits {

    /** {@code DECIMAL(12,2)}, the type of every price and total. */
    public static final String MAX_AMOUNT = "9999999999.99";

    /** {@code INT}, the type of every stock and order quantity. */
    public static final int MAX_QUANTITY = Integer.MAX_VALUE;

    private static final BigDecimal MAX_AMOUNT_VALUE = new BigDecimal(MAX_AMOUNT);

    private StorageLimits() {
    }

    /** Every request value can be small enough while their product or sum is not. */
    public static BigDecimal requireStorableAmount(BigDecimal amount, String field, String name) {
        if (amount.compareTo(MAX_AMOUNT_VALUE) > 0) {
            throw new BadRequestException(field, name + " must not be more than " + MAX_AMOUNT);
        }
        return amount;
    }

    /** Takes a {@code long}, because an {@code int} sum has already overflowed when it arrives here. */
    public static int requireStorableStock(long quantity, String field, String sku) {
        if (quantity > MAX_QUANTITY) {
            throw new BadRequestException(field, "Stock of product '" + sku + "' must not be more than " + MAX_QUANTITY);
        }
        return Math.toIntExact(quantity);
    }
}
