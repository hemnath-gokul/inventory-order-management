package com.inventory.repository;

import com.inventory.entity.MovementType;
import com.inventory.entity.StockMovement;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.time.LocalDateTime;

@Repository
public interface StockMovementRepository extends JpaRepository<StockMovement, Long> {

    @Query(
            value = """
                    SELECT m FROM StockMovement m
                    JOIN FETCH m.product
                    JOIN FETCH m.createdBy
                    WHERE m.product.id = :productId
                      AND (:type IS NULL OR m.type = :type)
                      AND (:from IS NULL OR m.createdAt >= :from)
                      AND (:to IS NULL OR m.createdAt <= :to)
                    """,
            countQuery = """
                    SELECT COUNT(m) FROM StockMovement m
                    WHERE m.product.id = :productId
                      AND (:type IS NULL OR m.type = :type)
                      AND (:from IS NULL OR m.createdAt >= :from)
                      AND (:to IS NULL OR m.createdAt <= :to)
                    """
    )
    Page<StockMovement> findMovements(
            @Param("productId") Long productId,
            @Param("type") MovementType type,
            @Param("from") LocalDateTime from,
            @Param("to") LocalDateTime to,
            Pageable pageable);
}
