package com.inventory.repository;

import com.inventory.AbstractMySqlIntegrationTest;
import com.inventory.config.JpaAuditingConfig;
import com.inventory.entity.Category;
import com.inventory.entity.Product;
import com.inventory.entity.Supplier;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.jdbc.test.autoconfigure.AutoConfigureTestDatabase;
import org.springframework.boot.data.jpa.test.autoconfigure.DataJpaTest;
import org.springframework.context.annotation.Import;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;

import java.math.BigDecimal;

import static org.assertj.core.api.Assertions.assertThat;

@DataJpaTest
@AutoConfigureTestDatabase(replace = AutoConfigureTestDatabase.Replace.NONE)
@Import(JpaAuditingConfig.class)
class ProductRepositoryTest extends AbstractMySqlIntegrationTest {

    @Autowired
    private ProductRepository productRepository;

    @Autowired
    private CategoryRepository categoryRepository;

    @Autowired
    private SupplierRepository supplierRepository;

    private Category electronics;
    private Category furniture;
    private Supplier acme;

    @BeforeEach
    void setUp() {
        electronics = categoryRepository.save(Category.builder()
                .name("Repo-Electronics")
                .active(true)
                .build());
        furniture = categoryRepository.save(Category.builder()
                .name("Repo-Furniture")
                .active(true)
                .build());
        acme = supplierRepository.save(Supplier.builder()
                .name("Repo-Acme")
                .active(true)
                .build());

        productRepository.save(Product.builder()
                .sku("REPO-KB-100")
                .name("Alpha Keyboard")
                .category(electronics)
                .supplier(acme)
                .unitPrice(new BigDecimal("120.00"))
                .quantity(5)
                .reorderLevel(10)
                .active(true)
                .build());

        productRepository.save(Product.builder()
                .sku("REPO-MS-200")
                .name("Beta Mouse")
                .category(electronics)
                .supplier(acme)
                .unitPrice(new BigDecimal("45.00"))
                .quantity(50)
                .reorderLevel(10)
                .active(true)
                .build());

        productRepository.save(Product.builder()
                .sku("REPO-CH-300")
                .name("Gamma Chair")
                .category(furniture)
                .unitPrice(new BigDecimal("250.00"))
                .quantity(2)
                .reorderLevel(5)
                .active(false)
                .build());
    }

    @Test
    void searchProducts_supportsNameAndSkuSearchPaginationAndSorting() {
        Page<Product> pageOne = productRepository.searchProducts(
                "REPO-",
                null,
                null,
                true,
                false,
                PageRequest.of(0, 1, Sort.by(Sort.Direction.DESC, "unitPrice")));

        assertThat(pageOne.getTotalElements()).isEqualTo(2);
        assertThat(pageOne.getTotalPages()).isEqualTo(2);
        assertThat(pageOne.getContent()).hasSize(1);
        assertThat(pageOne.getContent().getFirst().getName()).isEqualTo("Alpha Keyboard");
        assertThat(pageOne.getContent().getFirst().getCategory().getName()).isEqualTo("Repo-Electronics");

        Page<Product> lowStockPage = productRepository.searchProducts(
                null,
                electronics.getId(),
                acme.getId(),
                true,
                true,
                PageRequest.of(0, 10, Sort.by(Sort.Direction.ASC, "name")));

        assertThat(lowStockPage.getTotalElements()).isEqualTo(1);
        assertThat(lowStockPage.getContent().getFirst().getSku()).isEqualTo("REPO-KB-100");
    }
}
