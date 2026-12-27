import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Alert,
  Box,
  Button,
  Chip,
  Grid2,
  MenuItem,
  Paper,
  Stack,
  Tab,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Tabs,
  TextField,
  Typography,
} from '@mui/material';
import DownloadOutlinedIcon from '@mui/icons-material/DownloadOutlined';
import { reportsApi } from '../api/reportsApi';
import type { InventoryValuationResponse, LowStockReportResponse, SalesGroupBy } from '../api/types';
import { DataTable, type DataTableColumn } from '../components/DataTable';
import { EmptyState } from '../components/EmptyState';
import { ErrorState } from '../components/ErrorState';
import { LoadingState } from '../components/LoadingState';
import { PageHeader } from '../components/PageHeader';
import { usePermissions } from '../hooks/usePermissions';
import { useToast } from '../hooks/useToast';
import { extractErrorMessage } from '../utils/errorUtils';
import { daysAgoDateParam, formatCurrency, formatInteger } from '../utils/formatters';
import { MONO_FONT_FAMILY } from '../utils/theme';

/** An older server sends no net sales, and its profit follows an older rule, so nothing is explained then. */
function haveNetSales(rows: { netSales?: number }[] | undefined): boolean {
  return rows !== undefined && rows.length > 0 && rows.every((row) => row.netSales !== undefined);
}

function NetSalesNote() {
  return (
    <Typography variant="caption" color="text.secondary">
      Revenue is before discounts and tax. Net sales include each item&apos;s share of the order discounts.
    </Typography>
  );
}

