package com.inventory.service;

import com.inventory.dto.CategoryRequest;
import com.inventory.dto.CategoryResponse;
import com.inventory.dto.PageResponse;
import com.inventory.entity.Category;
import com.inventory.exception.ConflictException;
import com.inventory.exception.DuplicateResourceException;
import com.inventory.exception.ResourceNotFoundException;
import com.inventory.repository.CategoryRepository;
import com.inventory.repository.ProductRepository;
import com.inventory.util.CatalogMapper;
import com.inventory.util.QueryUtils;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.Set;

@Service
@RequiredArgsConstructor
public class CategoryService {

    private static final Set<String> ALLOWED_SORT_FIELDS = Set.of(
            "id", "name", "active", "createdAt", "updatedAt");

    private final CategoryRepository categoryRepository;
    private final ProductRepository productRepository;
    private final CatalogMapper catalogMapper;

    @Transactional
    public CategoryResponse create(CategoryRequest request) {
        String name = request.name().trim();
        if (categoryRepository.existsByNameIgnoreCase(name)) {
            throw new DuplicateResourceException("A category with name '" + name + "' already exists");
        }

        Category category = Category.builder()
                .name(name)
                .description(QueryUtils.trimToNull(request.description()))
                .active(true)
                .build();

        return catalogMapper.toCategoryResponse(categoryRepository.save(category));
    }

    @Transactional(readOnly = true)
    public PageResponse<CategoryResponse> list(String search, Boolean active, Pageable pageable) {
        Pageable safePageable = QueryUtils.sanitizePageable(pageable, ALLOWED_SORT_FIELDS, "name");
        Page<CategoryResponse> page = categoryRepository
                .searchCategories(QueryUtils.trimToNull(search), active, safePageable)
                .map(catalogMapper::toCategoryResponse);
        return PageResponse.from(page);
    }

    @Transactional(readOnly = true)
    public CategoryResponse getById(Long id) {
        return catalogMapper.toCategoryResponse(findById(id));
    }

    @Transactional
    public CategoryResponse update(Long id, CategoryRequest request) {
        Category category = findById(id);
        String name = request.name().trim();
        if (categoryRepository.existsByNameIgnoreCaseAndIdNot(name, id)) {
            throw new DuplicateResourceException("A category with name '" + name + "' already exists");
        }

        category.setName(name);
        category.setDescription(QueryUtils.trimToNull(request.description()));

        return catalogMapper.toCategoryResponse(categoryRepository.save(category));
    }

    @Transactional
    public void softDelete(Long id) {
        Category category = findById(id);
        if (productRepository.existsByCategoryIdAndActiveTrue(id)) {
            throw new ConflictException("Cannot delete category because it has active products");
        }
        category.setActive(false);
        categoryRepository.save(category);
    }

    private Category findById(Long id) {
        return categoryRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Category", "id", id));
    }
}
