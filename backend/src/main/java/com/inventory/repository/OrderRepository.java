package com.inventory.repository;

import com.inventory.entity.Order;
import com.inventory.entity.OrderStatus;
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
public interface OrderRepository extends JpaRepository<Order, Long> {

    @EntityGraph(attributePaths = {"customer", "createdBy", "items", "items.product"})
    Optional<Order> findWithDetailsById(Long id);

    @EntityGraph(attributePaths = {"customer", "createdBy", "items", "items.product"})
    Optional<Order> findWithDetailsByCreatedByIdAndIdempotencyKey(Long createdById, String idempotencyKey);

    @Query(
            value = """
                    SELECT o FROM Order o
                    LEFT JOIN FETCH o.customer c
                    JOIN FETCH o.createdBy cb
                    WHERE (:status IS NULL OR o.status = :status)
                      AND (:customerId IS NULL OR c.id = :customerId)
                      AND (:dateFrom IS NULL OR o.createdAt >= :dateFrom)
                      AND (:dateTo IS NULL OR o.createdAt <= :dateTo)
                      AND (:createdByEmail IS NULL OR LOWER(cb.email) = LOWER(:createdByEmail))
                      AND (:search IS NULL OR :search = ''
                           OR LOWER(o.orderNumber) LIKE LOWER(CONCAT('%', :search, '%'))
                           OR (c IS NOT NULL AND LOWER(c.name) LIKE LOWER(CONCAT('%', :search, '%'))))
                    """,
            countQuery = """
                    SELECT COUNT(o) FROM Order o
                    LEFT JOIN o.customer c
                    JOIN o.createdBy cb
                    WHERE (:status IS NULL OR o.status = :status)
                      AND (:customerId IS NULL OR c.id = :customerId)
                      AND (:dateFrom IS NULL OR o.createdAt >= :dateFrom)
                      AND (:dateTo IS NULL OR o.createdAt <= :dateTo)
                      AND (:createdByEmail IS NULL OR LOWER(cb.email) = LOWER(:createdByEmail))
                      AND (:search IS NULL OR :search = ''
                           OR LOWER(o.orderNumber) LIKE LOWER(CONCAT('%', :search, '%'))
                           OR (c IS NOT NULL AND LOWER(c.name) LIKE LOWER(CONCAT('%', :search, '%'))))
                    """
    )
    Page<Order> searchOrders(
            @Param("status") OrderStatus status,
            @Param("customerId") Long customerId,
            @Param("dateFrom") LocalDateTime dateFrom,
            @Param("dateTo") LocalDateTime dateTo,
            @Param("search") String search,
            @Param("createdByEmail") String createdByEmail,
            Pageable pageable);
}
