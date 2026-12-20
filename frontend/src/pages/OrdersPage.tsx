import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Alert, Box, Button, IconButton, MenuItem, Paper, Stack, TextField, Tooltip, Typography } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import VisibilityOutlinedIcon from '@mui/icons-material/VisibilityOutlined';
import { Link as RouterLink, useNavigate } from 'react-router-dom';
import { customersApi } from '../api/customersApi';
import { ordersApi } from '../api/ordersApi';
import type { OrderStatus, OrderSummaryResponse } from '../api/types';
import { DataTable, type DataTableColumn } from '../components/DataTable';
import { OrderStatusChip } from '../components/OrderStatusChip';
import { PageHeader } from '../components/PageHeader';
import { usePermissions } from '../hooks/usePermissions';
import { useDebounce } from '../hooks/useDebounce';
import { extractErrorMessage } from '../utils/errorUtils';
import { formatCurrency, formatDateTime, toEndOfDayIso, toStartOfDayIso } from '../utils/formatters';
import { MONO_FONT_FAMILY } from '../utils/theme';

export function OrdersPage() {
  const { canViewAdminData: seesAllOrders, canWrite } = usePermissions();
  const navigate = useNavigate();

  const [page, setPage] = useState(0);
  const [rowsPerPage, setRowsPerPage] = useState(20);
  const [sortField, setSortField] = useState('createdAt');
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('desc');
  const [searchInput, setSearchInput] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('');
  const [customerFilter, setCustomerFilter] = useState<string>('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const debouncedSearch = useDebounce(searchInput, 350);

  const customersQuery = useQuery({
    queryKey: ['customers', 'lookup'],
    queryFn: () => customersApi.list({ page: 0, size: 100, sort: 'name,asc' }),
  });

  const ordersQuery = useQuery({
    queryKey: [
      'orders',
      page,
      rowsPerPage,
      sortField,
      sortDirection,
      debouncedSearch,
      statusFilter,
      customerFilter,
      dateFrom,
      dateTo,
    ],
    queryFn: () =>
      ordersApi.list({
        page,
        size: rowsPerPage,
        sort: `${sortField},${sortDirection}`,
        search: debouncedSearch || undefined,
        status: (statusFilter as OrderStatus) || undefined,
        customerId: customerFilter ? Number(customerFilter) : undefined,
        dateFrom: toStartOfDayIso(dateFrom),
        dateTo: toEndOfDayIso(dateTo),
      }),
  });

  const handleSortChange = (field: string) => {
    if (sortField === field) {
      setSortDirection((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortDirection(field === 'createdAt' ? 'desc' : 'asc');
    }
    setPage(0);
  };

  const columns: DataTableColumn<OrderSummaryResponse>[] = [
    {
      id: 'orderNumber',
      label: 'Order #',
      sortField: 'orderNumber',
      render: (o) => (
        <Typography variant="body2" sx={{ fontFamily: MONO_FONT_FAMILY, fontWeight: 600 }}>
          {o.orderNumber}
        </Typography>
      ),
    },
    {
      id: 'customerName',
      label: 'Customer',
      render: (o) => o.customerName ?? 'Walk-in Customer',
    },
    {
      id: 'status',
      label: 'Status',
      sortField: 'status',
      render: (o) => <OrderStatusChip status={o.status} />,
    },
    {
      id: 'total',
      label: 'Total',
      sortField: 'total',
      numeric: true,
      render: (o) => (
        <Typography variant="body2" fontWeight={600}>
          {formatCurrency(o.total)}
        </Typography>
      ),
    },
    {
      id: 'createdByEmail',
      label: 'Created By',
      render: (o) => (
        <Typography variant="caption" color="text.secondary">
          {o.createdByEmail}
        </Typography>
      ),
    },
    {
      id: 'createdAt',
      label: 'Created',
      sortField: 'createdAt',
      render: (o) => formatDateTime(o.createdAt),
    },
    {
      id: 'actions',
      label: 'Actions',
      align: 'right',
      render: (o) => (
        <Tooltip title="View order details">
          <IconButton
            size="small"
            aria-label={`View ${o.orderNumber}`}
            onClick={(e) => {
              e.stopPropagation();
              navigate(`/orders/${o.id}`);
            }}
          >
            <VisibilityOutlinedIcon fontSize="small" />
          </IconButton>
        </Tooltip>
      ),
    },
  ];

  return (
    <Box>
      <PageHeader
        title="Orders"
        subtitle="Track customer orders, manage fulfillment status, and open printable invoices."
        actions={
          canWrite ? (
            <Button component={RouterLink} to="/orders/new" variant="contained" startIcon={<AddIcon />}>
              New Order
            </Button>
          ) : undefined
        }
      />

      {!seesAllOrders ? (
        <Alert severity="info" sx={{ mb: 2 }}>
          Showing orders created by your account.
        </Alert>
      ) : null}

      <Paper sx={{ p: 2, mb: 2 }}>
        <Stack
          direction={{ xs: 'column', md: 'row' }}
          spacing={2}
          useFlexGap
          alignItems={{ md: 'center' }}
          flexWrap="wrap"
        >
          <TextField
            size="small"
            label="Search orders"
            placeholder="Order # or customer name…"
            value={searchInput}
            onChange={(e) => {
              setSearchInput(e.target.value);
              setPage(0);
            }}
            sx={{ minWidth: { xs: '100%', md: 220 } }}
          />
          <TextField
            select
            size="small"
            label="Status"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(0);
            }}
            sx={{ minWidth: { xs: '100%', md: 150 } }}
          >
            <MenuItem value="">All Statuses</MenuItem>
            <MenuItem value="PENDING">Pending</MenuItem>
            <MenuItem value="COMPLETED">Completed</MenuItem>
            <MenuItem value="CANCELLED">Cancelled</MenuItem>
          </TextField>
          <TextField
            select
            size="small"
            label="Customer"
            value={customerFilter}
            onChange={(e) => {
              setCustomerFilter(e.target.value);
              setPage(0);
            }}
            sx={{ minWidth: { xs: '100%', md: 200 } }}
          >
            <MenuItem value="">All Customers</MenuItem>
            {(customersQuery.data?.content ?? []).map((c) => (
              <MenuItem key={c.id} value={String(c.id)}>
                {c.name}
              </MenuItem>
            ))}
          </TextField>
          <TextField
            size="small"
            type="date"
            label="From"
            InputLabelProps={{ shrink: true }}
            value={dateFrom}
            onChange={(e) => {
              setDateFrom(e.target.value);
              setPage(0);
            }}
          />
          <TextField
            size="small"
            type="date"
            label="To"
            InputLabelProps={{ shrink: true }}
            value={dateTo}
            onChange={(e) => {
              setDateTo(e.target.value);
              setPage(0);
            }}
          />
        </Stack>
      </Paper>

      <DataTable
        columns={columns}
        rows={ordersQuery.data?.content ?? []}
        rowKey={(o) => o.id}
        totalElements={ordersQuery.data?.totalElements ?? 0}
        page={page}
        rowsPerPage={rowsPerPage}
        sortField={sortField}
        sortDirection={sortDirection}
        loading={ordersQuery.isLoading}
        error={ordersQuery.error ? extractErrorMessage(ordersQuery.error) : null}
        onRetry={() => ordersQuery.refetch()}
        onPageChange={setPage}
        onRowsPerPageChange={(size) => {
          setRowsPerPage(size);
          setPage(0);
        }}
        onSortChange={handleSortChange}
        onRowClick={(o) => navigate(`/orders/${o.id}`)}
        emptyTitle="No orders match your filters"
        emptyDescription="Create a new order or clear active filters."
      />
    </Box>
  );
}
