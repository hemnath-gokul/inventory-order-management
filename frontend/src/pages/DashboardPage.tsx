import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Alert,
  Box,
  Button,
  Chip,
  Grid2,
  Paper,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from '@mui/material';
import AccountBalanceWalletOutlinedIcon from '@mui/icons-material/AccountBalanceWalletOutlined';
import CurrencyRupeeIcon from '@mui/icons-material/CurrencyRupee';
import PointOfSaleOutlinedIcon from '@mui/icons-material/PointOfSaleOutlined';
import ReceiptLongOutlinedIcon from '@mui/icons-material/ReceiptLongOutlined';
import TrendingUpIcon from '@mui/icons-material/TrendingUp';
import WarningAmberOutlinedIcon from '@mui/icons-material/WarningAmberOutlined';
import { Link as RouterLink } from 'react-router-dom';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip as RechartsTooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { reportsApi } from '../api/reportsApi';
import type { SalesGroupBy } from '../api/types';
import { EmptyState } from '../components/EmptyState';
import { ErrorState } from '../components/ErrorState';
import { LoadingState } from '../components/LoadingState';
import { PageHeader } from '../components/PageHeader';
import { SampleDataBanner } from '../components/SampleDataBanner';
import { useAuth } from '../hooks/useAuth';
import { usePermissions } from '../hooks/usePermissions';
import { extractErrorMessage } from '../utils/errorUtils';
import { daysAgoDateParam, formatCurrency, formatCurrencyCompact, formatInteger } from '../utils/formatters';
import { MONO_FONT_FAMILY } from '../utils/theme';

const PIE_COLORS = ['#0F4C81', '#0D9488', '#2563EB', '#D97706', '#6366F1', '#15803D'];

interface KpiCardProps {
  label: string;
  value: string;
  helper?: string;
  icon: JSX.Element;
}

function KpiCard({ label, value, helper, icon }: KpiCardProps) {
  return (
    <Paper sx={{ p: 2.5, height: '100%' }}>
      <Stack direction="row" justifyContent="space-between" alignItems="flex-start" spacing={1}>
        <Box sx={{ minWidth: 0 }}>
          <Typography variant="caption" color="text.secondary" fontWeight={600} textTransform="uppercase">
            {label}
          </Typography>
          <Typography variant="h5" fontWeight={700} sx={{ mt: 0.75, fontVariantNumeric: 'tabular-nums' }}>
            {value}
          </Typography>
          {helper ? (
            <Typography variant="caption" color="text.secondary" sx={{ mt: 0.5, display: 'block' }}>
              {helper}
            </Typography>
          ) : null}
        </Box>
        <Box
          sx={{
            p: 1,
            borderRadius: 1.5,
            bgcolor: 'rgba(15, 76, 129, 0.08)',
            color: 'primary.main',
            display: 'grid',
            placeItems: 'center',
          }}
        >
          {icon}
        </Box>
      </Stack>
    </Paper>
  );
}

