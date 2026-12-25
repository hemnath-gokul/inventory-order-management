package com.inventory.repository;

import com.inventory.dto.CategorySalesReportResponse;
import com.inventory.dto.SalesGroupBy;
import com.inventory.dto.SalesReportRowResponse;
import com.inventory.dto.TopProductReportResponse;
import com.inventory.util.GrossProfit;
import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import jakarta.persistence.Query;
import org.springframework.stereotype.Repository;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.sql.Timestamp;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.time.zone.ZoneOffsetTransition;
import java.util.ArrayList;
import java.util.List;

@Repository
public class ReportRepository {

    /** Sales of an order after its discount and without the collected tax. */
    private static final String ORDER_NET_SALES = "o.subtotal - o.discount";

    /** The same for one line. The discount belongs to the whole order, so each line bears it by its value. */
    private static final String LINE_NET_SALES =
            "oi.line_total - COALESCE(o.discount * oi.line_total / NULLIF(o.subtotal, 0), 0)";

    @PersistenceContext
    private EntityManager entityManager;

    public SalesPeriodAggregate getCompletedSalesAggregate(LocalDateTime from, LocalDateTime toExclusive) {
        Object[] row = (Object[]) entityManager.createNativeQuery("""
                SELECT
                    COUNT(o.id),
                    COALESCE(SUM(o.total), 0.00),
                    COALESCE(SUM(%s), 0.00),
                    COALESCE((
                        SELECT SUM(oi.cost_price_snapshot * oi.quantity)
                        FROM order_items oi
                        JOIN orders o2 ON o2.id = oi.order_id
                        WHERE o2.status = 'COMPLETED'
                          AND o2.created_at >= :fromDt
                          AND o2.created_at < :toDt
                    ), 0.00)
                FROM orders o
                WHERE o.status = 'COMPLETED'
                  AND o.created_at >= :fromDt
                  AND o.created_at < :toDt
                """.formatted(ORDER_NET_SALES))
                .setParameter("fromDt", Timestamp.valueOf(from))
                .setParameter("toDt", Timestamp.valueOf(toExclusive))
                .getSingleResult();

        long count = ((Number) row[0]).longValue();
        BigDecimal revenue = toMoney(row[1]);
        BigDecimal netSales = toMoney(row[2]);
        BigDecimal cost = toMoney(row[3]);
        return new SalesPeriodAggregate(count, revenue, netSales, cost);
    }

    public DashboardCountsAggregate getDashboardCounts(LocalDateTime todayStart, LocalDateTime tomorrowStart) {
        Object[] row = (Object[]) entityManager.createNativeQuery("""
                SELECT
                    (SELECT COUNT(*) FROM orders o WHERE o.created_at >= :todayStart AND o.created_at < :tomorrowStart),
                    (SELECT COUNT(*) FROM orders o WHERE o.status = 'PENDING'),
                    (SELECT COUNT(*) FROM products p WHERE p.active = true AND p.quantity > 0 AND p.quantity <= p.reorder_level),
                    (SELECT COUNT(*) FROM products p WHERE p.active = true AND p.quantity <= 0),
                    (SELECT COALESCE(SUM(p.quantity * COALESCE(p.cost_price, 0.00)), 0.00) FROM products p WHERE p.active = true)
                """)
                .setParameter("todayStart", Timestamp.valueOf(todayStart))
                .setParameter("tomorrowStart", Timestamp.valueOf(tomorrowStart))
                .getSingleResult();

        return new DashboardCountsAggregate(
                ((Number) row[0]).longValue(),
                ((Number) row[1]).longValue(),
                ((Number) row[2]).longValue(),
                ((Number) row[3]).longValue(),
                toMoney(row[4]));
    }

