import { useState } from 'react';
import { keepPreviousData, useMutation, useQuery } from '@tanstack/react-query';
import { MenuItem, Stack, TextField } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import LocalShippingOutlinedIcon from '@mui/icons-material/LocalShippingOutlined';
import { productsApi } from '../api/productsApi';
import type { ProductResponse } from '../api/types';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { DataTable, type DataTableColumn } from '../components/DataTable';
import { FilterBar } from '../components/FilterBar';
import { GuardedButton, GuardedIconButton } from '../components/GuardedButton';
import { NameCell } from '../components/NameCell';
import { ProductFormDialog } from '../components/ProductFormDialog';
import { ProductPanel } from '../components/ProductPanel';
import { SearchSelect } from '../components/SearchSelect';
import { Count, Soft } from '../components/Soft';
import { StatusLabel } from '../components/StatusLabel';
import { ReceiveDialog } from '../components/StockDialogs';
import { StockHeader } from '../components/StockHeader';
import { tableProps, useListParams } from '../hooks/useListParams';
import { useOpenId } from '../hooks/useOpenId';
import { usePermissions } from '../hooks/usePermissions';
import { STOCK_KEYS, useRefresh } from '../hooks/useRefresh';
import { useToast } from '../hooks/useToast';
import { emptyList } from '../utils/emptyList';
import { extractErrorMessage } from '../utils/errorUtils';
import { formatCurrency } from '../utils/formatters';
import { activeCategories, activeSuppliers } from '../utils/selectSources';
import { stockStatus } from '../utils/stock';

const FILTERS = ['search', 'category', 'supplier', 'stock', 'active'] as const;

