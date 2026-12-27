package com.inventory.repository;

import com.inventory.entity.Order;
import com.inventory.entity.OrderStatus;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.time.LocalDateTime;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

@Repository
public interface OrderRepository extends JpaRepository<Order, Long> {

    @EntityGraph(attributePaths = {"customer", "createdBy", "items", "items.product"})
    Optional<Order> findWithDetailsById(Long id);

    @EntityGraph(attributePaths = {"customer", "createdBy", "items", "items.product"})
    Optional<Order> findWithDetailsByCreatedByIdAndIdempotencyKey(Long createdById, String idempotencyKey);

    /** The filters of the order list. Without a join, so MySQL can follow the index of the date. */
    String LIST_FILTERS = """
            WHERE (:status IS NULL OR o.status = :status)
              AND (:customerId IS NULL OR o.customer.id = :customerId)
              AND (:dateFrom IS NULL OR o.createdAt >= :dateFrom)
              AND (:dateTo IS NULL OR o.createdAt <= :dateTo)
              AND (:createdById IS NULL OR o.createdBy.id = :createdById)
              AND (:search IS NULL
                   OR LOWER(o.orderNumber) LIKE LOWER(CONCAT('%', :search, '%'))
                   OR o.customer.id IN (SELECT c.id FROM Customer c
                                        WHERE LOWER(c.name) LIKE LOWER(CONCAT('%', :search, '%'))))
            """;

    /** Only the ids of one page. {@link #findForListByIdIn} loads the rest, for these orders alone. */
    @Query("SELECT o.id FROM Order o " + LIST_FILTERS)
    List<Long> findPageOfIds(
            @Param("status") OrderStatus status,
            @Param("customerId") Long customerId,
            @Param("dateFrom") LocalDateTime dateFrom,
            @Param("dateTo") LocalDateTime dateTo,
            @Param("search") String search,
            @Param("createdById") Long createdById,
            Pageable pageable);

    @Query("SELECT COUNT(o.id) FROM Order o " + LIST_FILTERS)
    long countForList(
            @Param("status") OrderStatus status,
            @Param("customerId") Long customerId,
            @Param("dateFrom") LocalDateTime dateFrom,
            @Param("dateTo") LocalDateTime dateTo,
            @Param("search") String search,
            @Param("createdById") Long createdById);

    @EntityGraph(attributePaths = {"customer", "createdBy"})
    List<Order> findForListByIdIn(Collection<Long> ids);
}
