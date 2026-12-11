package com.inventory.util;

import com.inventory.dto.CategoryResponse;
import com.inventory.dto.ProductResponse;
import com.inventory.dto.SupplierResponse;
import com.inventory.entity.Category;
import com.inventory.entity.Product;
import com.inventory.entity.Supplier;
import org.springframework.stereotype.Component;

@Component
public class CatalogMapper {

    public CategoryResponse toCategoryResponse(Category category) {
        return new CategoryResponse(
                category.getId(),
                category.getName(),
                category.getDescription(),
                Boolean.TRUE.equals(category.getActive()),
                category.getCreatedAt(),
                category.getUpdatedAt());
    }

    public SupplierResponse toSupplierResponse(Supplier supplier) {
        return new SupplierResponse(
                supplier.getId(),
                supplier.getName(),
                supplier.getContactPerson(),
                supplier.getEmail(),
                supplier.getPhone(),
                supplier.getAddress(),
                Boolean.TRUE.equals(supplier.getActive()),
                supplier.getCreatedAt(),
                supplier.getUpdatedAt());
    }

    public ProductResponse toProductResponse(Product product) {
        Category category = product.getCategory();
        Supplier supplier = product.getSupplier();
        int quantity = product.getQuantity() != null ? product.getQuantity() : 0;
        int reorderLevel = product.getReorderLevel() != null ? product.getReorderLevel() : 0;

        return new ProductResponse(
                product.getId(),
                product.getSku(),
                product.getName(),
                product.getDescription(),
                category.getId(),
                category.getName(),
                supplier != null ? supplier.getId() : null,
                supplier != null ? supplier.getName() : null,
                product.getUnitPrice(),
                product.getCostPrice(),
                quantity,
                reorderLevel,
                quantity <= reorderLevel,
                Boolean.TRUE.equals(product.getActive()),
                product.getVersion(),
                product.getCreatedAt(),
                product.getUpdatedAt());
    }
}
