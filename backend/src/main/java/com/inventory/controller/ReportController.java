package com.inventory.controller;

import com.inventory.dto.CategorySalesReportResponse;
import com.inventory.dto.InventoryValuationResponse;
import com.inventory.dto.LowStockReportResponse;
import com.inventory.dto.PageResponse;
import com.inventory.dto.SalesGroupBy;
import com.inventory.dto.SalesReportRowResponse;
import com.inventory.dto.TopProductReportResponse;
import com.inventory.service.ReportService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springdoc.core.annotations.ParameterObject;
import org.springframework.data.domain.Pageable;
import org.springframework.data.web.PageableDefault;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.time.LocalDate;
import java.util.List;

@RestController
@RequestMapping("/api/reports")
@RequiredArgsConstructor
@Tag(name = "Reports", description = "Sales, product, category, low-stock, valuation, and CSV export reports")
public class ReportController {

    private final ReportService reportService;

    @GetMapping("/sales")
    @PreAuthorize("hasAnyRole('ADMIN', 'DEMO')")
    @Operation(summary = "Get sales report", description = "Returns revenue, order count, average order value, cost, and profit grouped by DAY, WEEK, or MONTH (ADMIN only).")
    public ResponseEntity<List<SalesReportRowResponse>> getSalesReport(
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
            @RequestParam(defaultValue = "DAY") SalesGroupBy groupBy) {
        return ResponseEntity.ok(reportService.getSalesReport(from, to, groupBy));
    }

    @GetMapping(value = "/sales", params = "format=csv")
    @PreAuthorize("hasAnyRole('ADMIN', 'DEMO')")
    @Operation(summary = "Export sales report as CSV (via ?format=csv)", description = "Downloads the sales report as CSV (ADMIN only).")
    public ResponseEntity<byte[]> exportSalesReportViaFormatParam(
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
            @RequestParam(defaultValue = "DAY") SalesGroupBy groupBy) {
        return csvResponse("sales-report.csv", reportService.exportSalesCsv(from, to, groupBy));
    }

    @GetMapping("/sales/export")
    @PreAuthorize("hasAnyRole('ADMIN', 'DEMO')")
    @Operation(summary = "Export sales report as CSV", description = "Downloads the sales report as CSV (ADMIN only).")
    public ResponseEntity<byte[]> exportSalesReport(
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
            @RequestParam(defaultValue = "DAY") SalesGroupBy groupBy) {
        return csvResponse("sales-report.csv", reportService.exportSalesCsv(from, to, groupBy));
    }

    @GetMapping("/top-products")
    @PreAuthorize("hasAnyRole('ADMIN', 'DEMO')")
    @Operation(summary = "Get top selling products", description = "Returns top products by revenue and units sold within the date range (ADMIN only).")
    public ResponseEntity<List<TopProductReportResponse>> getTopProducts(
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
            @RequestParam(defaultValue = "10") int limit) {
        return ResponseEntity.ok(reportService.getTopProducts(from, to, limit));
    }

    @GetMapping("/sales-by-category")
    @PreAuthorize("hasAnyRole('ADMIN', 'DEMO')")
    @Operation(summary = "Get sales by category", description = "Returns aggregated units sold, revenue, cost, and profit grouped by category (ADMIN only).")
    public ResponseEntity<List<CategorySalesReportResponse>> getSalesByCategory(
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to) {
        return ResponseEntity.ok(reportService.getSalesByCategory(from, to));
    }

    @GetMapping("/low-stock")
    @PreAuthorize("hasAnyRole('ADMIN', 'EMPLOYEE', 'DEMO')")
    @Operation(summary = "Get low-stock report", description = "Returns paged active products at or below their reorder level (ADMIN or EMPLOYEE).")
    public ResponseEntity<PageResponse<LowStockReportResponse>> getLowStock(
            @ParameterObject @PageableDefault(size = 20, sort = "quantity") Pageable pageable) {
        return ResponseEntity.ok(reportService.getLowStockReport(pageable));
    }

    @GetMapping("/inventory-valuation")
    @PreAuthorize("hasAnyRole('ADMIN', 'DEMO')")
    @Operation(summary = "Get inventory valuation report", description = "Returns paged active products with cost and retail valuation (ADMIN only).")
    public ResponseEntity<PageResponse<InventoryValuationResponse>> getInventoryValuation(
            @ParameterObject @PageableDefault(size = 20, sort = "name") Pageable pageable) {
        return ResponseEntity.ok(reportService.getInventoryValuation(pageable));
    }

    @GetMapping(value = "/inventory-valuation", params = "format=csv")
    @PreAuthorize("hasAnyRole('ADMIN', 'DEMO')")
    @Operation(summary = "Export inventory valuation as CSV (via ?format=csv)", description = "Downloads active inventory valuation as CSV (ADMIN only).")
    public ResponseEntity<byte[]> exportValuationViaFormatParam() {
        return csvResponse("inventory-valuation.csv", reportService.exportInventoryValuationCsv());
    }

    @GetMapping("/inventory-valuation/export")
    @PreAuthorize("hasAnyRole('ADMIN', 'DEMO')")
    @Operation(summary = "Export inventory valuation as CSV", description = "Downloads active inventory valuation as CSV (ADMIN only).")
    public ResponseEntity<byte[]> exportValuation() {
        return csvResponse("inventory-valuation.csv", reportService.exportInventoryValuationCsv());
    }

    private ResponseEntity<byte[]> csvResponse(String filename, byte[] content) {
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"" + filename + "\"")
                .contentType(MediaType.parseMediaType("text/csv"))
                .body(content);
    }
}
