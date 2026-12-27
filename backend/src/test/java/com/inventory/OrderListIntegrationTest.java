package com.inventory;

import com.inventory.dto.OrderSummaryResponse;
import com.inventory.dto.PageResponse;
import com.inventory.entity.OrderStatus;
import com.inventory.service.OrderService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;

import java.util.ArrayList;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

/** The order list compared with a plain SQL query that joins everything and sorts it, as the list did before. */
@SpringBootTest
@Transactional
class OrderListIntegrationTest extends AbstractMySqlIntegrationTest {

    private static final int ORDERS = 600;
    private static final String EMPLOYEE = "list-clerk@inventory.local";

    @Autowired
    private OrderService orderService;

    @Autowired
    private JdbcTemplate jdbc;

    private Long customerId;

    @BeforeEach
    void manyOrders() {
        TestDataHelper.clearDomainTables(jdbc);
        jdbc.update("INSERT INTO users (full_name, email, password_hash, role_id) "
                + "SELECT 'List Clerk', ?, 'unused', MIN(id) FROM roles", EMPLOYEE);
        for (int i = 0; i < 5; i++) {
            jdbc.update("INSERT INTO customers (name) VALUES (?)", i == 0 ? "Zebra 42 Stores" : "Buyer " + i);
        }
        customerId = jdbc.queryForObject("SELECT MIN(id) + 1 FROM customers", Long.class);

        List<Object[]> rows = new ArrayList<>();
        for (int i = 0; i < ORDERS; i++) {
            // Three orders share each second, and every seventh has no customer.
            rows.add(new Object[] {
                    "ORD-LIST-%05d".formatted(i), i % 7 == 0 ? null : i % 5, OrderStatus.values()[i % 3].name(),
                    i % 50, i % 50, i % 4 == 0 ? EMPLOYEE : "admin@inventory.local", i / 3});
        }
        jdbc.batchUpdate("INSERT INTO orders (order_number, customer_id, status, subtotal, total, created_by, created_at) "
                + "VALUES (?, (SELECT MIN(c.id) FROM customers c) + ?, ?, ?, ?, (SELECT u.id FROM users u WHERE u.email = ?), "
                + "TIMESTAMP('2026-01-01 00:00:00') + INTERVAL ? SECOND)", rows);
    }

    @ParameterizedTest(name = "{0} {1}: {2}")
    @DisplayName("Same orders in the same order as one joined and sorted query")
    @CsvSource(nullValues = "-", delimiter = '|', value = {
            "createdAt | DESC | -",
            "createdAt | ASC  | -",
            "total     | DESC | -",
            "status    | ASC  | -",
            "createdAt | DESC | status",
            "createdAt | DESC | customer",
            "createdAt | DESC | date",
            "createdAt | DESC | employee",
            "createdAt | DESC | number",
            "createdAt | DESC | name",
            "total     | ASC  | all",
    })
    void sameOrdersAsBefore(String field, Sort.Direction direction, String filter) {
        boolean all = "all".equals(filter);
        boolean byStatus = all || "status".equals(filter);
        boolean byCustomer = all || "customer".equals(filter);
        boolean byDate = all || "date".equals(filter);
        boolean byEmployee = all || "employee".equals(filter);
        String search = all || "number".equals(filter) ? "list-002" : "name".equals(filter) ? "42 STO" : null;

        List<String> where = new ArrayList<>(List.of("1 = 1"));
        List<Object> values = new ArrayList<>();
        if (byStatus) {
            where.add("o.status = 'COMPLETED'");
        }
        if (byCustomer) {
            where.add("c.id = " + customerId);
        }
        if (byDate) {
            where.add("o.created_at >= '2026-01-01 00:01:00' AND o.created_at <= '2026-01-01 00:05:00'");
        }
        if (byEmployee) {
            where.add("u.email = '" + EMPLOYEE + "'");
        }
        if (search != null) {
            where.add("(o.order_number LIKE ? OR c.name LIKE ?)");
            values.add("%" + search + "%");
            values.add("%" + search + "%");
        }
        String column = "createdAt".equals(field) ? "created_at" : field;
        List<Long> expected = jdbc.queryForList(
                "SELECT o.id FROM orders o LEFT JOIN customers c ON c.id = o.customer_id JOIN users u ON u.id = o.created_by "
                        + "WHERE " + String.join(" AND ", where)
                        + " ORDER BY o." + column + " " + direction + ", o.id " + direction,
                Long.class, values.toArray());
        assertThat(expected).isNotEmpty();

        List<Long> listed = new ArrayList<>();
        int page = 0;
        PageResponse<OrderSummaryResponse> answer;
        do {
            answer = orderService.listOrders(
                    byStatus ? OrderStatus.COMPLETED : null,
                    byCustomer ? customerId : null,
                    byDate ? "2026-01-01T00:01:00Z" : null,
                    byDate ? "2026-01-01T00:05:00Z" : null,
                    search,
                    byEmployee ? EMPLOYEE : "admin@inventory.local",
                    !byEmployee,
                    PageRequest.of(page, 100, Sort.by(direction, field)));
            assertThat(answer.totalElements()).isEqualTo(expected.size());
            answer.content().forEach(order -> listed.add(order.id()));
            page++;
        } while (page < answer.totalPages());

        assertThat(listed).containsExactlyElementsOf(expected);
    }

    @Test
    @DisplayName("Showing the newest 20 orders reads about 20 orders, and not all of them")
    void readsOnlyItsPage() {
        long before = rowsRead();
        PageResponse<OrderSummaryResponse> answer = newest(0);
        long read = rowsRead() - before;

        assertThat(answer.content()).hasSize(20);
        assertThat(answer.content()).allSatisfy(order -> assertThat(order.createdByEmail()).isNotBlank());
        // The count for the page numbers reads one index entry for each order. The page itself must add little to it.
        assertThat(read).isLessThan(ORDERS + 200L);
    }

    @Test
    @DisplayName("A page after the last one is empty and keeps the total")
    void pageAfterTheLast() {
        PageResponse<OrderSummaryResponse> answer = newest(500);
        assertThat(answer.content()).isEmpty();
        assertThat(answer.totalElements()).isEqualTo(ORDERS);
    }

    private PageResponse<OrderSummaryResponse> newest(int page) {
        return orderService.listOrders(null, null, null, null, null, "admin@inventory.local", true,
                PageRequest.of(page, 20, Sort.by(Sort.Direction.DESC, "createdAt")));
    }

    private long rowsRead() {
        return jdbc.query("SHOW SESSION STATUS LIKE 'Handler_read%'", (row, i) -> row.getLong(2))
                .stream().mapToLong(Long::longValue).sum();
    }
}