export function ProductsPage() {
  const { canViewAdminData } = usePermissions();
  const refresh = useRefresh();
  const { showSuccess, showError } = useToast();
  const list = useListParams(FILTERS, { sortField: 'name', sortDirection: 'asc' });
  const { search, category, supplier, stock, active } = list.filters;
  const [openId, open, closePanel] = useOpenId('product');
  const [form, setForm] = useState<'add' | 'receive' | ProductResponse | null>(null);
  const [removing, setRemoving] = useState<ProductResponse | null>(null);

  const query = useQuery({
    queryKey: ['products', list.page, list.size, list.sort, search, category, supplier, stock, active],
    queryFn: () =>
      productsApi.list({
        page: list.page,
        size: list.size,
        sort: list.sort,
        search: search || undefined,
        categoryId: category ? Number(category) : undefined,
        supplierId: supplier ? Number(supplier) : undefined,
        active: active ? active === 'yes' : undefined,
        lowStockOnly: stock === 'low' || undefined,
      }),
    placeholderData: keepPreviousData,
  });

  const remove = useMutation({
    mutationFn: productsApi.remove,
    onSuccess: () => {
      refresh(...STOCK_KEYS);
      showSuccess('Product removed');
    },
    onError: (error) => showError(extractErrorMessage(error)),
    onSettled: () => setRemoving(null),
  });

  const columns: DataTableColumn<ProductResponse>[] = [
    { id: 'name', label: 'Product', sortField: 'name', phone: 'name', render: (p) => <NameCell name={p.name} note={p.sku} onOpen={() => open(p.id)} /> },
    { id: 'category', label: 'Category', phone: 'hidden', render: (p) => p.categoryName },
    { id: 'supplier', label: 'Supplier', phone: 'hidden', wideOnly: true, render: (p) => p.supplierName || <Soft>None</Soft> },
    { id: 'price', label: 'Price', sortField: 'unitPrice', numeric: true, phone: 'number', render: (p) => formatCurrency(p.unitPrice) },
    ...(canViewAdminData
      ? [{ id: 'cost', label: 'Cost', numeric: true, phone: 'hidden', wideOnly: true, render: (p) => <Soft>{formatCurrency(p.costPrice)}</Soft> } satisfies DataTableColumn<ProductResponse>]
      : []),
    { id: 'quantity', label: 'In stock', sortField: 'quantity', numeric: true, phone: 'note', render: (p) => <Count value={p.quantity} word="in stock" /> },
    { id: 'status', label: 'Status', phone: 'state', render: (p) => <StatusLabel status={p.active ? stockStatus(p.quantity, p.reorderLevel) : 'INACTIVE'} /> },
    ...(canViewAdminData
      ? [{
          id: 'actions',
          label: 'Actions',
          align: 'right',
          phone: 'hidden',
          render: (p) => (
            <Stack direction="row" justifyContent="flex-end">
              <GuardedIconButton size="small" label={`Edit ${p.name}`} onClick={() => setForm(p)}>
                <EditOutlinedIcon fontSize="small" />
              </GuardedIconButton>
              <GuardedIconButton size="small" label={`Remove ${p.name}`} onClick={() => setRemoving(p)} disabled={!p.active}>
                <DeleteOutlineIcon fontSize="small" />
              </GuardedIconButton>
            </Stack>
          ),
        } satisfies DataTableColumn<ProductResponse>]
      : []),
  ];

  const addButton = canViewAdminData ? (
    <GuardedButton variant="contained" startIcon={<AddIcon />} onClick={() => setForm('add')}>Add product</GuardedButton>
  ) : null;

  return (
    <>
      <StockHeader
        tab="Products"
        subtitle="What you sell, with price and supplier."
        actions={
          <>
            <GuardedButton variant="outlined" startIcon={<LocalShippingOutlinedIcon />} onClick={() => setForm('receive')}>Receive stock</GuardedButton>
            {addButton}
          </>
        }
      />
      <FilterBar
        search={{ label: 'Name or product code', value: search, onChange: (value) => list.setFilter('search', value) }}
        active={list.activeFilters - (search ? 1 : 0)}
        onClear={list.clearFilters}
      >
        <SearchSelect source={activeCategories} size="small" label="Category" emptyLabel="All categories" value={category} onChange={(id) => list.setFilter('category', id)} />
        <SearchSelect source={activeSuppliers} size="small" label="Supplier" emptyLabel="All suppliers" value={supplier} onChange={(id) => list.setFilter('supplier', id)} />
        <TextField select size="small" label="Stock" value={stock === 'low' ? 'low' : ''} onChange={(event) => list.setFilter('stock', event.target.value)} slotProps={{ select: { displayEmpty: true } }}>
          <MenuItem value="">Any stock level</MenuItem>
          <MenuItem value="low">Needs stock</MenuItem>
        </TextField>
        <TextField select size="small" label="Active or inactive" value={active} onChange={(event) => list.setFilter('active', event.target.value)} slotProps={{ select: { displayEmpty: true } }}>
          <MenuItem value="">Active and inactive</MenuItem>
          <MenuItem value="yes">Active</MenuItem>
          <MenuItem value="no">Inactive</MenuItem>
        </TextField>
      </FilterBar>

      <DataTable
        label="Products"
        columns={columns}
        rowKey={(p) => p.id}
        onRowClick={(p) => open(p.id)}
        {...tableProps(list, query)}
        {...emptyList('product', list, search, {
          title: 'No products yet',
          description: 'Add the first product, then receive stock for it.',
          action: addButton,
        })}
      />

      <ProductPanel productId={openId} onClose={closePanel} />
      {form === 'receive' ? (
        <ReceiveDialog onClose={() => setForm(null)} />
      ) : form ? (
        <ProductFormDialog product={form === 'add' ? undefined : form} onClose={() => setForm(null)} />
      ) : null}
      <ConfirmDialog
        open={Boolean(removing)}
        title={`Remove ${removing?.name}?`}
        message="It disappears from New order and becomes inactive. Old orders keep it."
        confirmLabel="Remove product"
        loading={remove.isPending}
        onConfirm={() => removing && remove.mutate(removing.id)}
        onCancel={() => setRemoving(null)}
      />
    </>
  );
}
