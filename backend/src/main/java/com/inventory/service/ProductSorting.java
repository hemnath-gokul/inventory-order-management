package com.inventory.service;

import com.inventory.config.SecurityRoles;

import java.util.Set;
import java.util.stream.Collectors;
import java.util.stream.Stream;

/** Sorting by cost shows the ranking of the costs, so only viewers of the cost itself may ask for it. */
final class ProductSorting {

    private static final String COST = "costPrice";

    private ProductSorting() {
    }

    static Set<String> withCostForAdmins(Set<String> fields) {
        return SecurityRoles.currentUserCanViewAllData()
                ? Stream.concat(fields.stream(), Stream.of(COST)).collect(Collectors.toUnmodifiableSet())
                : fields;
    }
}
