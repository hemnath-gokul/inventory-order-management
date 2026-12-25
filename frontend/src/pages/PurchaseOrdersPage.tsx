import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Box, Button, IconButton, MenuItem, Paper, Stack, TextField, Tooltip, Typography } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import VisibilityOutlinedIcon from '@mui/icons-material/VisibilityOutlined';
import { Link as RouterLink, useNavigate } from 'react-router-dom';
import { purchaseOrdersApi } from '../api/purchaseOrdersApi';
import { suppliersApi } from '../api/suppliersApi';
import type { PurchaseOrderStatus, PurchaseOrderSummaryResponse } from '../api/types';
import { DataTable, type DataTableColumn } from '../components/DataTable';
import { PageHeader } from '../components/PageHeader';
import { PurchaseOrderStatusChip } from '../components/PurchaseOrderStatusChip';
import { useDebounce } from '../hooks/useDebounce';
import { usePermissions } from '../hooks/usePermissions';
import { extractErrorMessage } from '../utils/errorUtils';
import {
  formatCurrency,
  formatDateTime,
  formatLocalDate,
  toEndOfDayIso,
  toStartOfDayIso,
} from '../utils/formatters';
import { MONO_FONT_FAMILY } from '../utils/theme';

export function PurchaseOrdersPage() {
  const { isAdmin, canViewAdminData } = usePermissions();
  const navigate = useNavigate();

  const [page, setPage] = useState(0);
  const [rowsPerPage, setRowsPerPage] = useState(20);
  const [sortField, setSortField] = useState('createdAt');
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('desc');
  const [searchInput, setSearchInput] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('');
  const [supplierFilter, setSupplierFilter] = useState<string>('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const debouncedSearch = useDebounce(searchInput, 350);

  const suppliersQuery = useQuery({
    queryKey: ['suppliers', 'lookup'],
    queryFn: () => suppliersApi.list({ page: 0, size: 100, sort: 'name,asc' }),
  });

  const purchaseOrdersQuery = useQuery({
    queryKey: [
      'purchase-orders',
      page,
      rowsPerPage,
      sortField,
      sortDirection,
      debouncedSearch,
      statusFilter,
      supplierFilter,
      dateFrom,
      dateTo,
    ],
    queryFn: () =>
      purchaseOrdersApi.list({
        page,
        size: rowsPerPage,
        sort: `${sortField},${sortDirection}`,
        search: debouncedSearch || undefined,
        status: (statusFilter as PurchaseOrderStatus) || undefined,
        supplierId: supplierFilter ? Number(supplierFilter) : undefined,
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

  const columns: DataTableColumn<PurchaseOrderSummaryResponse>[] = [
    {
      id: 'poNumber',
      label: 'PO #',
      sortField: 'poNumber',
      render: (po) => (
        <Typography variant="body2" sx={{ fontFamily: MONO_FONT_FAMILY, fontWeight: 600 }}>
          {po.poNumber}
        </Typography>
      ),
    },
    { id: 'supplierName', label: 'Supplier', render: (po) => po.supplierName },
    {
      id: 'status',
      label: 'Status',
      sortField: 'status',
      render: (po) => <PurchaseOrderStatusChip status={po.status} />,
    },
    {
      id: 'expectedDate',
      label: 'Expected',
      sortField: 'expectedDate',
      render: (po) => formatLocalDate(po.expectedDate),
    },
    { id: 'itemCount', label: 'Items', numeric: true, render: (po) => po.itemCount },
    ...(canViewAdminData
      ? [
          {
            id: 'totalCost',
            label: 'Total Cost',
            numeric: true,
            render: (po: PurchaseOrderSummaryResponse) => (
              <Typography variant="body2" fontWeight={600}>
                {formatCurrency(po.totalCost)}
              </Typography>
            ),
          },
        ]
      : []),
    {
      id: 'createdAt',
      label: 'Created',
      sortField: 'createdAt',
      render: (po) => formatDateTime(po.createdAt),
    },
    {
      id: 'actions',
      label: 'Actions',
      align: 'right',
      render: (po) => (
        <Tooltip title="View purchase order">
          <IconButton
            size="small"
            aria-label={`View ${po.poNumber}`}
            onClick={(e) => {
              e.stopPropagation();
              navigate(`/purchase-orders/${po.id}`);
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
        title="Purchase Orders"
        subtitle="Order stock from suppliers and receive deliveries into inventory."
        actions={
          isAdmin ? (
            <Button component={RouterLink} to="/purchase-orders/new" variant="contained" startIcon={<AddIcon />}>
              New Purchase Order
            </Button>
          ) : null
        }
      />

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
            label="Search purchase orders"
            placeholder="PO # or supplier…"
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
            <MenuItem value="DRAFT">Draft</MenuItem>
            <MenuItem value="ORDERED">Ordered</MenuItem>
            <MenuItem value="RECEIVED">Received</MenuItem>
            <MenuItem value="CANCELLED">Cancelled</MenuItem>
          </TextField>
          <TextField
            select
            size="small"
            label="Supplier"
            value={supplierFilter}
            onChange={(e) => {
              setSupplierFilter(e.target.value);
              setPage(0);
            }}
            sx={{ minWidth: { xs: '100%', md: 200 } }}
          >
            <MenuItem value="">All Suppliers</MenuItem>
            {(suppliersQuery.data?.content ?? []).map((s) => (
              <MenuItem key={s.id} value={String(s.id)}>
                {s.name}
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
        rows={purchaseOrdersQuery.data?.content ?? []}
        rowKey={(po) => po.id}
        totalElements={purchaseOrdersQuery.data?.totalElements ?? 0}
        page={page}
        rowsPerPage={rowsPerPage}
        sortField={sortField}
        sortDirection={sortDirection}
        loading={purchaseOrdersQuery.isLoading}
        error={purchaseOrdersQuery.error ? extractErrorMessage(purchaseOrdersQuery.error) : null}
        onRetry={() => purchaseOrdersQuery.refetch()}
        onPageChange={setPage}
        onRowsPerPageChange={(size) => {
          setRowsPerPage(size);
          setPage(0);
        }}
        onSortChange={handleSortChange}
        onRowClick={(po) => navigate(`/purchase-orders/${po.id}`)}
        emptyTitle="No purchase orders match your filters"
        emptyDescription={
          isAdmin ? 'Create a purchase order or clear active filters.' : 'Clear active filters to see more.'
        }
      />
    </Box>
  );
}
