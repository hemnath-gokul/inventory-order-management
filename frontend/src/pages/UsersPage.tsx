import { useState } from 'react';
import { keepPreviousData, useMutation, useQuery } from '@tanstack/react-query';
import { Stack } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import BlockIcon from '@mui/icons-material/Block';
import CheckIcon from '@mui/icons-material/Check';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import KeyOutlinedIcon from '@mui/icons-material/KeyOutlined';
import type { UserResponse } from '../api/types';
import { usersApi } from '../api/usersApi';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { DataTable, type DataTableColumn } from '../components/DataTable';
import { FilterBar } from '../components/FilterBar';
import { GuardedButton, GuardedIconButton } from '../components/GuardedButton';
import { NameCell } from '../components/NameCell';
import { PageHeader } from '../components/PageHeader';
import { ChangePasswordDialog } from '../components/ProfileDialogs';
import { Soft } from '../components/Soft';
import { StatusLabel } from '../components/StatusLabel';
import { AddUserDialog, EditUserDialog, SetPasswordDialog } from '../components/UserDialogs';
import { useAuth } from '../hooks/useAuth';
import { tableProps, useListParams } from '../hooks/useListParams';
import { useRefresh } from '../hooks/useRefresh';
import { useToast } from '../hooks/useToast';
import { emptyList } from '../utils/emptyList';
import { extractErrorMessage } from '../utils/errorUtils';
import { formatDate } from '../utils/formatters';
import { roleName } from '../utils/person';

const FILTERS = ['search'] as const;

export function UsersPage() {
  const { user: me } = useAuth();
  const refresh = useRefresh();
  const { showSuccess, showError } = useToast();
  const list = useListParams(FILTERS, { sortField: 'fullName', sortDirection: 'asc' });
  const { search } = list.filters;
  const [form, setForm] = useState<{ name: 'add' } | { name: 'edit' | 'password'; user: UserResponse } | null>(null);
  const [switching, setSwitching] = useState<UserResponse | null>(null);
  const close = () => setForm(null);

  const query = useQuery({
    queryKey: ['users', list.page, list.size, list.sort, search],
    queryFn: () => usersApi.list({ page: list.page, size: list.size, sort: list.sort, search: search || undefined }),
    placeholderData: keepPreviousData,
  });

  const change = useMutation({
    mutationFn: (user: UserResponse) => usersApi.updateStatus(user.id, !user.enabled),
    onSuccess: (_answer, user) => {
      refresh('users');
      showSuccess(user.enabled ? 'User disabled' : 'User enabled');
    },
    onError: (error) => showError(extractErrorMessage(error)),
    onSettled: () => setSwitching(null),
  });

  const columns: DataTableColumn<UserResponse>[] = [
    { id: 'fullName', label: 'Name', sortField: 'fullName', phone: 'name', render: (u) => <NameCell name={u.id === me?.id ? `${u.fullName} (you)` : u.fullName} /> },
    { id: 'email', label: 'Email', sortField: 'email', phone: 'note', render: (u) => <Soft>{u.email}</Soft> },
    { id: 'role', label: 'Role', phone: 'state', render: (u) => roleName(u.role) },
    { id: 'enabled', label: 'Status', sortField: 'enabled', phone: 'number', render: (u) => <StatusLabel status={u.enabled ? 'ACTIVE' : 'DISABLED'} /> },
    { id: 'createdAt', label: 'Since', sortField: 'createdAt', phone: 'hidden', wideOnly: true, render: (u) => <Soft>{formatDate(u.createdAt)}</Soft> },
    {
      id: 'actions',
      label: 'Actions',
      align: 'right',
      phone: 'actions',
      render: (u) =>
        u.role === 'ROLE_DEMO' ? (
          <Soft>Set up on the server</Soft>
        ) : (
          <Stack direction="row" justifyContent="flex-end">
            <GuardedIconButton size="small" label={`Edit ${u.fullName}`} onClick={() => setForm({ name: 'edit', user: u })}>
              <EditOutlinedIcon fontSize="small" />
            </GuardedIconButton>
            <GuardedIconButton size="small" label={u.id === me?.id ? 'Change your password' : `Set a new password for ${u.fullName}`} onClick={() => setForm({ name: 'password', user: u })}>
              <KeyOutlinedIcon fontSize="small" />
            </GuardedIconButton>
            {u.id === me?.id ? null : (
              <GuardedIconButton size="small" label={`${u.enabled ? 'Disable' : 'Enable'} ${u.fullName}`} onClick={() => setSwitching(u)}>
                {u.enabled ? <BlockIcon fontSize="small" /> : <CheckIcon fontSize="small" />}
              </GuardedIconButton>
            )}
          </Stack>
        ),
    },
  ];

  const addButton = <GuardedButton variant="contained" startIcon={<AddIcon />} onClick={() => setForm({ name: 'add' })}>Add user</GuardedButton>;

  return (
    <>
      <PageHeader title="Users" subtitle="Who may sign in, and what they may do." actions={addButton} />
      <FilterBar search={{ label: 'Name or email', value: search, onChange: (value) => list.setFilter('search', value) }} />
      <DataTable
        label="Users"
        columns={columns}
        rowKey={(u) => u.id}
        {...tableProps(list, query)}
        {...emptyList('user', list, search, { title: 'No users yet', description: 'Add everybody who works with StockLedger.', action: addButton })}
      />
      {form?.name === 'add' ? <AddUserDialog onClose={close} /> : null}
      {form?.name === 'edit' ? <EditUserDialog user={form.user} isSelf={form.user.id === me?.id} onClose={close} /> : null}
      {form?.name === 'password' ? (
        form.user.id === me?.id ? <ChangePasswordDialog onClose={close} /> : <SetPasswordDialog user={form.user} onClose={close} />
      ) : null}
      <ConfirmDialog
        open={Boolean(switching)}
        title={`${switching?.enabled ? 'Disable' : 'Enable'} ${switching?.fullName}?`}
        message={
          switching?.enabled
            ? 'They can no longer sign in. Everything they did stays.'
            : 'They can sign in again with their password.'
        }
        confirmLabel={switching?.enabled ? 'Disable user' : 'Enable user'}
        confirmColor={switching?.enabled ? 'error' : 'primary'}
        loading={change.isPending}
        onConfirm={() => switching && change.mutate(switching)}
        onCancel={() => setSwitching(null)}
      />
    </>
  );
}
