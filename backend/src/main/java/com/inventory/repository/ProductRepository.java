package com.inventory.repository;

import com.inventory.entity.Product;
import jakarta.persistence.LockModeType;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface ProductRepository extends JpaRepository<Product, Long> {

    boolean existsBySkuIgnoreCase(String sku);

    boolean existsBySkuIgnoreCaseAndIdNot(String sku, Long id);

    boolean existsByCategoryIdAndNameIgnoreCase(Long categoryId, String name);

    boolean existsByCategoryIdAndNameIgnoreCaseAndIdNot(Long categoryId, String name, Long id);

    boolean existsByCategoryIdAndActiveTrue(Long categoryId);

    boolean existsBySupplierIdAndActiveTrue(Long supplierId);

    @EntityGraph(attributePaths = {"category", "supplier"})
    Optional<Product> findWithDetailsById(Long id);

    @Query(
            value = """
                    SELECT p FROM Product p
                    JOIN FETCH p.category
                    LEFT JOIN FETCH p.supplier
                    WHERE (:search IS NULL OR :search = ''
                           OR LOWER(p.name) LIKE LOWER(CONCAT('%', :search, '%'))
                           OR LOWER(p.sku) LIKE LOWER(CONCAT('%', :search, '%')))
                      AND (:categoryId IS NULL OR p.category.id = :categoryId)
                      AND (:supplierId IS NULL OR p.supplier.id = :supplierId)
                      AND (:active IS NULL OR p.active = :active)
                      AND (:lowStockOnly = false OR p.quantity <= p.reorderLevel)
                    """,
            countQuery = """
                    SELECT COUNT(p) FROM Product p
                    WHERE (:search IS NULL OR :search = ''
                           OR LOWER(p.name) LIKE LOWER(CONCAT('%', :search, '%'))
                           OR LOWER(p.sku) LIKE LOWER(CONCAT('%', :search, '%')))
                      AND (:categoryId IS NULL OR p.category.id = :categoryId)
                      AND (:supplierId IS NULL OR p.supplier.id = :supplierId)
                      AND (:active IS NULL OR p.active = :active)
                      AND (:lowStockOnly = false OR p.quantity <= p.reorderLevel)
                    """
    )
    Page<Product> searchProducts(
            @Param("search") String search,
            @Param("categoryId") Long categoryId,
            @Param("supplierId") Long supplierId,
            @Param("active") Boolean active,
            @Param("lowStockOnly") boolean lowStockOnly,
            Pageable pageable);

    @Query(
            value = """
                    SELECT p FROM Product p
                    JOIN FETCH p.category
                    WHERE p.active = true
                      AND (:search IS NULL OR :search = ''
                           OR LOWER(p.name) LIKE LOWER(CONCAT('%', :search, '%'))
                           OR LOWER(p.sku) LIKE LOWER(CONCAT('%', :search, '%')))
                      AND (:categoryId IS NULL OR p.category.id = :categoryId)
                      AND (:status IS NULL
                           OR (:status = 'OUT_OF_STOCK' AND p.quantity <= 0)
                           OR (:status = 'LOW' AND p.quantity > 0 AND p.quantity <= p.reorderLevel)
                           OR (:status = 'IN_STOCK' AND p.quantity > p.reorderLevel))
                    """,
            countQuery = """
                    SELECT COUNT(p) FROM Product p
                    WHERE p.active = true
                      AND (:search IS NULL OR :search = ''
                           OR LOWER(p.name) LIKE LOWER(CONCAT('%', :search, '%'))
                           OR LOWER(p.sku) LIKE LOWER(CONCAT('%', :search, '%')))
                      AND (:categoryId IS NULL OR p.category.id = :categoryId)
                      AND (:status IS NULL
                           OR (:status = 'OUT_OF_STOCK' AND p.quantity <= 0)
                           OR (:status = 'LOW' AND p.quantity > 0 AND p.quantity <= p.reorderLevel)
                           OR (:status = 'IN_STOCK' AND p.quantity > p.reorderLevel))
                    """
    )
    Page<Product> searchInventory(
            @Param("search") String search,
            @Param("categoryId") Long categoryId,
            @Param("status") String status,
            Pageable pageable);

    @Query("""
            SELECT p FROM Product p
            WHERE p.active = true
              AND p.lowStockAlerted = false
              AND p.quantity <= p.reorderLevel
            """)
    List<Product> findLowStockProductsNeedingAlert();

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT p FROM Product p WHERE p.id IN :ids ORDER BY p.id ASC")
    List<Product> findAllByIdInOrderByIdAscForUpdate(@Param("ids") List<Long> ids);

    @Query("""
            SELECT p FROM Product p
            JOIN FETCH p.category
            WHERE p.active = true
              AND p.supplier.id = :supplierId
              AND p.quantity <= p.reorderLevel
            ORDER BY (p.reorderLevel - p.quantity) DESC, p.name ASC
            """)
    List<Product> findLowStockProductsBySupplier(@Param("supplierId") Long supplierId);

    @Query(
            value = """
                    SELECT p FROM Product p
                    JOIN FETCH p.category
                    LEFT JOIN FETCH p.supplier
                    WHERE p.active = true
                      AND p.quantity <= p.reorderLevel
                    """,
            countQuery = """
                    SELECT COUNT(p) FROM Product p
                    WHERE p.active = true
                      AND p.quantity <= p.reorderLevel
                    """
    )
    Page<Product> findLowStockProducts(Pageable pageable);

    @Query(
            value = """
                    SELECT p FROM Product p
                    JOIN FETCH p.category
                    WHERE p.active = true
                    """,
            countQuery = """
                    SELECT COUNT(p) FROM Product p
                    WHERE p.active = true
                    """
    )
    Page<Product> findActiveProductsForValuation(Pageable pageable);

    @Query("""
            SELECT p FROM Product p
            JOIN FETCH p.category
            WHERE p.active = true
            ORDER BY p.name ASC
            """)
    List<Product> findAllActiveForValuationExport();
}
