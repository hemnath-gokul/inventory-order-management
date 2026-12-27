import { useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { IconButton, Stack, Tooltip } from '@mui/material';
import HistoryOutlinedIcon from '@mui/icons-material/HistoryOutlined';
import LocalShippingOutlinedIcon from '@mui/icons-material/LocalShippingOutlined';
import { Link as RouterLink } from 'react-router-dom';
import { inventoryApi } from '../api/inventoryApi';
import type { InventoryItemResponse, StockStatus } from '../api/types';
import { Choice } from '../components/Choice';
import { DataTable, type DataTableColumn } from '../components/DataTable';
import { FilterBar } from '../components/FilterBar';
import { GuardedButton } from '../components/GuardedButton';
import { NameCell } from '../components/NameCell';
import { ProductPanel } from '../components/ProductPanel';
import { SearchSelect } from '../components/SearchSelect';
import { Count, Soft } from '../components/Soft';
import { StatusLabel } from '../components/StatusLabel';
import { AdjustDialog, ReceiveDialog, type StockedProduct } from '../components/StockDialogs';
import { StockHeader } from '../components/StockHeader';
import { StockLevel } from '../components/StockLevel';
import { tableProps, useListParams } from '../hooks/useListParams';
import { useOpenId } from '../hooks/useOpenId';
import { usePermissions } from '../hooks/usePermissions';
import { emptyList } from '../utils/emptyList';
import { formatInteger } from '../utils/formatters';
import { activeCategories } from '../utils/selectSources';

const STATES = [['', 'All'], ['LOW', 'Low'], ['OUT_OF_STOCK', 'Out of stock'], ['IN_STOCK', 'In stock']] as const;
const FILTERS = ['search', 'status', 'category'] as const;

const asProduct = (item: InventoryItemResponse): StockedProduct => ({ ...item, id: item.productId });

export function InventoryPage() {
  const { canViewAdminData } = usePermissions();
  const list = useListParams(FILTERS, { sortField: 'quantity', sortDirection: 'asc' });
  const { search, category } = list.filters;
  const status = STATES.find(([id]) => id === list.filters.status)?.[0] ?? '';
  const [openId, open, closePanel] = useOpenId('product');
  const [form, setForm] = useState<{ kind: 'receive' | 'adjust'; product?: StockedProduct } | null>(null);

  const query = useQuery({
    queryKey: ['inventory', list.page, list.size, list.sort, search, category, status],
    queryFn: () =>
      inventoryApi.list({
        page: list.page,
        size: list.size,
        sort: list.sort,
        search: search || undefined,
        categoryId: category ? Number(category) : undefined,
        status: (status as StockStatus) || undefined,
      }),
    placeholderData: keepPreviousData,
  });

  const columns: DataTableColumn<InventoryItemResponse>[] = [
    { id: 'name', label: 'Product', sortField: 'name', phone: 'name', render: (item) => <NameCell name={item.name} note={item.sku} onOpen={() => open(item.productId)} /> },
    { id: 'category', label: 'Category', phone: 'hidden', wideOnly: true, render: (item) => item.categoryName },
    { id: 'level', label: 'Level', phone: 'note', minWidth: 130, render: (item) => <StockLevel quantity={item.quantity} reorderLevel={item.reorderLevel} /> },
    { id: 'quantity', label: 'Left', sortField: 'quantity', numeric: true, phone: 'number', render: (item) => <Count value={item.quantity} word="left" /> },
    { id: 'reorderLevel', label: 'Reorder at', sortField: 'reorderLevel', numeric: true, phone: 'hidden', render: (item) => <Soft>{formatInteger(item.reorderLevel)}</Soft> },
    { id: 'status', label: 'Status', phone: 'state', render: (item) => <StatusLabel status={item.status} /> },
    {
      id: 'actions',
      label: 'Actions',
      align: 'right',
      phone: 'actions',
      render: (item) => (
        <Stack direction="row" justifyContent="flex-end">
          <GuardedButton size="small" aria-label={`Receive ${item.name}`} onClick={() => setForm({ kind: 'receive', product: asProduct(item) })}>Receive</GuardedButton>
          {canViewAdminData ? (
            <GuardedButton size="small" aria-label={`Adjust ${item.name}`} onClick={() => setForm({ kind: 'adjust', product: asProduct(item) })}>Adjust</GuardedButton>
          ) : null}
          <Tooltip title="Movements">
            <IconButton size="small" component={RouterLink} to={`/inventory/movements?product=${item.productId}`} aria-label={`Movements of ${item.name}`}>
              <HistoryOutlinedIcon fontSize="small" />
            </IconButton>
          </Tooltip>
        </Stack>
      ),
    },
  ];

  return (
    <>
      <StockHeader
        tab="Stock levels"
        subtitle="What is on the shelf. The upright mark on each level is the reorder level."
        actions={
          <GuardedButton variant="contained" startIcon={<LocalShippingOutlinedIcon />} onClick={() => setForm({ kind: 'receive' })}>Receive stock</GuardedButton>
        }
      />
      <FilterBar
        search={{ label: 'Name or product code', value: search, onChange: (value) => list.setFilter('search', value) }}
        active={list.activeFilters - (search ? 1 : 0)}
        onClear={list.clearFilters}
      >
        <Choice label="Stock level" value={status} options={STATES} onChange={(value) => list.setFilter('status', value)} />
        <SearchSelect source={activeCategories} size="small" label="Category" emptyLabel="All categories" value={category} onChange={(id) => list.setFilter('category', id)} />
      </FilterBar>

      <DataTable
        label="Stock levels"
        columns={columns}
        rowKey={(item) => item.productId}
        onRowClick={(item) => open(item.productId)}
        {...tableProps(list, query)}
        {...emptyList('product', list, search, { title: 'No products yet', description: 'A product appears here as soon as it is added.' })}
      />

      <ProductPanel productId={openId} onClose={closePanel} />
      {form?.kind === 'receive' ? <ReceiveDialog product={form.product} onClose={() => setForm(null)} /> : null}
      {form?.kind === 'adjust' && form.product ? <AdjustDialog product={form.product} onClose={() => setForm(null)} /> : null}
    </>
  );
}
