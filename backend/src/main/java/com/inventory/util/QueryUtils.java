package com.inventory.util;

import com.inventory.exception.BadRequestException;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;

import java.util.Set;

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

    public static Pageable sanitizePageable(Pageable pageable, Set<String> allowedSortFields, String defaultSortField) {
        int page = Math.max(0, pageable.getPageNumber());
        int size = Math.min(Math.max(1, pageable.getPageSize()), MAX_PAGE_SIZE);

        if ((long) page * size > Integer.MAX_VALUE) {
            // Spring Data cannot skip more rows than this.
            throw new BadRequestException("Page number is too large");
        }

        Sort sort = pageable.getSort();
        if (sort.isUnsorted()) {
            Sort resolved = defaultSortField != null ? Sort.by(Sort.Direction.ASC, defaultSortField) : Sort.unsorted();
            return PageRequest.of(page, size, resolved);
        }

        for (Sort.Order order : sort) {
            if (!allowedSortFields.contains(order.getProperty())) {
                throw new BadRequestException("Unsupported sort property: " + order.getProperty());
            }
        }

        return PageRequest.of(page, size, sort);
    }

    /** Without this, rows with an equal value may change places between two pages, and one would be missed. */
    public static Pageable withIdLast(Pageable pageable) {
        Sort sort = pageable.getSort();
        if (sort.getOrderFor("id") != null) {
            return pageable;
        }
        // The same direction, so that one index can give both.
        Sort.Direction direction = sort.stream().reduce((first, last) -> last)
                .map(Sort.Order::getDirection).orElse(Sort.Direction.ASC);
        return PageRequest.of(pageable.getPageNumber(), pageable.getPageSize(), sort.and(Sort.by(direction, "id")));
    }
}
