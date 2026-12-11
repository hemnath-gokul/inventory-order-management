package com.inventory.service;

import com.inventory.dto.DashboardSummaryResponse;
import com.inventory.dto.SalesGroupBy;
import com.inventory.dto.SalesReportRowResponse;
import com.inventory.exception.BadRequestException;
import com.inventory.repository.ProductRepository;
import com.inventory.repository.ReportRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class ReportServiceTest {

    @Mock
    private ReportRepository reportRepository;

    @Mock
    private ProductRepository productRepository;

    private ReportService reportService;

    @BeforeEach
    void setUp() {
        reportService = new ReportService(reportRepository, productRepository);
    }

    @Test
    void getDashboardSummary_hidesCostProfitAndValuationForEmployee() {
        when(reportRepository.getCompletedSalesAggregate(any(), any()))
                .thenReturn(new ReportRepository.SalesPeriodAggregate(2L, new BigDecimal("300.00"), new BigDecimal("180.00")));
        when(reportRepository.getDashboardCounts(any(), any()))
                .thenReturn(new ReportRepository.DashboardCountsAggregate(3L, 1L, 4L, 2L, new BigDecimal("5000.00")));

        DashboardSummaryResponse adminSummary = reportService.getDashboardSummary(true);
        assertThat(adminSummary.todayProfit()).isEqualByComparingTo("120.00");
        assertThat(adminSummary.totalInventoryValue()).isEqualByComparingTo("5000.00");

        DashboardSummaryResponse employeeSummary = reportService.getDashboardSummary(false);
        assertThat(employeeSummary.todaySales()).isEqualByComparingTo("300.00");
        assertThat(employeeSummary.todayCost()).isNull();
        assertThat(employeeSummary.todayProfit()).isNull();
        assertThat(employeeSummary.monthCost()).isNull();
        assertThat(employeeSummary.monthProfit()).isNull();
        assertThat(employeeSummary.totalInventoryValue()).isNull();
    }

    @Test
    void getSalesReport_rejectsInvalidDateRanges() {
        LocalDate today = LocalDate.now();

        assertThatThrownBy(() -> reportService.getSalesReport(today, today.minusDays(1), SalesGroupBy.DAY))
                .isInstanceOf(BadRequestException.class)
                .hasMessageContaining("on or before");

        assertThatThrownBy(() -> reportService.getSalesReport(today.minusDays(400), today, SalesGroupBy.MONTH))
                .isInstanceOf(BadRequestException.class)
                .hasMessageContaining("366");
    }

    @Test
    void exportSalesCsv_formatsHeaderAndRowsCleanly() {
        when(reportRepository.getSalesReport(any(), any(), any()))
                .thenReturn(List.of(new SalesReportRowResponse(
                        "2026-12-11",
                        2L,
                        new BigDecimal("220.00"),
                        new BigDecimal("110.00"),
                        new BigDecimal("120.00"),
                        new BigDecimal("100.00"))));

        String csv = new String(
                reportService.exportSalesCsv(LocalDate.of(2026, 12, 1), LocalDate.of(2026, 12, 11), SalesGroupBy.DAY),
                StandardCharsets.UTF_8);

        assertThat(csv).contains("Period,Order Count,Revenue,Average Order Value,Cost,Profit");
        assertThat(csv).contains("2026-12-11,2,220.00,110.00,120.00,100.00");
    }
}
