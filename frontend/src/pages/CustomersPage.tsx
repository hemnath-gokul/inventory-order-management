import { useState } from 'react';
import { keepPreviousData, useMutation, useQuery } from '@tanstack/react-query';
import { Box, Stack } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import { customersApi } from '../api/customersApi';
import type { CustomerResponse } from '../api/types';
import { ActiveFilter } from '../components/ActiveFilter';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { CustomerFormDialog } from '../components/CustomerFormDialog';
import { CustomerPanel } from '../components/CustomerPanel';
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

export function CustomersPage() {
  const { canViewAdminData } = usePermissions();
  const refresh = useRefresh();
  const { showSuccess, showError } = useToast();
  const list = useListParams(FILTERS, { sortField: 'name', sortDirection: 'asc' });
  const { search, active } = list.filters;
  const [openId, open, closePanel] = useOpenId('customer');
  const [form, setForm] = useState<'add' | CustomerResponse | null>(null);
  const [removing, setRemoving] = useState<CustomerResponse | null>(null);

  const query = useQuery({
    queryKey: ['customers', list.page, list.size, list.sort, search, active],
    queryFn: () =>
      customersApi.list({
        page: list.page,
        size: list.size,
        sort: list.sort,
        search: search || undefined,
        active: active ? active === 'yes' : undefined,
      }),
    placeholderData: keepPreviousData,
  });

  const remove = useMutation({
    mutationFn: customersApi.remove,
    onSuccess: () => {
      refresh('customers');
      showSuccess('Customer removed');
    },
    onError: (error) => showError(extractErrorMessage(error)),
    onSettled: () => setRemoving(null),
  });

  const columns: DataTableColumn<CustomerResponse>[] = [
    { id: 'name', label: 'Customer', sortField: 'name', phone: 'name', render: (c) => <NameCell name={c.name} onOpen={() => open(c.id)} /> },
    { id: 'email', label: 'Email', phone: 'note', render: (c) => <Soft>{c.email || 'None'}</Soft> },
    { id: 'phone', label: 'Phone', phone: 'hidden', render: (c) => <Box component="span" sx={{ whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>{c.phone || 'None'}</Box> },
    { id: 'address', label: 'Address', phone: 'hidden', wideOnly: true, render: (c) => <Soft>{c.address}</Soft> },
    { id: 'active', label: 'Status', sortField: 'active', phone: 'number', render: (c) => <StatusLabel status={c.active ? 'ACTIVE' : 'INACTIVE'} /> },
    {
      id: 'actions',
      label: 'Actions',
      align: 'right',
      phone: 'actions',
      render: (c) => (
        <Stack direction="row" justifyContent="flex-end">
          <GuardedIconButton size="small" label={`Edit ${c.name}`} onClick={() => setForm(c)}>
            <EditOutlinedIcon fontSize="small" />
          </GuardedIconButton>
          {canViewAdminData ? (
            <GuardedIconButton size="small" label={`Remove ${c.name}`} onClick={() => setRemoving(c)} disabled={!c.active}>
              <DeleteOutlineIcon fontSize="small" />
            </GuardedIconButton>
          ) : null}
        </Stack>
      ),
    },
  ];

  const addButton = <GuardedButton variant="contained" startIcon={<AddIcon />} onClick={() => setForm('add')}>Add customer</GuardedButton>;

  return (
    <>
      <PageHeader title="Customers" subtitle="People and shops that buy from you." actions={addButton} />
      <FilterBar
        search={{ label: 'Name, email or phone', value: search, onChange: (value) => list.setFilter('search', value) }}
        active={active ? 1 : 0}
        onClear={list.clearFilters}
      >
        <ActiveFilter value={active} onChange={(value) => list.setFilter('active', value)} />
      </FilterBar>
      <DataTable
        label="Customers"
        columns={columns}
        rowKey={(c) => c.id}
        onRowClick={(c) => open(c.id)}
        {...tableProps(list, query)}
        {...emptyList('customer', list, search, { title: 'No customers yet', description: 'You can sell without one. Add a customer to see their orders together.', action: addButton })}
      />
      {openId ? <CustomerPanel key={openId} customerId={openId} onClose={closePanel} /> : null}
      {form ? <CustomerFormDialog customer={form === 'add' ? undefined : form} onClose={() => setForm(null)} /> : null}
      <ConfirmDialog
        open={Boolean(removing)}
        title={`Remove ${removing?.name}?`}
        message="New orders can no longer choose this customer. Earlier orders keep the name."
        confirmLabel="Remove customer"
        loading={remove.isPending}
        onConfirm={() => removing && remove.mutate(removing.id)}
        onCancel={() => setRemoving(null)}
      />
    </>
  );
}
