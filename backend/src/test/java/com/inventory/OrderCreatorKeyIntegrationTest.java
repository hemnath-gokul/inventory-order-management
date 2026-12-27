package com.inventory;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/** DATA-001. The fault only shows on MySQL 9.6 and later: {@code -Dtest.mysql.image=mysql:9}. */
@SpringBootTest
@Transactional
class OrderCreatorKeyIntegrationTest extends AbstractMySqlIntegrationTest {

    private static final long NOBODY = 999_999;

    @Autowired
    private JdbcTemplate jdbc;

    private long admin;

    @BeforeEach
    void setUp() {
        TestDataHelper.clearDomainTables(jdbc);
        admin = jdbc.queryForObject("SELECT id FROM users WHERE email = 'admin@inventory.local'", Long.class);
    }

    @Test
    @DisplayName("The database refuses an order of an unknown user, with and without a key")
    void unknownCreatorIsRefused() {
        assertThatThrownBy(() -> insert("A", NOBODY, null)).isInstanceOf(DataIntegrityViolationException.class);
        assertThatThrownBy(() -> insert("B", NOBODY, "key-1")).isInstanceOf(DataIntegrityViolationException.class);

        insert("C", admin, null);
        assertThatThrownBy(() -> jdbc.update("UPDATE orders SET created_by = ? WHERE order_number = 'C'", NOBODY))
                .isInstanceOf(DataIntegrityViolationException.class);
        assertThatThrownBy(() -> jdbc.update("DELETE FROM users WHERE id = ?", admin))
                .isInstanceOf(DataIntegrityViolationException.class);
    }

    @Test
    @DisplayName("Still one order for each user and key, under the same name, and many without a key")
    void keyStaysUnique() {
        insert("A", admin, "key-1");
        assertThatThrownBy(() -> insert("B", admin, "key-1"))
                .isInstanceOf(DuplicateKeyException.class)
                .hasMessageContaining("uk_orders_created_by_idempotency_key");
        assertThatCode(() -> {
            insert("C", admin, null);
            insert("D", admin, null);
        }).doesNotThrowAnyException();
    }

    @Test
    @DisplayName("No first index of a foreign key has a second column that can be empty")
    void everyForeignKeyHasAUsableIndex() {
        // MySQL uses the first index that starts with the column, in the order in which they are listed.
        List<String> unsafe = jdbc.queryForList("""
                SELECT CONCAT(k.table_name, '.', k.column_name)
                FROM information_schema.key_column_usage k
                WHERE k.table_schema = DATABASE() AND k.referenced_table_name IS NOT NULL
                  AND NOT EXISTS (
                      SELECT 1 FROM information_schema.statistics s
                      WHERE s.table_schema = k.table_schema AND s.table_name = k.table_name
                        AND s.seq_in_index = 1 AND s.column_name = k.column_name
                        AND NOT EXISTS (
                            SELECT 1 FROM information_schema.statistics n
                            WHERE n.table_schema = s.table_schema AND n.table_name = s.table_name
                              AND n.index_name = s.index_name AND n.seq_in_index > 1 AND n.nullable = 'YES'))
                """, String.class);
        assertThat(unsafe).isEmpty();
    }

    private void insert(String number, long createdBy, String key) {
        jdbc.update("INSERT INTO orders (order_number, status, subtotal, total, created_by, idempotency_key) "
                + "VALUES (?, 'PENDING', 1, 1, ?, ?)", number, createdBy, key);
    }
}
