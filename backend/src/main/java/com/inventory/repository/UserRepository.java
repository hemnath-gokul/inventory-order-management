package com.inventory.repository;

import com.inventory.entity.RoleName;
import com.inventory.entity.User;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.Optional;

@Repository
public interface UserRepository extends JpaRepository<User, Long> {

    Optional<User> findByEmailIgnoreCase(String email);

    boolean existsByEmailIgnoreCase(String email);

    long countByRoleNameAndEnabledTrue(RoleName roleName);

    @Query(
            value = """
                    SELECT u FROM User u
                    JOIN FETCH u.role
                    WHERE (:search IS NULL OR :search = ''
                           OR LOWER(u.fullName) LIKE LOWER(CONCAT('%', :search, '%'))
                           OR LOWER(u.email) LIKE LOWER(CONCAT('%', :search, '%')))
                    """,
            countQuery = """
                    SELECT COUNT(u) FROM User u
                    WHERE (:search IS NULL OR :search = ''
                           OR LOWER(u.fullName) LIKE LOWER(CONCAT('%', :search, '%'))
                           OR LOWER(u.email) LIKE LOWER(CONCAT('%', :search, '%')))
                    """
    )
    Page<User> searchUsers(@Param("search") String search, Pageable pageable);
}
