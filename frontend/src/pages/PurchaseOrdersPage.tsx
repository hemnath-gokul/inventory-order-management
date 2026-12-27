import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Box, Button, MenuItem, TextField } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import { Link as RouterLink, useLocation, useNavigate, useParams } from 'react-router-dom';
import { purchaseOrdersApi } from '../api/purchaseOrdersApi';
import type { PurchaseOrderSummaryResponse } from '../api/types';
import { DataTable, type DataTableColumn } from '../components/DataTable';
import { DateRange, FilterBar } from '../components/FilterBar';
import { GuardedButton } from '../components/GuardedButton';
import { NameCell } from '../components/NameCell';
import { PageHeader } from '../components/PageHeader';
import { PurchaseOrderPanel } from '../components/PurchaseOrderPanel';
import { SearchSelect } from '../components/SearchSelect';
import { Soft } from '../components/Soft';
import { StatusLabel } from '../components/StatusLabel';
import { tableProps, useListParams } from '../hooks/useListParams';
import { usePermissions } from '../hooks/usePermissions';
import { emptyList } from '../utils/emptyList';
import { formatCurrency, formatInteger, formatLocalDate, formatWhen, toEndOfDayIso, toStartOfDayIso } from '../utils/formatters';
import { allSuppliers } from '../utils/selectSources';

const FILTERS = ['search', 'status', 'supplier', 'from', 'to'] as const;
const STATUSES = [['DRAFT', 'Draft'], ['ORDERED', 'Ordered'], ['RECEIVED', 'Received'], ['CANCELLED', 'Cancelled']] as const;

/** The list of purchase orders. An open one has its own address (/purchase-orders/7) and lies beside the list. */
export function PurchaseOrdersPage() {
  const { isAdmin, canViewAdminData } = usePermissions();
  const navigate = useNavigate();
  const { search: addressFilters } = useLocation();
  const { id } = useParams();
  const list = useListParams(FILTERS, { sortField: 'createdAt', sortDirection: 'desc' });
  const { search, supplier, from, to } = list.filters;
  const status = STATUSES.find(([one]) => one === list.filters.status)?.[0];

  const query = useQuery({
    queryKey: ['purchase-orders', list.page, list.size, list.sort, search, status, supplier, from, to],
    queryFn: () =>
      purchaseOrdersApi.list({
        page: list.page,
        size: list.size,
        sort: list.sort,
        search: search || undefined,
        status,
        supplierId: supplier ? Number(supplier) : undefined,
        dateFrom: toStartOfDayIso(from),
        dateTo: toEndOfDayIso(to),
      }),
    placeholderData: keepPreviousData,
  });

  const addressOf = (orderId: number) => `/purchase-orders/${orderId}${addressFilters}`;

  const columns: DataTableColumn<PurchaseOrderSummaryResponse>[] = [
    { id: 'poNumber', label: 'Purchase order', sortField: 'poNumber', phone: 'note', render: (o) => <NameCell name={o.poNumber} to={addressOf(o.id)} /> },
    { id: 'supplierName', label: 'Supplier', phone: 'name', render: (o) => o.supplierName },
    { id: 'status', label: 'Status', sortField: 'status', phone: canViewAdminData ? 'state' : 'number', render: (o) => <StatusLabel status={o.status} /> },
    {
      id: 'expectedDate',
      label: 'Expected',
      sortField: 'expectedDate',
      render: (o) => (o.expectedDate ? <Box component="span" sx={{ whiteSpace: 'nowrap' }}>{formatLocalDate(o.expectedDate)}</Box> : <Soft>No date</Soft>),
    },
    { id: 'createdAt', label: 'Created', sortField: 'createdAt', phone: 'hidden', wideOnly: true, render: (o) => <Soft>{formatWhen(o.createdAt)}</Soft> },
    { id: 'itemCount', label: 'Products', numeric: true, phone: 'hidden', wideOnly: true, render: (o) => formatInteger(o.itemCount) },
    ...(canViewAdminData
      ? [{
          id: 'totalCost',
          label: 'Total cost',
          numeric: true,
          phone: 'number',
          render: (o) => <Box component="strong" sx={{ fontWeight: 600 }}>{formatCurrency(o.totalCost)}</Box>,
        } satisfies DataTableColumn<PurchaseOrderSummaryResponse>]
      : []),
  ];

  const newOrder = isAdmin ? (
    <Button component={RouterLink} to="/purchase-orders/new" variant="contained" startIcon={<AddIcon />}>New purchase order</Button>
  ) : canViewAdminData ? (
    <GuardedButton variant="contained" startIcon={<AddIcon />}>New purchase order</GuardedButton>
  ) : null;

  return (
    <>
      <PageHeader title="Purchase orders" subtitle="Stock you ordered, and what has arrived." actions={newOrder} />
      <FilterBar
        search={{ label: 'Order number or supplier', value: search, onChange: (value) => list.setFilter('search', value) }}
        active={list.activeFilters - (search ? 1 : 0)}
        onClear={list.clearFilters}
      >
        <TextField select size="small" label="Status" value={status ?? ''} onChange={(event) => list.setFilter('status', event.target.value)} slotProps={{ select: { displayEmpty: true } }}>
          <MenuItem value="">All statuses</MenuItem>
          {STATUSES.map(([value, name]) => <MenuItem key={value} value={value}>{name}</MenuItem>)}
        </TextField>
        <SearchSelect source={allSuppliers} size="small" label="Supplier" emptyLabel="All suppliers" value={supplier} onChange={(value) => list.setFilter('supplier', value)} />
        <DateRange from={from} to={to} onChange={(name, value) => list.setFilter(name, value)} />
      </FilterBar>

      <DataTable
        label="Purchase orders"
        columns={columns}
        rowKey={(o) => o.id}
        onRowClick={(o) => navigate(addressOf(o.id))}
        {...tableProps(list, query)}
        {...emptyList('purchase order', list, search, {
          title: 'No purchase orders yet',
          description: canViewAdminData ? 'Start with the reorder suggestions, or write one yourself.' : 'The first one appears here as soon as it is written.',
          action: (
            <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, justifyContent: 'center' }}>
              <Button component={RouterLink} to="/reorder-suggestions" variant="outlined">Reorder suggestions</Button>
              {newOrder}
            </Box>
          ),
        })}
      />
      {id ? <PurchaseOrderPanel key={id} orderId={Number(id)} onClose={() => navigate(`/purchase-orders${addressFilters}`)} /> : null}
    </>
  );
}
