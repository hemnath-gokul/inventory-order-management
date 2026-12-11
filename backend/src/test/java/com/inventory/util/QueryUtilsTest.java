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
}