export function ReportsPage() {
  // Admins and the read-only demo account see the admin report tabs.
  const { canViewAdminData: isAdmin } = usePermissions();
  const { showError, showSuccess } = useToast();

  const [tab, setTab] = useState<'sales' | 'breakdown' | 'low-stock' | 'valuation'>(
    isAdmin ? 'sales' : 'low-stock',
  );
  const [fromDate, setFromDate] = useState(() => daysAgoDateParam(29));
  const [toDate, setToDate] = useState(() => daysAgoDateParam(0));
  const [groupBy, setGroupBy] = useState<SalesGroupBy>('DAY');
  const [topLimit, setTopLimit] = useState(10);
  const [downloading, setDownloading] = useState(false);

  const [lowStockPage, setLowStockPage] = useState(0);
  const [lowStockSize, setLowStockSize] = useState(20);
  const [valuationPage, setValuationPage] = useState(0);
  const [valuationSize, setValuationSize] = useState(20);

  const rangeError = useMemo(() => {
    if (!fromDate || !toDate) {
      return null;
    }
    if (fromDate > toDate) {
      return 'Start date must be on or before end date.';
    }
    const diffDays = (new Date(toDate).getTime() - new Date(fromDate).getTime()) / (1000 * 60 * 60 * 24);
    if (diffDays > 366) {
      return 'Date range cannot exceed 366 days.';
    }
    return null;
  }, [fromDate, toDate]);

  const salesQuery = useQuery({
    queryKey: ['reports', 'sales', fromDate, toDate, groupBy],
    queryFn: () => reportsApi.getSalesReport({ from: fromDate, to: toDate, groupBy }),
    enabled: isAdmin && tab === 'sales' && !rangeError,
  });

  const topProductsQuery = useQuery({
    queryKey: ['reports', 'top-products', fromDate, toDate, topLimit],
    queryFn: () => reportsApi.getTopProducts({ from: fromDate, to: toDate, limit: topLimit }),
    enabled: isAdmin && tab === 'breakdown' && !rangeError,
  });

  const categorySalesQuery = useQuery({
    queryKey: ['reports', 'sales-by-category', fromDate, toDate],
    queryFn: () => reportsApi.getSalesByCategory({ from: fromDate, to: toDate }),
    enabled: isAdmin && tab === 'breakdown' && !rangeError,
  });

  const lowStockQuery = useQuery({
    queryKey: ['reports', 'low-stock', lowStockPage, lowStockSize],
    queryFn: () => reportsApi.getLowStock({ page: lowStockPage, size: lowStockSize, sort: 'quantity,asc' }),
    enabled: tab === 'low-stock',
  });

  const valuationQuery = useQuery({
    queryKey: ['reports', 'valuation', valuationPage, valuationSize],
    queryFn: () => reportsApi.getInventoryValuation({ page: valuationPage, size: valuationSize, sort: 'name,asc' }),
    enabled: isAdmin && tab === 'valuation',
  });

  const handleDownloadSalesCsv = async () => {
    if (rangeError) {
      return;
    }
    setDownloading(true);
    try {
      await reportsApi.downloadSalesCsv({ from: fromDate, to: toDate, groupBy });
      showSuccess('Downloaded sales-report.csv');
    } catch (err) {
      showError(extractErrorMessage(err));
    } finally {
      setDownloading(false);
    }
  };

  const handleDownloadValuationCsv = async () => {
    setDownloading(true);
    try {
      await reportsApi.downloadValuationCsv();
      showSuccess('Downloaded inventory-valuation.csv');
    } catch (err) {
      showError(extractErrorMessage(err));
    } finally {
      setDownloading(false);
    }
  };

  const lowStockColumns: DataTableColumn<LowStockReportResponse>[] = [
    {
      id: 'sku',
      label: 'SKU',
      render: (r) => <Typography sx={{ fontFamily: MONO_FONT_FAMILY }}>{r.sku}</Typography>,
    },
    { id: 'name', label: 'Product', render: (r) => <Typography fontWeight={600}>{r.name}</Typography> },
    { id: 'categoryName', label: 'Category', render: (r) => r.categoryName },
    { id: 'supplierName', label: 'Supplier', render: (r) => r.supplierName ?? '—' },
    { id: 'quantity', label: 'On Hand', numeric: true, render: (r) => r.quantity },
    { id: 'reorderLevel', label: 'Reorder Level', numeric: true, render: (r) => r.reorderLevel },
    {
      id: 'status',
      label: 'Status',
      render: (r) => (
        <Chip
          size="small"
          label={r.status === 'OUT_OF_STOCK' ? 'Out' : 'Low'}
          color={r.status === 'OUT_OF_STOCK' ? 'error' : 'warning'}
          variant="outlined"
        />
      ),
    },
  ];

  const valuationColumns: DataTableColumn<InventoryValuationResponse>[] = [
    {
      id: 'sku',
      label: 'SKU',
      render: (r) => <Typography sx={{ fontFamily: MONO_FONT_FAMILY }}>{r.sku}</Typography>,
    },
    { id: 'name', label: 'Product', render: (r) => <Typography fontWeight={600}>{r.name}</Typography> },
    { id: 'categoryName', label: 'Category', render: (r) => r.categoryName },
    { id: 'quantity', label: 'Qty', numeric: true, render: (r) => r.quantity },
    { id: 'costPrice', label: 'Cost Price', numeric: true, render: (r) => formatCurrency(r.costPrice) },
    { id: 'unitPrice', label: 'Unit Price', numeric: true, render: (r) => formatCurrency(r.unitPrice) },
    {
      id: 'totalCostValue',
      label: 'Total Cost',
      numeric: true,
      render: (r) => formatCurrency(r.totalCostValue),
    },
    {
      id: 'totalRetailValue',
      label: 'Total Retail',
      numeric: true,
      render: (r) => formatCurrency(r.totalRetailValue),
    },
  ];

  const salesTotals = useMemo(() => {
    const rows = salesQuery.data ?? [];
    return rows.reduce(
      (acc, r) => ({
        orders: acc.orders + r.orderCount,
        revenue: acc.revenue + r.revenue,
        cost: acc.cost + r.cost,
        profit: acc.profit + r.profit,
        netSales: acc.netSales + (r.netSales ?? 0),
        tax: acc.tax + (r.tax ?? 0),
      }),
      { orders: 0, revenue: 0, cost: 0, profit: 0, netSales: 0, tax: 0 },
    );
  }, [salesQuery.data]);

  const salesHaveNet = haveNetSales(salesQuery.data);
  const productsHaveNet = haveNetSales(topProductsQuery.data);
  const categoriesHaveNet = haveNetSales(categorySalesQuery.data);

  return (
    <Box>
      <PageHeader
        title="Reports"
        subtitle={
          isAdmin
            ? 'Analyze revenue, profit, top-selling products, stock alerts, and valuation with CSV exports.'
            : 'Review active products currently at or below their reorder level.'
        }
      />

      <Paper sx={{ mb: 2 }}>
        <Tabs
          value={tab}
          onChange={(_e, next) => setTab(next)}
          variant="scrollable"
          scrollButtons="auto"
          aria-label="Report sections"
        >
          {isAdmin ? <Tab value="sales" label="Sales Report" /> : null}
          {isAdmin ? <Tab value="breakdown" label="Top Products & Categories" /> : null}
          <Tab value="low-stock" label="Low Stock" />
          {isAdmin ? <Tab value="valuation" label="Inventory Valuation" /> : null}
        </Tabs>
      </Paper>

      {/* Date Range Filters for Sales & Breakdown tabs */}
      {isAdmin && (tab === 'sales' || tab === 'breakdown') ? (
        <Paper sx={{ p: 2, mb: 2 }}>
          <Stack
            direction={{ xs: 'column', md: 'row' }}
            spacing={2}
            useFlexGap
            alignItems={{ md: 'center' }}
            justifyContent="space-between"
            flexWrap="wrap"
          >
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} useFlexGap flexWrap="wrap">
              <TextField
                size="small"
                type="date"
                label="From"
                InputLabelProps={{ shrink: true }}
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
              />
              <TextField
                size="small"
                type="date"
                label="To"
                InputLabelProps={{ shrink: true }}
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
              />
              {tab === 'sales' ? (
                <TextField
                  select
                  size="small"
                  label="Group By"
                  value={groupBy}
                  onChange={(e) => setGroupBy(e.target.value as SalesGroupBy)}
                  sx={{ minWidth: 140 }}
                >
                  <MenuItem value="DAY">Day</MenuItem>
                  <MenuItem value="WEEK">Week</MenuItem>
                  <MenuItem value="MONTH">Month</MenuItem>
                </TextField>
              ) : (
                <TextField
                  select
                  size="small"
                  label="Top Products Limit"
                  value={topLimit}
                  onChange={(e) => setTopLimit(Number(e.target.value))}
                  sx={{ minWidth: 150 }}
                >
                  <MenuItem value={5}>Top 5</MenuItem>
                  <MenuItem value={10}>Top 10</MenuItem>
                  <MenuItem value={20}>Top 20</MenuItem>
                  <MenuItem value={50}>Top 50</MenuItem>
                </TextField>
              )}
            </Stack>

            {tab === 'sales' ? (
              <Button
                variant="outlined"
                startIcon={<DownloadOutlinedIcon />}
                disabled={Boolean(rangeError) || downloading}
                onClick={handleDownloadSalesCsv}
              >
                Export CSV
              </Button>
            ) : null}
          </Stack>
          {rangeError ? (
            <Alert severity="warning" sx={{ mt: 1.5 }}>
              {rangeError}
            </Alert>
          ) : null}
        </Paper>
      ) : null}

      {tab === 'sales' && isAdmin ? (
        <Paper sx={{ overflow: 'hidden' }}>
          {salesQuery.isLoading ? (
            <LoadingState variant="table" rows={6} />
          ) : salesQuery.error ? (
            <ErrorState message={extractErrorMessage(salesQuery.error)} onRetry={() => salesQuery.refetch()} />
          ) : (salesQuery.data?.length ?? 0) === 0 ? (
            <EmptyState title="No completed sales in range" description="Adjust your date window and try again." />
          ) : (
            <>
              <Box sx={{ p: 2, borderBottom: '1px solid', borderColor: 'divider', bgcolor: 'surface.sunk' }}>
                <Stack direction="row" spacing={1.5} flexWrap="wrap" useFlexGap>
                  <Chip label={`Orders: ${formatInteger(salesTotals.orders)}`} variant="outlined" />
                  <Chip label={`Revenue: ${formatCurrency(salesTotals.revenue)}`} color="primary" variant="outlined" />
                  {salesHaveNet ? (
                    <>
                      <Chip label={`Tax: ${formatCurrency(salesTotals.tax)}`} variant="outlined" />
                      <Chip label={`Net sales: ${formatCurrency(salesTotals.netSales)}`} variant="outlined" />
                    </>
                  ) : null}
                  <Chip label={`Cost: ${formatCurrency(salesTotals.cost)}`} variant="outlined" />
                  <Chip label={`Profit: ${formatCurrency(salesTotals.profit)}`} color="success" variant="outlined" />
                </Stack>
                {salesHaveNet ? (
                  <Typography variant="caption" color="text.secondary" component="p" sx={{ mt: 1 }}>
                    Revenue is what customers paid. Net sales are after discounts and without tax. Profit is net sales
                    minus cost.
                  </Typography>
                ) : null}
              </Box>
              <TableContainer>
                <Table size="small" aria-label="Sales report table">
                  <TableHead>
                    <TableRow>
                      <TableCell>Period</TableCell>
                      <TableCell align="right">Orders</TableCell>
                      <TableCell align="right">Revenue</TableCell>
                      <TableCell align="right">Avg Order Value</TableCell>
                      {salesHaveNet ? <TableCell align="right">Tax</TableCell> : null}
                      {salesHaveNet ? <TableCell align="right">Net Sales</TableCell> : null}
                      <TableCell align="right">Cost</TableCell>
                      <TableCell align="right">Profit</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {(salesQuery.data ?? []).map((row) => (
                      <TableRow key={row.period} hover>
                        <TableCell sx={{ fontFamily: MONO_FONT_FAMILY }}>{row.period}</TableCell>
                        <TableCell align="right" sx={{ fontVariantNumeric: 'tabular-nums' }}>
                          {row.orderCount}
                        </TableCell>
                        <TableCell align="right" sx={{ fontVariantNumeric: 'tabular-nums', fontWeight: 600 }}>
                          {formatCurrency(row.revenue)}
                        </TableCell>
                        <TableCell align="right" sx={{ fontVariantNumeric: 'tabular-nums' }}>
                          {formatCurrency(row.averageOrderValue)}
                        </TableCell>
                        {salesHaveNet ? (
                          <>
                            <TableCell align="right" sx={{ fontVariantNumeric: 'tabular-nums' }}>
                              {formatCurrency(row.tax)}
                            </TableCell>
                            <TableCell align="right" sx={{ fontVariantNumeric: 'tabular-nums' }}>
                              {formatCurrency(row.netSales)}
                            </TableCell>
                          </>
                        ) : null}
                        <TableCell align="right" sx={{ fontVariantNumeric: 'tabular-nums' }}>
                          {formatCurrency(row.cost)}
                        </TableCell>
                        <TableCell align="right" sx={{ fontVariantNumeric: 'tabular-nums', fontWeight: 600 }}>
                          {formatCurrency(row.profit)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
            </>
          )}
        </Paper>
      ) : null}

      {tab === 'breakdown' && isAdmin ? (
        <Grid2 container spacing={2.5}>
          <Grid2 size={{ xs: 12, lg: 7 }}>
            <Paper sx={{ overflow: 'hidden' }}>
              <Box sx={{ p: 2, borderBottom: '1px solid', borderColor: 'divider' }}>
                <Typography variant="h6">Top Products</Typography>
                {productsHaveNet ? <NetSalesNote /> : null}
              </Box>
              {topProductsQuery.isLoading ? (
                <LoadingState variant="table" rows={5} />
              ) : topProductsQuery.error ? (
                <ErrorState
                  message={extractErrorMessage(topProductsQuery.error)}
                  onRetry={() => topProductsQuery.refetch()}
                />
              ) : (topProductsQuery.data?.length ?? 0) === 0 ? (
                <EmptyState title="No product sales in range" />
              ) : (
                <TableContainer>
                  <Table size="small" aria-label="Top products report">
                    <TableHead>
                      <TableRow>
                        <TableCell>SKU</TableCell>
                        <TableCell>Product</TableCell>
                        <TableCell align="right">Units</TableCell>
                        <TableCell align="right">Revenue</TableCell>
                        {productsHaveNet ? <TableCell align="right">Net Sales</TableCell> : null}
                        <TableCell align="right">Profit</TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {(topProductsQuery.data ?? []).map((p) => (
                        <TableRow key={p.productId} hover>
                          <TableCell sx={{ fontFamily: MONO_FONT_FAMILY }}>{p.sku}</TableCell>
                          <TableCell>
                            <Typography variant="body2" fontWeight={600}>
                              {p.name}
                            </Typography>
                            <Typography variant="caption" color="text.secondary">
                              {p.categoryName}
                            </Typography>
                          </TableCell>
                          <TableCell align="right" sx={{ fontVariantNumeric: 'tabular-nums' }}>
                            {p.unitsSold}
                          </TableCell>
                          <TableCell align="right" sx={{ fontVariantNumeric: 'tabular-nums' }}>
                            {formatCurrency(p.revenue)}
                          </TableCell>
                          {productsHaveNet ? (
                            <TableCell align="right" sx={{ fontVariantNumeric: 'tabular-nums' }}>
                              {formatCurrency(p.netSales)}
                            </TableCell>
                          ) : null}
                          <TableCell align="right" sx={{ fontVariantNumeric: 'tabular-nums', fontWeight: 600 }}>
                            {formatCurrency(p.profit)}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </TableContainer>
              )}
            </Paper>
          </Grid2>

          <Grid2 size={{ xs: 12, lg: 5 }}>
            <Paper sx={{ overflow: 'hidden' }}>
              <Box sx={{ p: 2, borderBottom: '1px solid', borderColor: 'divider' }}>
                <Typography variant="h6">Sales by Category</Typography>
                {categoriesHaveNet ? <NetSalesNote /> : null}
              </Box>
              {categorySalesQuery.isLoading ? (
                <LoadingState variant="table" rows={5} />
              ) : categorySalesQuery.error ? (
                <ErrorState
                  message={extractErrorMessage(categorySalesQuery.error)}
                  onRetry={() => categorySalesQuery.refetch()}
                />
              ) : (categorySalesQuery.data?.length ?? 0) === 0 ? (
                <EmptyState title="No category sales in range" />
              ) : (
                <TableContainer>
                  <Table size="small" aria-label="Category sales report">
                    <TableHead>
                      <TableRow>
                        <TableCell>Category</TableCell>
                        <TableCell align="right">Units</TableCell>
                        <TableCell align="right">Revenue</TableCell>
                        {categoriesHaveNet ? <TableCell align="right">Net Sales</TableCell> : null}
                        <TableCell align="right">Profit</TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {(categorySalesQuery.data ?? []).map((c) => (
                        <TableRow key={c.categoryId} hover>
                          <TableCell>
                            <Typography variant="body2" fontWeight={600}>
                              {c.categoryName}
                            </Typography>
                            <Typography variant="caption" color="text.secondary">
                              {c.orderCount} orders
                            </Typography>
                          </TableCell>
                          <TableCell align="right" sx={{ fontVariantNumeric: 'tabular-nums' }}>
                            {c.unitsSold}
                          </TableCell>
                          <TableCell align="right" sx={{ fontVariantNumeric: 'tabular-nums' }}>
                            {formatCurrency(c.revenue)}
                          </TableCell>
                          {categoriesHaveNet ? (
                            <TableCell align="right" sx={{ fontVariantNumeric: 'tabular-nums' }}>
                              {formatCurrency(c.netSales)}
                            </TableCell>
                          ) : null}
                          <TableCell align="right" sx={{ fontVariantNumeric: 'tabular-nums', fontWeight: 600 }}>
                            {formatCurrency(c.profit)}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </TableContainer>
              )}
            </Paper>
          </Grid2>
        </Grid2>
      ) : null}

      {tab === 'low-stock' ? (
        <DataTable
          columns={lowStockColumns}
          rows={lowStockQuery.data?.content ?? []}
          rowKey={(r) => r.productId}
          totalElements={lowStockQuery.data?.totalElements ?? 0}
          page={lowStockPage}
          rowsPerPage={lowStockSize}
          loading={lowStockQuery.isLoading}
          error={lowStockQuery.error ? extractErrorMessage(lowStockQuery.error) : null}
          onRetry={() => lowStockQuery.refetch()}
          onPageChange={setLowStockPage}
          onRowsPerPageChange={(size) => {
            setLowStockSize(size);
            setLowStockPage(0);
          }}
          emptyTitle="No low-stock items"
          emptyDescription="All active products are above their reorder thresholds."
        />
      ) : null}

      {tab === 'valuation' && isAdmin ? (
        <Box>
          <Stack direction="row" justifyContent="flex-end" sx={{ mb: 1.5 }}>
            <Button
              variant="outlined"
              startIcon={<DownloadOutlinedIcon />}
              disabled={downloading}
              onClick={handleDownloadValuationCsv}
            >
              Export CSV
            </Button>
          </Stack>
          <DataTable
            columns={valuationColumns}
            rows={valuationQuery.data?.content ?? []}
            rowKey={(r) => r.productId}
            totalElements={valuationQuery.data?.totalElements ?? 0}
            page={valuationPage}
            rowsPerPage={valuationSize}
            loading={valuationQuery.isLoading}
            error={valuationQuery.error ? extractErrorMessage(valuationQuery.error) : null}
            onRetry={() => valuationQuery.refetch()}
            onPageChange={setValuationPage}
            onRowsPerPageChange={(size) => {
              setValuationSize(size);
              setValuationPage(0);
            }}
            emptyTitle="No active products to value"
          />
        </Box>
      ) : null}
    </Box>
  );
}
