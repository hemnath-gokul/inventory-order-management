package com.inventory.service;

import com.inventory.config.BusinessClock;
import com.inventory.dto.CategorySalesReportResponse;
import com.inventory.dto.DashboardSummaryResponse;
import com.inventory.dto.InventoryValuationResponse;
import com.inventory.dto.LowStockReportResponse;
import com.inventory.dto.PageResponse;
import com.inventory.dto.SalesGroupBy;
import com.inventory.dto.SalesReportRowResponse;
import com.inventory.dto.TopProductReportResponse;
import com.inventory.entity.Product;
import com.inventory.entity.StockStatus;
import com.inventory.exception.BadRequestException;
import com.inventory.repository.ProductRepository;
import com.inventory.repository.ReportRepository;
import com.inventory.util.CsvText;
import com.inventory.util.GrossProfit;
import com.inventory.util.QueryUtils;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Set;

@Service
@RequiredArgsConstructor
public class ReportService {

    private static final int MAX_DATE_RANGE_DAYS = 366;
    private static final int DEFAULT_RANGE_DAYS = 29;
    private static final int MAX_TOP_PRODUCTS_LIMIT = 100;
    private static final Set<String> PRODUCT_ALLOWED_SORT_FIELDS = Set.of(
            "id", "sku", "name", "quantity", "reorderLevel", "unitPrice");

    private final ReportRepository reportRepository;
    private final ProductRepository productRepository;
    private final BusinessClock businessClock;

    @Transactional(readOnly = true)
    public DashboardSummaryResponse getDashboardSummary(boolean isAdmin) {
        // "Today" and "this month" follow the business time zone; stored timestamps are UTC.
        LocalDate today = businessClock.today();
        LocalDateTime todayStart = businessClock.startOfDayUtc(today);
        LocalDateTime tomorrowStart = businessClock.startOfDayUtc(today.plusDays(1));
        LocalDateTime monthStart = businessClock.startOfDayUtc(today.withDayOfMonth(1));

        var todaySales = reportRepository.getCompletedSalesAggregate(todayStart, tomorrowStart);
        var monthSales = reportRepository.getCompletedSalesAggregate(monthStart, tomorrowStart);
        var counts = reportRepository.getDashboardCounts(todayStart, tomorrowStart);

        BigDecimal todayCost = isAdmin ? todaySales.cost() : null;
        BigDecimal todayProfit = isAdmin ? GrossProfit.of(todaySales.netSales(), todaySales.cost()) : null;
        BigDecimal monthCost = isAdmin ? monthSales.cost() : null;
        BigDecimal monthProfit = isAdmin ? GrossProfit.of(monthSales.netSales(), monthSales.cost()) : null;
        BigDecimal inventoryValue = isAdmin ? counts.totalInventoryValue() : null;

        return new DashboardSummaryResponse(
                todaySales.revenue(),
                monthSales.revenue(),
                counts.ordersToday(),
                counts.pendingOrders(),
                counts.lowStockCount(),
                counts.outOfStockCount(),
                todayCost,
                todayProfit,
                monthCost,
                monthProfit,
                inventoryValue);
    }

    @Transactional(readOnly = true)
    public List<SalesReportRowResponse> getSalesReport(LocalDate from, LocalDate to, SalesGroupBy groupBy) {
        DateRange range = validateAndResolveRange(from, to);
        SalesGroupBy resolvedGroup = groupBy != null ? groupBy : SalesGroupBy.DAY;
        return reportRepository.getSalesReport(range.fromStart(), range.toExclusive(), resolvedGroup, businessClock.zone());
    }

    @Transactional(readOnly = true)
    public List<TopProductReportResponse> getTopProducts(LocalDate from, LocalDate to, int limit) {
        if (limit < 1 || limit > MAX_TOP_PRODUCTS_LIMIT) {
            throw new BadRequestException("Limit must be between 1 and " + MAX_TOP_PRODUCTS_LIMIT);
        }
        DateRange range = validateAndResolveRange(from, to);
        return reportRepository.getTopProducts(range.fromStart(), range.toExclusive(), limit);
    }

    @Transactional(readOnly = true)
    public List<CategorySalesReportResponse> getSalesByCategory(LocalDate from, LocalDate to) {
        DateRange range = validateAndResolveRange(from, to);
        return reportRepository.getSalesByCategory(range.fromStart(), range.toExclusive());
    }

    @Transactional(readOnly = true)
    public PageResponse<LowStockReportResponse> getLowStockReport(Pageable pageable) {
        Pageable safePageable = QueryUtils.sanitizePageable(
                pageable, ProductSorting.withCostForAdmins(PRODUCT_ALLOWED_SORT_FIELDS), "quantity");
        Page<LowStockReportResponse> page = productRepository
                .findLowStockProducts(safePageable)
                .map(this::toLowStockReport);
        return PageResponse.from(page);
    }

