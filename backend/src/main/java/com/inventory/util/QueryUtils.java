package com.inventory.util;

import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;

public final class QueryUtils {

    public static final int MAX_PAGE_SIZE = 100;

    private QueryUtils() {
    }

    public static String trimToNull(String value) {
        if (value == null) {
            return null;
        }
        String trimmed = value.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }

    public static Pageable capPageSize(Pageable pageable) {
        if (pageable.getPageSize() <= MAX_PAGE_SIZE) {
            return pageable;
        }
        return PageRequest.of(pageable.getPageNumber(), MAX_PAGE_SIZE, pageable.getSort());
    }
}
