package com.inventory.service;

import com.inventory.dto.PageResponse;
import com.inventory.dto.ReorderSuggestionResponse;
import com.inventory.dto.SupplierRequest;
import com.inventory.dto.SupplierResponse;
import com.inventory.entity.Supplier;
import com.inventory.exception.ConflictException;
import com.inventory.exception.DuplicateResourceException;
import com.inventory.exception.ResourceNotFoundException;
import com.inventory.repository.ProductRepository;
import com.inventory.repository.SupplierRepository;
import com.inventory.util.CatalogMapper;
import com.inventory.util.PurchaseOrderMapper;
import com.inventory.util.QueryUtils;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Set;

@Service
@RequiredArgsConstructor
public class SupplierService {

    private static final Set<String> ALLOWED_SORT_FIELDS = Set.of(
            "id", "name", "contactPerson", "email", "active", "createdAt", "updatedAt");

    private final SupplierRepository supplierRepository;
    private final ProductRepository productRepository;
    private final CatalogMapper catalogMapper;
    private final PurchaseOrderMapper purchaseOrderMapper;

    @Transactional
    public SupplierResponse create(SupplierRequest request) {
        String name = request.name().trim();
        if (supplierRepository.existsByNameIgnoreCase(name)) {
            throw new DuplicateResourceException("A supplier with name '" + name + "' already exists");
        }

        Supplier supplier = Supplier.builder()
                .name(name)
                .contactPerson(QueryUtils.trimToNull(request.contactPerson()))
                .email(QueryUtils.trimToNull(request.email()))
                .phone(QueryUtils.trimToNull(request.phone()))
                .address(QueryUtils.trimToNull(request.address()))
                .active(true)
                .build();

        return catalogMapper.toSupplierResponse(supplierRepository.save(supplier));
    }

    @Transactional(readOnly = true)
    public PageResponse<SupplierResponse> list(String search, Boolean active, Pageable pageable) {
        Pageable safePageable = QueryUtils.sanitizePageable(pageable, ALLOWED_SORT_FIELDS, "name");
        Page<SupplierResponse> page = supplierRepository
                .searchSuppliers(QueryUtils.trimToNull(search), active, safePageable)
                .map(catalogMapper::toSupplierResponse);
        return PageResponse.from(page);
    }

    @Transactional(readOnly = true)
    public SupplierResponse getById(Long id) {
        return catalogMapper.toSupplierResponse(findById(id));
    }

    @Transactional
    public SupplierResponse update(Long id, SupplierRequest request) {
        Supplier supplier = findById(id);
        String name = request.name().trim();
        if (supplierRepository.existsByNameIgnoreCaseAndIdNot(name, id)) {
            throw new DuplicateResourceException("A supplier with name '" + name + "' already exists");
        }

        supplier.setName(name);
        supplier.setContactPerson(QueryUtils.trimToNull(request.contactPerson()));
        supplier.setEmail(QueryUtils.trimToNull(request.email()));
        supplier.setPhone(QueryUtils.trimToNull(request.phone()));
        supplier.setAddress(QueryUtils.trimToNull(request.address()));

        return catalogMapper.toSupplierResponse(supplierRepository.save(supplier));
    }

    @Transactional
    public void softDelete(Long id) {
        Supplier supplier = findById(id);
        if (productRepository.existsBySupplierIdAndActiveTrue(id)) {
            throw new ConflictException("Cannot delete supplier because it has active products");
        }
        supplier.setActive(false);
        supplierRepository.save(supplier);
    }

    @Transactional(readOnly = true)
    public List<ReorderSuggestionResponse> getReorderSuggestions(Long supplierId) {
        if (!supplierRepository.existsById(supplierId)) {
            throw new ResourceNotFoundException("Supplier", "id", supplierId);
        }
        return productRepository.findLowStockProductsBySupplier(supplierId).stream()
                .map(purchaseOrderMapper::toReorderSuggestionResponse)
                .toList();
    }

    private Supplier findById(Long id) {
        return supplierRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Supplier", "id", id));
    }
}