    @Transactional(readOnly = true)
    public PageResponse<InventoryValuationResponse> getInventoryValuation(Pageable pageable) {
        Pageable safePageable = QueryUtils.sanitizePageable(
                pageable, ProductSorting.withCostForAdmins(PRODUCT_ALLOWED_SORT_FIELDS), "name");
        Page<InventoryValuationResponse> page = productRepository
                .findActiveProductsForValuation(safePageable)
                .map(this::toInventoryValuation);
        return PageResponse.from(page);
    }

    @Transactional(readOnly = true)
    public byte[] exportSalesCsv(LocalDate from, LocalDate to, SalesGroupBy groupBy) {
        List<SalesReportRowResponse> rows = getSalesReport(from, to, groupBy);
        StringBuilder sb = new StringBuilder(
                "Period,Order Count,Revenue,Average Order Value,Cost,Profit,Net Sales,Tax\n");
        for (SalesReportRowResponse row : rows) {
            sb.append(CsvText.field(row.period())).append(',')
                    .append(row.orderCount()).append(',')
                    .append(row.revenue()).append(',')
                    .append(row.averageOrderValue()).append(',')
                    .append(row.cost()).append(',')
                    .append(row.profit()).append(',')
                    .append(row.netSales()).append(',')
                    .append(row.tax()).append('\n');
        }
        return sb.toString().getBytes(StandardCharsets.UTF_8);
    }

    @Transactional(readOnly = true)
    public byte[] exportInventoryValuationCsv() {
        List<InventoryValuationResponse> rows = productRepository.findAllActiveForValuationExport().stream()
                .map(this::toInventoryValuation)
                .toList();
        StringBuilder sb = new StringBuilder(
                "Product ID,SKU,Name,Category,Quantity,Cost Price,Unit Price,Total Cost Value,Total Retail Value\n");
        for (InventoryValuationResponse row : rows) {
            sb.append(row.productId()).append(',')
                    .append(CsvText.field(row.sku())).append(',')
                    .append(CsvText.field(row.name())).append(',')
                    .append(CsvText.field(row.categoryName())).append(',')
                    .append(row.quantity()).append(',')
                    .append(row.costPrice()).append(',')
                    .append(row.unitPrice()).append(',')
                    .append(row.totalCostValue()).append(',')
                    .append(row.totalRetailValue()).append('\n');
        }
        return sb.toString().getBytes(StandardCharsets.UTF_8);
    }

    private DateRange validateAndResolveRange(LocalDate from, LocalDate to) {
        LocalDate effectiveTo = to != null ? to : businessClock.today();
        BusinessClock.requireStorableYear(effectiveTo.getYear());
        LocalDate effectiveFrom = from != null ? from : effectiveTo.minusDays(DEFAULT_RANGE_DAYS);
        BusinessClock.requireStorableYear(effectiveFrom.getYear());

        if (effectiveFrom.isAfter(effectiveTo)) {
            throw new BadRequestException("'from' date must be on or before 'to' date");
        }
        if (ChronoUnit.DAYS.between(effectiveFrom, effectiveTo) > MAX_DATE_RANGE_DAYS) {
            throw new BadRequestException("Date range must not exceed " + MAX_DATE_RANGE_DAYS + " days");
        }
        return new DateRange(
                businessClock.startOfDayUtc(effectiveFrom),
                businessClock.startOfDayUtc(effectiveTo.plusDays(1)));
    }

    private LowStockReportResponse toLowStockReport(Product product) {
        int qty = product.getQuantity() != null ? product.getQuantity() : 0;
        int reorderLevel = product.getReorderLevel() != null ? product.getReorderLevel() : 0;
        return new LowStockReportResponse(
                product.getId(),
                product.getSku(),
                product.getName(),
                product.getCategory().getName(),
                product.getSupplier() != null ? product.getSupplier().getName() : null,
                qty,
                reorderLevel,
                StockStatus.from(qty, reorderLevel));
    }

    private InventoryValuationResponse toInventoryValuation(Product product) {
        int qty = product.getQuantity() != null ? product.getQuantity() : 0;
        BigDecimal costPrice = product.getCostPrice() != null
                ? product.getCostPrice().setScale(2, RoundingMode.HALF_UP)
                : BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP);
        BigDecimal unitPrice = product.getUnitPrice().setScale(2, RoundingMode.HALF_UP);
        BigDecimal qtyBd = BigDecimal.valueOf(qty);

        return new InventoryValuationResponse(
                product.getId(),
                product.getSku(),
                product.getName(),
                product.getCategory().getName(),
                qty,
                costPrice,
                unitPrice,
                costPrice.multiply(qtyBd).setScale(2, RoundingMode.HALF_UP),
                unitPrice.multiply(qtyBd).setScale(2, RoundingMode.HALF_UP));
    }

    private record DateRange(LocalDateTime fromStart, LocalDateTime toExclusive) {
    }
}
