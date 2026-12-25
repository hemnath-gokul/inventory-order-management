package com.inventory.service;

import com.inventory.config.BusinessClock;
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
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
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
        reportService = new ReportService(reportRepository, productRepository,
                new BusinessClock(Clock.systemUTC(), ZoneId.of("Asia/Kolkata")));
    }

    @Test
    void getDashboardSummary_countsTodayAndThisMonthInIndiaTime() {
        // 1 Dec 2026, 02:00 IST is still 30 Nov 20:30 UTC: the dashboard must already show 1 Dec.
        Clock clock = Clock.fixed(Instant.parse("2026-11-30T20:30:00Z"), ZoneOffset.UTC);
        ReportService service = new ReportService(reportRepository, productRepository,
                new BusinessClock(clock, ZoneId.of("Asia/Kolkata")));
        when(reportRepository.getCompletedSalesAggregate(any(), any()))
                .thenReturn(new ReportRepository.SalesPeriodAggregate(0L, BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO));
        when(reportRepository.getDashboardCounts(any(), any()))
                .thenReturn(new ReportRepository.DashboardCountsAggregate(0L, 0L, 0L, 0L, BigDecimal.ZERO));

        service.getDashboardSummary(true);

        // Stored timestamps are UTC, so 1 Dec 00:00 IST is 30 Nov 18:30 UTC.
        LocalDateTime todayStartUtc = LocalDateTime.of(2026, 11, 30, 18, 30);
        LocalDateTime tomorrowStartUtc = LocalDateTime.of(2026, 12, 1, 18, 30);
        // On the 1st, "today" and "this month" are the same range, so sales are queried twice with it.
        verify(reportRepository, times(2)).getCompletedSalesAggregate(todayStartUtc, tomorrowStartUtc);
        verify(reportRepository).getDashboardCounts(todayStartUtc, tomorrowStartUtc);
    }

    @Test
    void getDashboardSummary_monthStartsOnTheFirstInIndiaTime() {
        Clock clock = Clock.fixed(Instant.parse("2026-12-12T03:00:00Z"), ZoneOffset.UTC);
        ReportService service = new ReportService(reportRepository, productRepository,
                new BusinessClock(clock, ZoneId.of("Asia/Kolkata")));
        when(reportRepository.getCompletedSalesAggregate(any(), any()))
                .thenReturn(new ReportRepository.SalesPeriodAggregate(0L, BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO));
        when(reportRepository.getDashboardCounts(any(), any()))
                .thenReturn(new ReportRepository.DashboardCountsAggregate(0L, 0L, 0L, 0L, BigDecimal.ZERO));

        service.getDashboardSummary(true);

        LocalDateTime tomorrowStartUtc = LocalDateTime.of(2026, 12, 12, 18, 30);
        verify(reportRepository).getCompletedSalesAggregate(LocalDateTime.of(2026, 12, 11, 18, 30), tomorrowStartUtc);
        verify(reportRepository).getCompletedSalesAggregate(LocalDateTime.of(2026, 11, 30, 18, 30), tomorrowStartUtc);
    }

    @Test
    void getDashboardSummary_hidesCostProfitAndValuationForEmployee() {
        when(reportRepository.getCompletedSalesAggregate(any(), any()))
                .thenReturn(new ReportRepository.SalesPeriodAggregate(
                        2L, new BigDecimal("330.00"), new BigDecimal("300.00"), new BigDecimal("180.00")));
        when(reportRepository.getDashboardCounts(any(), any()))
                .thenReturn(new ReportRepository.DashboardCountsAggregate(3L, 1L, 4L, 2L, new BigDecimal("5000.00")));

        DashboardSummaryResponse adminSummary = reportService.getDashboardSummary(true);
        assertThat(adminSummary.todayProfit()).isEqualByComparingTo("120.00");
        assertThat(adminSummary.totalInventoryValue()).isEqualByComparingTo("5000.00");

        DashboardSummaryResponse employeeSummary = reportService.getDashboardSummary(false);
        assertThat(employeeSummary.todaySales()).isEqualByComparingTo("330.00");
        assertThat(employeeSummary.todayCost()).isNull();
        assertThat(employeeSummary.todayProfit()).isNull();
        assertThat(employeeSummary.monthCost()).isNull();
        assertThat(employeeSummary.monthProfit()).isNull();
        assertThat(employeeSummary.totalInventoryValue()).isNull();
    }

    @Test
    void getSalesReport_rejectsInvalidDateRanges() {
        LocalDate today = LocalDate.of(2026, 12, 23);

        assertThatThrownBy(() -> reportService.getSalesReport(today, today.minusDays(1), SalesGroupBy.DAY))
                .isInstanceOf(BadRequestException.class)
                .hasMessageContaining("on or before");

        assertThatThrownBy(() -> reportService.getSalesReport(today.minusDays(400), today, SalesGroupBy.MONTH))
                .isInstanceOf(BadRequestException.class)
                .hasMessageContaining("366");
    }

    @Test
    void exportSalesCsv_formatsHeaderAndRowsCleanly() {
        when(reportRepository.getSalesReport(any(), any(), any(), any()))
                .thenReturn(List.of(new SalesReportRowResponse(
                        "2026-12-11",
                        2L,
                        new BigDecimal("220.00"),
                        new BigDecimal("110.00"),
                        new BigDecimal("120.00"),
                        new BigDecimal("80.00"),
                        new BigDecimal("200.00"),
                        new BigDecimal("20.00"))));

        String csv = new String(
                reportService.exportSalesCsv(LocalDate.of(2026, 12, 1), LocalDate.of(2026, 12, 11), SalesGroupBy.DAY),
                StandardCharsets.UTF_8);

        assertThat(csv).contains("Period,Order Count,Revenue,Average Order Value,Cost,Profit,Net Sales,Tax");
        assertThat(csv).contains("2026-12-11,2,220.00,110.00,120.00,80.00,200.00,20.00");
    }

    @Test
    void exportSalesCsv_keepsALossAsANegativeNumber() {
        when(reportRepository.getSalesReport(any(), any(), any(), any()))
                .thenReturn(List.of(new SalesReportRowResponse(
                        "2026-12-11", 1L, new BigDecimal("50.00"), new BigDecimal("50.00"),
                        new BigDecimal("80.00"), new BigDecimal("-35.00"),
                        new BigDecimal("45.00"), new BigDecimal("5.00"))));

        String csv = new String(
                reportService.exportSalesCsv(LocalDate.of(2026, 12, 11), LocalDate.of(2026, 12, 11), SalesGroupBy.DAY),
                StandardCharsets.UTF_8);

        assertThat(csv).endsWith("2026-12-11,1,50.00,50.00,80.00,-35.00,45.00,5.00\n");
    }
}
