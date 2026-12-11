package com.inventory.repository;

import com.inventory.entity.PurchaseOrder;
import com.inventory.entity.PurchaseOrderStatus;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.time.LocalDateTime;
import java.util.Optional;

@Repository
public interface PurchaseOrderRepository extends JpaRepository<PurchaseOrder, Long> {

    @EntityGraph(attributePaths = {"supplier", "createdBy", "items", "items.product"})
    Optional<PurchaseOrder> findWithDetailsById(Long id);

    @Query(
            value = """
                    SELECT po FROM PurchaseOrder po
                    JOIN FETCH po.supplier s
                    JOIN FETCH po.createdBy
                    WHERE (:status IS NULL OR po.status = :status)
                      AND (:supplierId IS NULL OR s.id = :supplierId)
                      AND (:dateFrom IS NULL OR po.createdAt >= :dateFrom)
                      AND (:dateTo IS NULL OR po.createdAt <= :dateTo)
                      AND (:search IS NULL OR :search = ''
                           OR LOWER(po.poNumber) LIKE LOWER(CONCAT('%', :search, '%'))
                           OR LOWER(s.name) LIKE LOWER(CONCAT('%', :search, '%')))
                    """,
            countQuery = """
                    SELECT COUNT(po) FROM PurchaseOrder po
                    JOIN po.supplier s
                    WHERE (:status IS NULL OR po.status = :status)
                      AND (:supplierId IS NULL OR s.id = :supplierId)
                      AND (:dateFrom IS NULL OR po.createdAt >= :dateFrom)
                      AND (:dateTo IS NULL OR po.createdAt <= :dateTo)
                      AND (:search IS NULL OR :search = ''
                           OR LOWER(po.poNumber) LIKE LOWER(CONCAT('%', :search, '%'))
                           OR LOWER(s.name) LIKE LOWER(CONCAT('%', :search, '%')))
                    """
    )
    Page<PurchaseOrder> searchPurchaseOrders(
            @Param("status") PurchaseOrderStatus status,
            @Param("supplierId") Long supplierId,
            @Param("dateFrom") LocalDateTime dateFrom,
            @Param("dateTo") LocalDateTime dateTo,
            @Param("search") String search,
            Pageable pageable);
}
