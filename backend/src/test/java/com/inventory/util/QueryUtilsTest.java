package com.inventory.util;

import com.inventory.exception.BadRequestException;
import org.junit.jupiter.api.Test;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;

import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class QueryUtilsTest {

    @Test
    void sanitizePageable_appliesDefaultSortAndCapsSize() {
        Pageable input = PageRequest.of(0, 500);
        Pageable sanitized = QueryUtils.sanitizePageable(input, Set.of("id", "name"), "name");

        assertThat(sanitized.getPageSize()).isEqualTo(QueryUtils.MAX_PAGE_SIZE);
        assertThat(sanitized.getSort().getOrderFor("name")).isNotNull();
    }

    @Test
    void sanitizePageable_rejectsDisallowedSortProperty() {
        Pageable input = PageRequest.of(0, 20, Sort.by("passwordHash"));

        assertThatThrownBy(() -> QueryUtils.sanitizePageable(input, Set.of("id", "email"), "id"))
                .isInstanceOf(BadRequestException.class)
                .hasMessageContaining("passwordHash");
    }

    @Test
    void sanitizePageable_allowsTheLastPageThatCanBeRead() {
        // 21474836 * 100 is just below the largest number of rows that can be skipped (2147483647).
        Pageable sanitized = QueryUtils.sanitizePageable(PageRequest.of(21474836, 100), Set.of("id"), "id");

        assertThat(sanitized.getOffset()).isEqualTo(2147483600L);
    }

    @Test
    void sanitizePageable_rejectsPagesBeyondTheLimit() {
        assertThatThrownBy(() -> QueryUtils.sanitizePageable(PageRequest.of(21474837, 100), Set.of("id"), "id"))
                .isInstanceOf(BadRequestException.class)
                .hasMessage("Page number is too large");
        assertThatThrownBy(() -> QueryUtils.sanitizePageable(
                PageRequest.of(Integer.MAX_VALUE, 100, Sort.by("id")), Set.of("id"), "id"))
                .isInstanceOf(BadRequestException.class);
    }
}
