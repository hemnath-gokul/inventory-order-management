package com.inventory.service;

import com.inventory.dto.CreateProductRequest;
import com.inventory.dto.ProductResponse;
import com.inventory.dto.UpdateProductRequest;
import com.inventory.entity.Category;
import com.inventory.entity.Product;
import com.inventory.exception.ConflictException;
import com.inventory.exception.DuplicateResourceException;
import com.inventory.repository.CategoryRepository;
import com.inventory.repository.ProductRepository;
import com.inventory.repository.SupplierRepository;
import com.inventory.util.CatalogMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class ProductServiceTest {

    @Mock
    private ProductRepository productRepository;

    @Mock
    private CategoryRepository categoryRepository;

    @Mock
    private SupplierRepository supplierRepository;

    @Mock
    private InventoryService inventoryService;

    private ProductService productService;

    @BeforeEach
    void setUp() {
        productService = new ProductService(
                productRepository,
                categoryRepository,
                supplierRepository,
                inventoryService,
                new CatalogMapper());
    }

    @Test
    void update_preservesExistingQuantityAndUpdatesMetadata() {
        Category category = Category.builder().id(1L).name("Electronics").active(true).build();
        Product existing = Product.builder()
                .id(5L)
                .sku("ELEC-001")
                .name("Keyboard")
                .category(category)
                .unitPrice(new BigDecimal("99.99"))
                .quantity(42)
                .reorderLevel(10)
                .active(true)
                .version(0L)
                .build();

        when(productRepository.findWithDetailsById(5L)).thenReturn(Optional.of(existing));
        when(productRepository.existsBySkuIgnoreCaseAndIdNot("ELEC-001", 5L)).thenReturn(false);
        when(categoryRepository.findById(1L)).thenReturn(Optional.of(category));
        when(productRepository.existsByCategoryIdAndNameIgnoreCaseAndIdNot(1L, "Keyboard Pro", 5L))
                .thenReturn(false);
        when(productRepository.saveAndFlush(any(Product.class))).thenAnswer(inv -> inv.getArgument(0));

        ProductResponse response = productService.update(5L, new UpdateProductRequest(
                "elec-001",
                "Keyboard Pro",
                "Updated description",
                1L,
                null,
                new BigDecimal("119.99"),
                new BigDecimal("65.00"),
                15));

        assertThat(response.sku()).isEqualTo("ELEC-001");
        assertThat(response.name()).isEqualTo("Keyboard Pro");
        assertThat(response.quantity()).isEqualTo(42);
        assertThat(response.reorderLevel()).isEqualTo(15);
    }

    @Test
    void update_rejectsStaleExpectedVersionWithConflict() {
        Category category = Category.builder().id(1L).name("Electronics").active(true).build();
        Product existing = Product.builder()
                .id(5L)
                .sku("ELEC-001")
                .name("Keyboard")
                .category(category)
                .unitPrice(new BigDecimal("99.99"))
                .quantity(42)
                .active(true)
                .version(4L)
                .build();
        when(productRepository.findWithDetailsById(5L)).thenReturn(Optional.of(existing));

        assertThatThrownBy(() -> productService.update(5L, new UpdateProductRequest(
                "ELEC-001", "Keyboard", null, 1L, null,
                new BigDecimal("89.99"), null, 10, 3L)))
                .isInstanceOf(ConflictException.class)
                .hasMessageContaining("you have version 3, current version is 4");

        assertThat(existing.getUnitPrice()).isEqualByComparingTo("99.99");
        verify(productRepository, never()).saveAndFlush(any(Product.class));
    }

    @Test
    void create_throwsWhenProductNameAlreadyExistsInSameCategory() {
        Category category = Category.builder().id(1L).name("Electronics").active(true).build();
        when(productRepository.existsBySkuIgnoreCase("ELEC-002")).thenReturn(false);
        when(categoryRepository.findById(1L)).thenReturn(Optional.of(category));
        when(productRepository.existsByCategoryIdAndNameIgnoreCase(1L, "Mouse")).thenReturn(true);

        assertThatThrownBy(() -> productService.create(new CreateProductRequest(
                "elec-002",
                "Mouse",
                null,
                1L,
                null,
                new BigDecimal("29.99"),
                null,
                5,
                10)))
                .isInstanceOf(DuplicateResourceException.class)
                .hasMessageContaining("already exists in category");
    }

    @Test
    void softDelete_marksProductInactive() {
        Category category = Category.builder().id(1L).name("Electronics").active(true).build();
        Product product = Product.builder()
                .id(7L)
                .sku("ELEC-007")
                .name("Webcam")
                .category(category)
                .unitPrice(new BigDecimal("59.00"))
                .quantity(10)
                .reorderLevel(5)
                .active(true)
                .build();

        when(productRepository.findWithDetailsById(7L)).thenReturn(Optional.of(product));

        productService.softDelete(7L);

        assertThat(product.getActive()).isFalse();
        verify(productRepository).save(product);
    }
}
