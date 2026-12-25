package com.inventory.service;

import com.inventory.dto.CreateProductRequest;
import com.inventory.dto.PageResponse;
import com.inventory.dto.ProductResponse;
import com.inventory.dto.UpdateProductRequest;
import com.inventory.entity.Category;
import com.inventory.entity.Product;
import com.inventory.entity.Supplier;
import com.inventory.exception.BadRequestException;
import com.inventory.exception.DuplicateResourceException;
import com.inventory.exception.ResourceNotFoundException;
import com.inventory.repository.CategoryRepository;
import com.inventory.repository.ProductRepository;
import com.inventory.repository.SupplierRepository;
import com.inventory.util.CatalogMapper;
import com.inventory.util.QueryUtils;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.Locale;
import java.util.Set;

@Service
@RequiredArgsConstructor
public class ProductService {

    private static final int DEFAULT_REORDER_LEVEL = 10;
    private static final Set<String> ALLOWED_SORT_FIELDS = Set.of(
            "id", "sku", "name", "unitPrice", "quantity", "reorderLevel", "active", "createdAt", "updatedAt");

    private final ProductRepository productRepository;
    private final CategoryRepository categoryRepository;
    private final SupplierRepository supplierRepository;
    private final InventoryService inventoryService;
    private final CatalogMapper catalogMapper;

    @Transactional
    public ProductResponse create(CreateProductRequest request) {
        String sku = normalizeSku(request.sku());
        String name = request.name().trim();

        if (productRepository.existsBySkuIgnoreCase(sku)) {
            throw new DuplicateResourceException("A product with SKU '" + sku + "' already exists");
        }

        Category category = findActiveCategory(request.categoryId());
        if (productRepository.existsByCategoryIdAndNameIgnoreCase(category.getId(), name)) {
            throw new DuplicateResourceException(
                    "A product with name '" + name + "' already exists in category '" + category.getName() + "'");
        }

        Supplier supplier = findActiveSupplierOrNull(request.supplierId());

        Product product = Product.builder()
                .sku(sku)
                .name(name)
                .description(QueryUtils.trimToNull(request.description()))
                .category(category)
                .supplier(supplier)
                .unitPrice(request.unitPrice())
                .costPrice(request.costPrice())
                .quantity(0)
                .reorderLevel(request.reorderLevel() != null ? request.reorderLevel() : DEFAULT_REORDER_LEVEL)
                .active(true)
                .build();

        Product saved = productRepository.save(product);
        if (request.quantity() != null && request.quantity() > 0) {
            inventoryService.receiveStock(saved.getId(), request.quantity(), "Initial stock", currentUserEmail());
        }

        return catalogMapper.toProductResponse(saved);
    }

    private String currentUserEmail() {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        return authentication != null ? authentication.getName() : null;
    }

    @Transactional(readOnly = true)
    public PageResponse<ProductResponse> list(
            String search,
            Long categoryId,
            Long supplierId,
            Boolean active,
            boolean lowStockOnly,
            Pageable pageable) {
        Pageable safePageable = QueryUtils.sanitizePageable(
                pageable, ProductSorting.withCostForAdmins(ALLOWED_SORT_FIELDS), "name");
        Page<ProductResponse> page = productRepository
                .searchProducts(
                        QueryUtils.trimToNull(search),
                        categoryId,
                        supplierId,
                        active,
                        lowStockOnly,
                        safePageable)
                .map(catalogMapper::toProductResponse);
        return PageResponse.from(page);
    }

    @Transactional(readOnly = true)
    public ProductResponse getById(Long id) {
        return catalogMapper.toProductResponse(findWithDetailsById(id));
    }

    @Transactional
    public ProductResponse update(Long id, UpdateProductRequest request) {
        Product product = findWithDetailsById(id);
        VersionCheck.requireVersion(product, request.expectedVersion());
        String sku = normalizeSku(request.sku());
        String name = request.name().trim();

        if (productRepository.existsBySkuIgnoreCaseAndIdNot(sku, id)) {
            throw new DuplicateResourceException("A product with SKU '" + sku + "' already exists");
        }

        Category category = findActiveCategory(request.categoryId());
        if (productRepository.existsByCategoryIdAndNameIgnoreCaseAndIdNot(category.getId(), name, id)) {
            throw new DuplicateResourceException(
                    "A product with name '" + name + "' already exists in category '" + category.getName() + "'");
        }

        Supplier supplier = findActiveSupplierOrNull(request.supplierId());

        product.setSku(sku);
        product.setName(name);
        product.setDescription(QueryUtils.trimToNull(request.description()));
        product.setCategory(category);
        product.setSupplier(supplier);
        product.setUnitPrice(request.unitPrice());
        product.setCostPrice(request.costPrice());
        if (request.reorderLevel() != null) {
            product.setReorderLevel(request.reorderLevel());
        }
        // Quantity is intentionally excluded from UpdateProductRequest; stock adjustments arrive in Phase 4.

        // Flush so the response carries the incremented @Version; clients send it back as expectedVersion.
        return catalogMapper.toProductResponse(productRepository.saveAndFlush(product));
    }

    @Transactional
    public void softDelete(Long id) {
        Product product = findWithDetailsById(id);
        product.setActive(false);
        productRepository.save(product);
    }

    private Product findWithDetailsById(Long id) {
        return productRepository.findWithDetailsById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Product", "id", id));
    }

    private Category findActiveCategory(Long categoryId) {
        Category category = categoryRepository.findById(categoryId)
                .orElseThrow(() -> new ResourceNotFoundException("Category", "id", categoryId));
        if (!Boolean.TRUE.equals(category.getActive())) {
            throw new BadRequestException("Category with id '" + categoryId + "' is inactive");
        }
        return category;
    }

    private Supplier findActiveSupplierOrNull(Long supplierId) {
        if (supplierId == null) {
            return null;
        }
        Supplier supplier = supplierRepository.findById(supplierId)
                .orElseThrow(() -> new ResourceNotFoundException("Supplier", "id", supplierId));
        if (!Boolean.TRUE.equals(supplier.getActive())) {
            throw new BadRequestException("Supplier with id '" + supplierId + "' is inactive");
        }
        return supplier;
    }

    private String normalizeSku(String sku) {
        return sku.trim().toUpperCase(Locale.ROOT);
    }
}