    /**
     * Groups completed sales by calendar period in {@code zone}. Stored values are UTC, so each one is
     * shifted by the zone's offset first. The offsets come from Java because MySQL's CONVERT_TZ returns
     * NULL for named zones when its time zone tables are not loaded.
     */
    @SuppressWarnings("unchecked")
    public List<SalesReportRowResponse> getSalesReport(
            LocalDateTime from,
            LocalDateTime toExclusive,
            SalesGroupBy groupBy,
            ZoneId zone) {
        List<ZoneOffsetTransition> offsetChanges = offsetChanges(from, toExclusive, zone);
        String localTime = "DATE_ADD(o.created_at, INTERVAL " + offsetSecondsSql(offsetChanges.size()) + " SECOND)";
        String periodExpr = switch (groupBy) {
            case DAY -> "DATE_FORMAT(" + localTime + ", '%Y-%m-%d')";
            case WEEK -> "DATE_FORMAT(" + localTime + ", '%x-W%v')";
            case MONTH -> "DATE_FORMAT(" + localTime + ", '%Y-%m')";
        };

        String sql = """
                SELECT
                    %s AS period_label,
                    COUNT(o.id) AS order_count,
                    COALESCE(SUM(o.total), 0.00) AS revenue,
                    COALESCE(SUM(oc.order_cost), 0.00) AS cost,
                    COALESCE(SUM(%s), 0.00) AS net_sales,
                    COALESCE(SUM(o.tax), 0.00) AS tax
                FROM orders o
                LEFT JOIN (
                    SELECT oi.order_id, SUM(oi.cost_price_snapshot * oi.quantity) AS order_cost
                    FROM order_items oi
                    JOIN orders o2 ON o2.id = oi.order_id
                    WHERE o2.status = 'COMPLETED'
                      AND o2.created_at >= :fromDt
                      AND o2.created_at < :toDt
                    GROUP BY oi.order_id
                ) oc ON oc.order_id = o.id
                WHERE o.status = 'COMPLETED'
                  AND o.created_at >= :fromDt
                  AND o.created_at < :toDt
                GROUP BY period_label
                ORDER BY period_label ASC
                """.formatted(periodExpr, ORDER_NET_SALES);

        Query query = entityManager.createNativeQuery(sql)
                .setParameter("fromDt", Timestamp.valueOf(from))
                .setParameter("toDt", Timestamp.valueOf(toExclusive))
                .setParameter("offset0", zone.getRules().getOffset(from.toInstant(ZoneOffset.UTC)).getTotalSeconds());
        for (int i = 0; i < offsetChanges.size(); i++) {
            ZoneOffsetTransition change = offsetChanges.get(i);
            query.setParameter("change" + i, Timestamp.valueOf(
                    LocalDateTime.ofInstant(change.getInstant(), ZoneOffset.UTC)));
            query.setParameter("offset" + (i + 1), change.getOffsetAfter().getTotalSeconds());
        }
        List<Object[]> rows = query.getResultList();

        return rows.stream().map(row -> {
            String period = row[0].toString();
            long orderCount = ((Number) row[1]).longValue();
            BigDecimal revenue = toMoney(row[2]);
            BigDecimal cost = toMoney(row[3]);
            BigDecimal avg = orderCount > 0
                    ? revenue.divide(BigDecimal.valueOf(orderCount), 2, RoundingMode.HALF_UP)
                    : BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP);
            BigDecimal netSales = toMoney(row[4]);
            BigDecimal tax = toMoney(row[5]);
            return new SalesReportRowResponse(
                    period, orderCount, revenue, avg, cost, GrossProfit.of(netSales, cost), netSales, tax);
        }).toList();
    }

    @SuppressWarnings("unchecked")
    public List<TopProductReportResponse> getTopProducts(LocalDateTime from, LocalDateTime toExclusive, int limit) {
        List<Object[]> rows = entityManager.createNativeQuery("""
                SELECT
                    p.id,
                    p.sku,
                    p.name,
                    c.name,
                    COALESCE(SUM(oi.quantity), 0) AS units_sold,
                    COALESCE(SUM(oi.line_total), 0.00) AS revenue,
                    COALESCE(SUM(oi.cost_price_snapshot * oi.quantity), 0.00) AS cost,
                    COALESCE(SUM(%s), 0.00) AS net_sales
                FROM order_items oi
                JOIN orders o ON o.id = oi.order_id
                JOIN products p ON p.id = oi.product_id
                JOIN categories c ON c.id = p.category_id
                WHERE o.status = 'COMPLETED'
                  AND o.created_at >= :fromDt
                  AND o.created_at < :toDt
                GROUP BY p.id, p.sku, p.name, c.name
                ORDER BY revenue DESC, units_sold DESC
                """.formatted(LINE_NET_SALES))
                .setParameter("fromDt", Timestamp.valueOf(from))
                .setParameter("toDt", Timestamp.valueOf(toExclusive))
                .setMaxResults(limit)
                .getResultList();

        return rows.stream().map(row -> {
            BigDecimal revenue = toMoney(row[5]);
            BigDecimal cost = toMoney(row[6]);
            BigDecimal netSales = toMoney(row[7]);
            return new TopProductReportResponse(
                    ((Number) row[0]).longValue(),
                    row[1].toString(),
                    row[2].toString(),
                    row[3].toString(),
                    ((Number) row[4]).longValue(),
                    revenue,
                    cost,
                    GrossProfit.of(netSales, cost),
                    netSales);
        }).toList();
    }

    @SuppressWarnings("unchecked")
    public List<CategorySalesReportResponse> getSalesByCategory(LocalDateTime from, LocalDateTime toExclusive) {
        List<Object[]> rows = entityManager.createNativeQuery("""
                SELECT
                    c.id,
                    c.name,
                    COALESCE(SUM(oi.quantity), 0) AS units_sold,
                    COUNT(DISTINCT o.id) AS order_count,
                    COALESCE(SUM(oi.line_total), 0.00) AS revenue,
                    COALESCE(SUM(oi.cost_price_snapshot * oi.quantity), 0.00) AS cost,
                    COALESCE(SUM(%s), 0.00) AS net_sales
                FROM order_items oi
                JOIN orders o ON o.id = oi.order_id
                JOIN products p ON p.id = oi.product_id
                JOIN categories c ON c.id = p.category_id
                WHERE o.status = 'COMPLETED'
                  AND o.created_at >= :fromDt
                  AND o.created_at < :toDt
                GROUP BY c.id, c.name
                ORDER BY revenue DESC
                """.formatted(LINE_NET_SALES))
                .setParameter("fromDt", Timestamp.valueOf(from))
                .setParameter("toDt", Timestamp.valueOf(toExclusive))
                .getResultList();

        return rows.stream().map(row -> {
            BigDecimal revenue = toMoney(row[4]);
            BigDecimal cost = toMoney(row[5]);
            BigDecimal netSales = toMoney(row[6]);
            return new CategorySalesReportResponse(
                    ((Number) row[0]).longValue(),
                    row[1].toString(),
                    ((Number) row[2]).longValue(),
                    ((Number) row[3]).longValue(),
                    revenue,
                    cost,
                    GrossProfit.of(netSales, cost),
                    netSales);
        }).toList();
    }

    /** Daylight saving changes inside the range. India has none. */
    private static List<ZoneOffsetTransition> offsetChanges(
            LocalDateTime from, LocalDateTime toExclusive, ZoneId zone) {
        List<ZoneOffsetTransition> changes = new ArrayList<>();
        Instant end = toExclusive.toInstant(ZoneOffset.UTC);
        ZoneOffsetTransition next = zone.getRules().nextTransition(from.toInstant(ZoneOffset.UTC));
        while (next != null && next.getInstant().isBefore(end)) {
            changes.add(next);
            next = zone.getRules().nextTransition(next.getInstant());
        }
        return changes;
    }

    private static String offsetSecondsSql(int changeCount) {
        if (changeCount == 0) {
            return ":offset0";
        }
        StringBuilder sql = new StringBuilder("CASE");
        for (int i = 0; i < changeCount; i++) {
            sql.append(" WHEN o.created_at < :change").append(i).append(" THEN :offset").append(i);
        }
        return sql.append(" ELSE :offset").append(changeCount).append(" END").toString();
    }

    private BigDecimal toMoney(Object value) {
        if (value == null) {
            return BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP);
        }
        if (value instanceof BigDecimal bd) {
            return bd.setScale(2, RoundingMode.HALF_UP);
        }
        return new BigDecimal(value.toString()).setScale(2, RoundingMode.HALF_UP);
    }

    public record SalesPeriodAggregate(long orderCount, BigDecimal revenue, BigDecimal netSales, BigDecimal cost) {
    }

    public record DashboardCountsAggregate(
            long ordersToday,
            long pendingOrders,
            long lowStockCount,
            long outOfStockCount,
            BigDecimal totalInventoryValue
    ) {
    }
}
