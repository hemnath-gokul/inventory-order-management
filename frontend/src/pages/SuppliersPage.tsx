import { useState } from 'react';
import { keepPreviousData, useMutation, useQuery } from '@tanstack/react-query';
import { Box, Stack } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import { suppliersApi } from '../api/suppliersApi';
import type { SupplierResponse } from '../api/types';
import { ActiveFilter } from '../components/ActiveFilter';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { SupplierFormDialog } from '../components/SupplierFormDialog';
import { SupplierPanel } from '../components/SupplierPanel';
import { DataTable, type DataTableColumn } from '../components/DataTable';
import { FilterBar } from '../components/FilterBar';
import { GuardedButton, GuardedIconButton } from '../components/GuardedButton';
import { NameCell } from '../components/NameCell';
import { PageHeader } from '../components/PageHeader';
import { Soft } from '../components/Soft';
import { StatusLabel } from '../components/StatusLabel';
import { tableProps, useListParams } from '../hooks/useListParams';
import { useOpenId } from '../hooks/useOpenId';
import { usePermissions } from '../hooks/usePermissions';
import { useRefresh } from '../hooks/useRefresh';
import { useToast } from '../hooks/useToast';
import { emptyList } from '../utils/emptyList';
import { extractErrorMessage } from '../utils/errorUtils';

const FILTERS = ['search', 'active'] as const;

export function SuppliersPage() {
  const { canViewAdminData } = usePermissions();
  const refresh = useRefresh();
  const { showSuccess, showError } = useToast();
  const list = useListParams(FILTERS, { sortField: 'name', sortDirection: 'asc' });
  const { search, active } = list.filters;
  const [openId, open, closePanel] = useOpenId('supplier');
  const [form, setForm] = useState<'add' | SupplierResponse | null>(null);
  const [removing, setRemoving] = useState<SupplierResponse | null>(null);

  const query = useQuery({
    queryKey: ['suppliers', list.page, list.size, list.sort, search, active],
    queryFn: () =>
      suppliersApi.list({
        page: list.page,
        size: list.size,
        sort: list.sort,
        search: search || undefined,
        active: active ? active === 'yes' : undefined,
      }),
    placeholderData: keepPreviousData,
  });

  const remove = useMutation({
    mutationFn: suppliersApi.remove,
    onSuccess: () => {
      refresh('suppliers');
      showSuccess('Supplier removed');
    },
    onError: (error) => showError(extractErrorMessage(error)),
    onSettled: () => setRemoving(null),
  });

  const columns: DataTableColumn<SupplierResponse>[] = [
    { id: 'name', label: 'Supplier', sortField: 'name', phone: 'name', render: (c) => <NameCell name={c.name} onOpen={() => open(c.id)} /> },
    { id: 'contactPerson', label: 'Contact', phone: 'note', render: (c) => c.contactPerson || <Soft>None</Soft> },
    { id: 'email', label: 'Email', phone: 'hidden', wideOnly: true, render: (c) => <Soft>{c.email || 'None'}</Soft> },
    { id: 'phone', label: 'Phone', phone: 'state', render: (c) => <Box component="span" sx={{ whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>{c.phone || 'None'}</Box> },
    { id: 'active', label: 'Status', sortField: 'active', phone: 'number', render: (c) => <StatusLabel status={c.active ? 'ACTIVE' : 'INACTIVE'} /> },
    ...(canViewAdminData ? [{
      id: 'actions',
      label: 'Actions',
      align: 'right',
      phone: 'actions',
      render: (c) => (
        <Stack direction="row" justifyContent="flex-end">
          <GuardedIconButton size="small" label={`Edit ${c.name}`} onClick={() => setForm(c)}>
            <EditOutlinedIcon fontSize="small" />
          </GuardedIconButton>
          <GuardedIconButton size="small" label={`Remove ${c.name}`} onClick={() => setRemoving(c)} disabled={!c.active}>
              <DeleteOutlineIcon fontSize="small" />
            </GuardedIconButton>
        </Stack>
      ),
    } satisfies DataTableColumn<SupplierResponse>] : []),
  ];

  const addButton = canViewAdminData ? (
    <GuardedButton variant="contained" startIcon={<AddIcon />} onClick={() => setForm('add')}>Add supplier</GuardedButton>
  ) : null;

  return (
    <>
      <PageHeader title="Suppliers" subtitle="Where your stock comes from." actions={addButton} />
      <FilterBar
        search={{ label: 'Supplier name', value: search, onChange: (value) => list.setFilter('search', value) }}
        active={active ? 1 : 0}
        onClear={list.clearFilters}
      >
        <ActiveFilter value={active} onChange={(value) => list.setFilter('active', value)} />
      </FilterBar>
      <DataTable
        label="Suppliers"
        columns={columns}
        rowKey={(c) => c.id}
        onRowClick={(c) => open(c.id)}
        {...tableProps(list, query)}
        {...emptyList('supplier', list, search, { title: 'No suppliers yet', description: 'Add a supplier to order stock from them.', action: addButton })}
      />
      {openId ? <SupplierPanel key={openId} supplierId={openId} onClose={closePanel} /> : null}
      {form ? <SupplierFormDialog supplier={form === 'add' ? undefined : form} onClose={() => setForm(null)} /> : null}
      <ConfirmDialog
        open={Boolean(removing)}
        title={`Remove ${removing?.name}?`}
        message="It can no longer be chosen for a product or a purchase order. A supplier with active products stays: give them another one first."
        confirmLabel="Remove supplier"
        loading={remove.isPending}
        onConfirm={() => removing && remove.mutate(removing.id)}
        onCancel={() => setRemoving(null)}
      />
    </>
  );
}
