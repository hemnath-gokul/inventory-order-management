import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Box, Button } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import { Link as RouterLink, useLocation, useNavigate, useParams } from 'react-router-dom';
import { ordersApi } from '../api/ordersApi';
import type { OrderStatus, OrderSummaryResponse } from '../api/types';
import { Choice } from '../components/Choice';
import { DataTable, type DataTableColumn } from '../components/DataTable';
import { DateRange, FilterBar } from '../components/FilterBar';
import { NameCell } from '../components/NameCell';
import { OrderPanel } from '../components/OrderPanel';
import { PageHeader } from '../components/PageHeader';
import { SearchSelect } from '../components/SearchSelect';
import { Soft } from '../components/Soft';
import { StatusLabel } from '../components/StatusLabel';
import { tableProps, useListParams } from '../hooks/useListParams';
import { usePermissions } from '../hooks/usePermissions';
import { emptyList } from '../utils/emptyList';
import { formatCurrency, formatWhen, toEndOfDayIso, toStartOfDayIso } from '../utils/formatters';
import { allCustomers } from '../utils/selectSources';

const FILTERS = ['search', 'status', 'customer', 'from', 'to'] as const;
const STATUSES = ['PENDING', 'COMPLETED', 'CANCELLED'] as const;

/** The list of orders. An open order has its own address (/orders/17) and lies beside the list. */
export function OrdersPage() {
  const { canViewAdminData: seesAllOrders } = usePermissions();
  const navigate = useNavigate();
  const { search: addressFilters } = useLocation();
  const { id } = useParams();
  const list = useListParams(FILTERS, { sortField: 'createdAt', sortDirection: 'desc' });
  const { search, customer, from, to } = list.filters;
  const status = STATUSES.find((one) => one === list.filters.status) ?? '';

  const shared = {
    search: search || undefined,
    customerId: customer ? Number(customer) : undefined,
    dateFrom: toStartOfDayIso(from),
    dateTo: toEndOfDayIso(to),
  };
  const query = useQuery({
    queryKey: ['orders', list.page, list.size, list.sort, search, status, customer, from, to],
    queryFn: () => ordersApi.list({ ...shared, page: list.page, size: list.size, sort: list.sort, status: status || undefined }),
    placeholderData: keepPreviousData,
  });
  // Only a help beside the choice. Without the numbers, the filter works as well.
  const counts = useQuery({
    queryKey: ['orders', 'counts', search, customer, from, to],
    queryFn: async () => {
      const answers = await Promise.all(STATUSES.map((one: OrderStatus) => ordersApi.list({ ...shared, status: one, page: 0, size: 1 })));
      return answers.map((answer) => answer.totalElements);
    },
    placeholderData: keepPreviousData,
  }).data;

  const addressOf = (orderId: number) => `/orders/${orderId}${addressFilters}`;

  const columns: DataTableColumn<OrderSummaryResponse>[] = [
    {
      id: 'orderNumber',
      label: 'Order',
      sortField: 'orderNumber',
      phone: 'note',
      render: (o) => (
        <>
          <NameCell name={o.orderNumber} to={addressOf(o.id)} />
          <Box component="span" sx={{ display: { md: 'none' } }}>{formatWhen(o.createdAt)}</Box>
        </>
      ),
    },
    { id: 'createdAt', label: 'Created', sortField: 'createdAt', phone: 'hidden', render: (o) => <Box component="span" sx={{ whiteSpace: 'nowrap' }}>{formatWhen(o.createdAt)}</Box> },
    { id: 'customer', label: 'Customer', phone: 'name', render: (o) => o.customerName ?? <Soft>Walk-in customer</Soft> },
    { id: 'status', label: 'Status', sortField: 'status', phone: 'state', render: (o) => <StatusLabel status={o.status} /> },
    { id: 'createdBy', label: 'Created by', phone: 'hidden', wideOnly: true, render: (o) => <Soft>{o.createdByEmail}</Soft> },
    { id: 'total', label: 'Total', sortField: 'total', numeric: true, phone: 'number', render: (o) => <Box component="strong" sx={{ fontWeight: 600 }}>{formatCurrency(o.total)}</Box> },
  ];

  const newOrder = (
    <Button component={RouterLink} to="/orders/new" variant="contained" startIcon={<AddIcon />}>New order</Button>
  );

  return (
    <>
      <PageHeader title="Orders" subtitle={seesAllOrders ? 'All orders of the shop.' : 'Orders that you created.'} actions={newOrder} />
      <FilterBar
        search={{ label: 'Order number or customer', value: search, onChange: (value) => list.setFilter('search', value) }}
        active={list.activeFilters - (search ? 1 : 0)}
        onClear={list.clearFilters}
      >
        <Choice
          label="Order status"
          value={status}
          onChange={(value) => list.setFilter('status', value)}
          options={[
            ['', 'All', counts?.reduce((sum, count) => sum + count, 0)],
            ['PENDING', 'Pending', counts?.[0]],
            ['COMPLETED', 'Completed', counts?.[1]],
            ['CANCELLED', 'Cancelled', counts?.[2]],
          ]}
        />
        <SearchSelect source={allCustomers} size="small" label="Customer" emptyLabel="All customers" value={customer} onChange={(value) => list.setFilter('customer', value)} />
        <DateRange from={from} to={to} onChange={(name, value) => list.setFilter(name, value)} />
      </FilterBar>

      <DataTable
        label="Orders"
        columns={columns}
        rowKey={(o) => o.id}
        onRowClick={(o) => navigate(addressOf(o.id))}
        {...tableProps(list, query)}
        {...emptyList('order', list, search, {
          title: 'No orders yet',
          description: 'The first order appears here as soon as it is placed.',
          action: newOrder,
        })}
      />
      {id ? <OrderPanel key={id} orderId={Number(id)} onClose={() => navigate(`/orders${addressFilters}`)} /> : null}
    </>
  );
}