export function DashboardPage() {
  const { user } = useAuth();
  const { isAdmin: canManage, canViewAdminData: isAdmin, canWrite } = usePermissions();

  const [fromDate, setFromDate] = useState(() => daysAgoDateParam(29));
  const [toDate, setToDate] = useState(() => daysAgoDateParam(0));
  const [groupBy, setGroupBy] = useState<SalesGroupBy>('DAY');

  const dateRangeInvalid = useMemo(() => {
    if (!fromDate || !toDate) {
      return false;
    }
    return fromDate > toDate;
  }, [fromDate, toDate]);

  const summaryQuery = useQuery({
    queryKey: ['dashboard', 'summary'],
    queryFn: reportsApi.getDashboardSummary,
  });

  const salesQuery = useQuery({
    queryKey: ['dashboard', 'sales', fromDate, toDate, groupBy],
    queryFn: () => reportsApi.getSalesReport({ from: fromDate, to: toDate, groupBy }),
    enabled: isAdmin && !dateRangeInvalid,
  });

  const topProductsQuery = useQuery({
    queryKey: ['dashboard', 'top-products', fromDate, toDate],
    queryFn: () => reportsApi.getTopProducts({ from: fromDate, to: toDate, limit: 8 }),
    enabled: isAdmin && !dateRangeInvalid,
  });

  const categorySalesQuery = useQuery({
    queryKey: ['dashboard', 'category-sales', fromDate, toDate],
    queryFn: () => reportsApi.getSalesByCategory({ from: fromDate, to: toDate }),
    enabled: isAdmin && !dateRangeInvalid,
  });

  const lowStockQuery = useQuery({
    queryKey: ['dashboard', 'low-stock'],
    queryFn: () => reportsApi.getLowStock({ page: 0, size: 6, sort: 'quantity,asc' }),
  });

  const summary = summaryQuery.data;

  return (
    <Box>
      <PageHeader
        title="Dashboard"
        subtitle={`Welcome back, ${user?.fullName ?? 'Team'}. Live sales, orders, and stock alerts.`}
        actions={
          canWrite ? (
            <Button component={RouterLink} to="/orders/new" variant="contained" startIcon={<PointOfSaleOutlinedIcon />}>
              New Order
            </Button>
          ) : undefined
        }
      />

      {canManage ? <SampleDataBanner /> : null}

      {summaryQuery.isLoading ? (
        <LoadingState variant="cards" rows={isAdmin ? 5 : 4} />
      ) : summaryQuery.error ? (
        <ErrorState message={extractErrorMessage(summaryQuery.error)} onRetry={() => summaryQuery.refetch()} />
      ) : summary ? (
        <Grid2 container spacing={2} sx={{ mb: 3 }}>
          <Grid2 size={{ xs: 12, sm: 6, lg: isAdmin ? 2.4 : 3 }}>
            <KpiCard
              label="Today's Sales"
              value={formatCurrency(summary.todaySales)}
              helper={
                isAdmin && summary.todayProfit !== undefined
                  ? `Profit: ${formatCurrency(summary.todayProfit)}`
                  : 'Completed orders today'
              }
              icon={<CurrencyRupeeIcon fontSize="small" />}
            />
          </Grid2>
          <Grid2 size={{ xs: 12, sm: 6, lg: isAdmin ? 2.4 : 3 }}>
            <KpiCard
              label="Month Sales"
              value={formatCurrency(summary.monthSales)}
              helper={
                isAdmin && summary.monthProfit !== undefined
                  ? `Profit: ${formatCurrency(summary.monthProfit)}`
                  : 'Month-to-date completed'
              }
              icon={<TrendingUpIcon fontSize="small" />}
            />
          </Grid2>
          <Grid2 size={{ xs: 12, sm: 6, lg: isAdmin ? 2.4 : 3 }}>
            <KpiCard
              label="Orders Today"
              value={formatInteger(summary.ordersToday)}
              helper={`Pending orders: ${formatInteger(summary.pendingOrders)}`}
              icon={<ReceiptLongOutlinedIcon fontSize="small" />}
            />
          </Grid2>
          <Grid2 size={{ xs: 12, sm: 6, lg: isAdmin ? 2.4 : 3 }}>
            <KpiCard
              label="Low Stock"
              value={formatInteger(summary.lowStockCount)}
              helper={`Out of stock: ${formatInteger(summary.outOfStockCount)}`}
              icon={<WarningAmberOutlinedIcon fontSize="small" />}
            />
          </Grid2>
          {isAdmin ? (
            <Grid2 size={{ xs: 12, sm: 6, lg: 2.4 }}>
              <KpiCard
                label="Inventory Value"
                value={formatCurrency(summary.totalInventoryValue)}
                helper="At active cost price"
                icon={<AccountBalanceWalletOutlinedIcon fontSize="small" />}
              />
            </Grid2>
          ) : null}
        </Grid2>
      ) : null}

      {isAdmin ? (
        <>
          <Paper sx={{ p: 2, mb: 2.5 }}>
            <Stack
              direction={{ xs: 'column', md: 'row' }}
              spacing={2}
              useFlexGap
              justifyContent="space-between"
              alignItems={{ md: 'center' }}
              flexWrap="wrap"
            >
              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} useFlexGap>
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
              </Stack>

              <ToggleButtonGroup
                exclusive
                size="small"
                value={groupBy}
                onChange={(_e, next) => {
                  if (next) {
                    setGroupBy(next);
                  }
                }}
                aria-label="Sales granularity"
              >
                <ToggleButton value="DAY">Day</ToggleButton>
                <ToggleButton value="WEEK">Week</ToggleButton>
                <ToggleButton value="MONTH">Month</ToggleButton>
              </ToggleButtonGroup>
            </Stack>
            {dateRangeInvalid ? (
              <Alert severity="warning" sx={{ mt: 1.5 }}>
                Start date must be on or before end date.
              </Alert>
            ) : null}
          </Paper>

          <Grid2 container spacing={2.5} sx={{ mb: 3 }}>
            <Grid2 size={{ xs: 12 }}>
              <Paper sx={{ p: 2.5 }}>
                <Typography variant="h6" gutterBottom>
                  Sales Over Time
                </Typography>
                {salesQuery.isLoading ? (
                  <LoadingState minHeight={280} />
                ) : salesQuery.error ? (
                  <ErrorState message={extractErrorMessage(salesQuery.error)} onRetry={() => salesQuery.refetch()} />
                ) : (salesQuery.data?.length ?? 0) === 0 ? (
                  <EmptyState title="No completed sales in range" description="Adjust the date range to inspect sales." />
                ) : (
                  <Box sx={{ width: '100%', height: 300 }}>
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={salesQuery.data} margin={{ top: 10, right: 16, left: 4, bottom: 0 }}>
                        <defs>
                          <linearGradient id="revenueGrad" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#0F4C81" stopOpacity={0.25} />
                            <stop offset="95%" stopColor="#0F4C81" stopOpacity={0.02} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                        <XAxis dataKey="period" tick={{ fontSize: 12 }} />
                        <YAxis tick={{ fontSize: 12 }} tickFormatter={(v) => formatCurrencyCompact(Number(v))} />
                        <RechartsTooltip
                          formatter={(val, name) => [
                            formatCurrency(Number(val ?? 0)),
                            String(name ?? ''),
                          ]}
                        />
                        <Legend />
                        <Area
                          type="monotone"
                          dataKey="revenue"
                          name="Revenue"
                          stroke="#0F4C81"
                          strokeWidth={2}
                          fill="url(#revenueGrad)"
                        />
                        <Area
                          type="monotone"
                          dataKey="profit"
                          name="Profit"
                          stroke="#0D9488"
                          strokeWidth={2}
                          fillOpacity={0}
                        />
                      </AreaChart>
                    </ResponsiveContainer>
                  </Box>
                )}
              </Paper>
            </Grid2>

            <Grid2 size={{ xs: 12, lg: 7 }}>
              <Paper sx={{ p: 2.5, height: '100%' }}>
                <Typography variant="h6" gutterBottom>
                  Top Products by Revenue
                </Typography>
                {topProductsQuery.isLoading ? (
                  <LoadingState minHeight={280} />
                ) : topProductsQuery.error ? (
                  <ErrorState
                    message={extractErrorMessage(topProductsQuery.error)}
                    onRetry={() => topProductsQuery.refetch()}
                  />
                ) : (topProductsQuery.data?.length ?? 0) === 0 ? (
                  <EmptyState title="No product sales in range" />
                ) : (
                  <Box sx={{ width: '100%', height: 300 }}>
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={topProductsQuery.data}
                        layout="vertical"
                        margin={{ top: 5, right: 20, left: 10, bottom: 5 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                        <XAxis type="number" tick={{ fontSize: 12 }} tickFormatter={(v) => formatCurrencyCompact(Number(v))} />
                        <YAxis type="category" dataKey="name" width={140} tick={{ fontSize: 11 }} />
                        <RechartsTooltip
                          formatter={(val) => [formatCurrency(Number(val ?? 0)), 'Revenue']}
                        />
                        <Bar dataKey="revenue" name="Revenue" fill="#0F4C81" radius={[0, 4, 4, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </Box>
                )}
              </Paper>
            </Grid2>

            <Grid2 size={{ xs: 12, lg: 5 }}>
              <Paper sx={{ p: 2.5, height: '100%' }}>
                <Typography variant="h6" gutterBottom>
                  Sales by Category
                </Typography>
                {categorySalesQuery.isLoading ? (
                  <LoadingState minHeight={280} />
                ) : categorySalesQuery.error ? (
                  <ErrorState
                    message={extractErrorMessage(categorySalesQuery.error)}
                    onRetry={() => categorySalesQuery.refetch()}
                  />
                ) : (categorySalesQuery.data?.length ?? 0) === 0 ? (
                  <EmptyState title="No category sales in range" />
                ) : (
                  <Box sx={{ width: '100%', height: 300 }}>
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={categorySalesQuery.data}
                          dataKey="revenue"
                          nameKey="categoryName"
                          cx="50%"
                          cy="46%"
                          innerRadius={52}
                          outerRadius={90}
                          paddingAngle={2}
                        >
                          {(categorySalesQuery.data ?? []).map((entry, idx) => (
                            <Cell key={entry.categoryId} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                          ))}
                        </Pie>
                        <RechartsTooltip formatter={(val) => [formatCurrency(Number(val ?? 0)), 'Revenue']} />
                        <Legend verticalAlign="bottom" height={36} />
                      </PieChart>
                    </ResponsiveContainer>
                  </Box>
                )}
              </Paper>
            </Grid2>
          </Grid2>
        </>
      ) : null}

      {/* Low-stock Watchlist (visible to both ADMIN and EMPLOYEE, no cost/profit fields) */}
      <Paper sx={{ overflow: 'hidden' }}>
        <Stack
          direction="row"
          justifyContent="space-between"
          alignItems="center"
          sx={{ px: 2.5, py: 2, borderBottom: '1px solid', borderColor: 'divider' }}
        >
          <Box>
            <Typography variant="h6">Low-Stock Watchlist</Typography>
            <Typography variant="caption" color="text.secondary">
              Active items currently at or below their reorder level.
            </Typography>
          </Box>
          <Button component={RouterLink} to="/inventory" size="small" variant="outlined">
            Open Inventory
          </Button>
        </Stack>
        {lowStockQuery.isLoading ? (
          <LoadingState variant="table" rows={4} />
        ) : lowStockQuery.error ? (
          <ErrorState message={extractErrorMessage(lowStockQuery.error)} onRetry={() => lowStockQuery.refetch()} />
        ) : (lowStockQuery.data?.content.length ?? 0) === 0 ? (
          <EmptyState title="All active stock is healthy" description="No items are below reorder levels." />
        ) : (
          <TableContainer>
            <Table size="small" aria-label="Low stock watchlist">
              <TableHead>
                <TableRow>
                  <TableCell>SKU</TableCell>
                  <TableCell>Product</TableCell>
                  <TableCell>Category</TableCell>
                  <TableCell align="right">On Hand</TableCell>
                  <TableCell align="right">Reorder Level</TableCell>
                  <TableCell>Status</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {(lowStockQuery.data?.content ?? []).map((item) => (
                  <TableRow key={item.productId} hover>
                    <TableCell sx={{ fontFamily: MONO_FONT_FAMILY }}>{item.sku}</TableCell>
                    <TableCell>{item.name}</TableCell>
                    <TableCell>{item.categoryName}</TableCell>
                    <TableCell align="right" sx={{ fontVariantNumeric: 'tabular-nums', fontWeight: 600 }}>
                      {item.quantity}
                    </TableCell>
                    <TableCell align="right" sx={{ fontVariantNumeric: 'tabular-nums' }}>
                      {item.reorderLevel}
                    </TableCell>
                    <TableCell>
                      <Chip
                        size="small"
                        label={item.status === 'OUT_OF_STOCK' ? 'Out' : 'Low'}
                        color={item.status === 'OUT_OF_STOCK' ? 'error' : 'warning'}
                        variant="outlined"
                      />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        )}
      </Paper>
    </Box>
  );
}
