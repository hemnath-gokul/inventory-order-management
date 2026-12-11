package com.inventory.service;

import com.inventory.entity.Category;
import com.inventory.exception.ConflictException;
import com.inventory.repository.CategoryRepository;
import com.inventory.repository.ProductRepository;
import com.inventory.util.CatalogMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class CategoryServiceTest {

    @Mock
    private CategoryRepository categoryRepository;

    @Mock
    private ProductRepository productRepository;

    private CategoryService categoryService;

    @BeforeEach
    void setUp() {
        categoryService = new CategoryService(categoryRepository, productRepository, new CatalogMapper());
    }

    @Test
    void softDelete_throwsConflictWhenActiveProductsExist() {
        Category category = Category.builder().id(1L).name("Electronics").active(true).build();
        when(categoryRepository.findById(1L)).thenReturn(Optional.of(category));
        when(productRepository.existsByCategoryIdAndActiveTrue(1L)).thenReturn(true);

        assertThatThrownBy(() -> categoryService.softDelete(1L))
                .isInstanceOf(ConflictException.class)
                .hasMessageContaining("active products");

        assertThat(category.getActive()).isTrue();
        verify(categoryRepository, never()).save(category);
    }

    @Test
    void softDelete_marksCategoryInactiveWhenNoActiveProductsExist() {
        Category category = Category.builder().id(1L).name("Electronics").active(true).build();
        when(categoryRepository.findById(1L)).thenReturn(Optional.of(category));
        when(productRepository.existsByCategoryIdAndActiveTrue(1L)).thenReturn(false);

        categoryService.softDelete(1L);

        assertThat(category.getActive()).isFalse();
        verify(categoryRepository).save(category);
    }
}
