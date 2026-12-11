package com.inventory.repository;

import com.inventory.entity.Notification;
import com.inventory.entity.NotificationType;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.Optional;

@Repository
public interface NotificationRepository extends JpaRepository<Notification, Long> {

    boolean existsByProductIdAndTypeAndReadFalse(Long productId, NotificationType type);

    long countByReadFalse();

    @EntityGraph(attributePaths = "product")
    Optional<Notification> findWithProductById(Long id);

    @Query(
            value = """
                    SELECT n FROM Notification n
                    JOIN FETCH n.product
                    WHERE (:unreadOnly = false OR n.read = false)
                    """,
            countQuery = """
                    SELECT COUNT(n) FROM Notification n
                    WHERE (:unreadOnly = false OR n.read = false)
                    """
    )
    Page<Notification> findNotifications(@Param("unreadOnly") boolean unreadOnly, Pageable pageable);

    @Modifying
    @Query("UPDATE Notification n SET n.read = true WHERE n.read = false")
    int markAllAsRead();
}
