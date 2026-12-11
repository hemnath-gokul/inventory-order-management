package com.inventory.service;

import com.inventory.entity.Supplier;
import com.inventory.exception.ConflictException;
import com.inventory.repository.ProductRepository;
import com.inventory.repository.SupplierRepository;
import com.inventory.util.CatalogMapper;
import com.inventory.util.PurchaseOrderMapper;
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
class SupplierServiceTest {

    @Mock
    private SupplierRepository supplierRepository;

    @Mock
    private ProductRepository productRepository;

    private SupplierService supplierService;

    @BeforeEach
    void setUp() {
        supplierService = new SupplierService(
                supplierRepository, productRepository, new CatalogMapper(), new PurchaseOrderMapper());
    }

    @Test
    void softDelete_throwsConflictWhenActiveProductsExist() {
        Supplier supplier = Supplier.builder().id(10L).name("Acme Supply").active(true).build();
        when(supplierRepository.findById(10L)).thenReturn(Optional.of(supplier));
        when(productRepository.existsBySupplierIdAndActiveTrue(10L)).thenReturn(true);

        assertThatThrownBy(() -> supplierService.softDelete(10L))
                .isInstanceOf(ConflictException.class)
                .hasMessageContaining("active products");

        assertThat(supplier.getActive()).isTrue();
        verify(supplierRepository, never()).save(supplier);
    }

    @Test
    void softDelete_marksSupplierInactiveWhenNoActiveProductsExist() {
        Supplier supplier = Supplier.builder().id(10L).name("Acme Supply").active(true).build();
        when(supplierRepository.findById(10L)).thenReturn(Optional.of(supplier));
        when(productRepository.existsBySupplierIdAndActiveTrue(10L)).thenReturn(false);

        supplierService.softDelete(10L);

        assertThat(supplier.getActive()).isFalse();
        verify(supplierRepository).save(supplier);
    }
}
