import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Box, Button, Chip, IconButton, MenuItem, Paper, Stack, TextField, Tooltip, Typography } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import { useSearchParams } from 'react-router-dom';
import { customersApi } from '../api/customersApi';
import type { CustomerRequest, CustomerResponse } from '../api/types';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { CustomerFormDialog } from '../components/CustomerFormDialog';
import { DataTable, type DataTableColumn } from '../components/DataTable';
import { PageHeader } from '../components/PageHeader';
import { usePermissions } from '../hooks/usePermissions';
import { useDebounce } from '../hooks/useDebounce';
import { useToast } from '../hooks/useToast';
import { extractErrorMessage } from '../utils/errorUtils';
import { formatDateTime } from '../utils/formatters';

export function CustomersPage() {
  const { isAdmin, canWrite } = usePermissions();
  const queryClient = useQueryClient();
  const { showSuccess, showError } = useToast();

  const [page, setPage] = useState(0);
  const [rowsPerPage, setRowsPerPage] = useState(20);
  const [sortField, setSortField] = useState('name');
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('asc');
  const [searchInput, setSearchInput] = useState(useSearchParams()[0].get('search') ?? '');
  const [activeFilter, setActiveFilter] = useState<'all' | 'true' | 'false'>('all');
  const debouncedSearch = useDebounce(searchInput, 350);

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState<CustomerResponse | null>(null);
  const [deletingCustomer, setDeletingCustomer] = useState<CustomerResponse | null>(null);

  const customersQuery = useQuery({
    queryKey: ['customers', page, rowsPerPage, sortField, sortDirection, debouncedSearch, activeFilter],
    queryFn: () =>
      customersApi.list({
        page,
        size: rowsPerPage,
        sort: `${sortField},${sortDirection}`,
        search: debouncedSearch || undefined,
        active: activeFilter === 'all' ? undefined : activeFilter === 'true',
      }),
  });

  const saveMutation = useMutation({
    mutationFn: (payload: CustomerRequest) =>
      editingCustomer
        ? customersApi.update(editingCustomer.id, payload)
        : customersApi.create(payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['customers'] });
      showSuccess(editingCustomer ? 'Customer updated' : 'Customer created');
      setDialogOpen(false);
      setEditingCustomer(null);
    },
    onError: (err) => showError(extractErrorMessage(err)),
  });

  const deleteMutation = useMutation({
    mutationFn: customersApi.remove,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['customers'] });
      showSuccess('Customer deactivated');
      setDeletingCustomer(null);
    },
    onError: (err) => {
      showError(extractErrorMessage(err));
      setDeletingCustomer(null);
    },
  });

  const handleSortChange = (field: string) => {
    if (sortField === field) {
      setSortDirection((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortDirection('asc');
    }
    setPage(0);
  };

  const columns: DataTableColumn<CustomerResponse>[] = [
    {
      id: 'name',
      label: 'Customer',
      sortField: 'name',
      render: (c) => (
        <Box>
          <Typography variant="body2" fontWeight={600}>
            {c.name}
          </Typography>
          {c.address ? (
            <Typography variant="caption" color="text.secondary" noWrap display="block" sx={{ maxWidth: 260 }}>
              {c.address}
            </Typography>
          ) : null}
        </Box>
      ),
    },
    {
      id: 'email',
      label: 'Email',
      render: (c) => c.email || '—',
    },
    {
      id: 'phone',
      label: 'Phone',
      render: (c) => c.phone || '—',
    },
    {
      id: 'active',
      label: 'Status',
      sortField: 'active',
      render: (c) => (
        <Chip
          size="small"
          label={c.active ? 'Active' : 'Inactive'}
          color={c.active ? 'success' : 'default'}
          variant="outlined"
        />
      ),
    },
    {
      id: 'updatedAt',
      label: 'Updated',
      sortField: 'updatedAt',
      render: (c) => formatDateTime(c.updatedAt),
    },
    {
      id: 'actions',
      label: 'Actions',
      align: 'right',
      render: (c) => (
        <Stack direction="row" spacing={0.5} justifyContent="flex-end">
          <Tooltip title="Edit customer">
            <IconButton
              size="small"
              aria-label={`Edit ${c.name}`}
              onClick={() => {
                setEditingCustomer(c);
                setDialogOpen(true);
              }}
            >
              <EditOutlinedIcon fontSize="small" />
            </IconButton>
          </Tooltip>
          {isAdmin ? (
            <Tooltip title="Delete customer">
              <IconButton
                size="small"
                color="error"
                aria-label={`Delete ${c.name}`}
                onClick={() => setDeletingCustomer(c)}
              >
                <DeleteOutlineIcon fontSize="small" />
              </IconButton>
            </Tooltip>
          ) : null}
        </Stack>
      ),
    },
  ];

  return (
    <Box>
      <PageHeader
        title="Customers"
        subtitle="Manage customer accounts, contact records, and order profiles."
        actions={
          canWrite ? (
            <Button
              variant="contained"
              startIcon={<AddIcon />}
              onClick={() => {
                setEditingCustomer(null);
                setDialogOpen(true);
              }}
            >
              Create Customer
            </Button>
          ) : undefined
        }
      />

      <Paper sx={{ p: 2, mb: 2 }}>
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} useFlexGap flexWrap="wrap">
          <TextField
            size="small"
            label="Search customers"
            placeholder="Search by name, email, or phone…"
            value={searchInput}
            onChange={(e) => {
              setSearchInput(e.target.value);
              setPage(0);
            }}
            sx={{ width: { xs: '100%', sm: 300 } }}
          />
          <TextField
            select
            size="small"
            label="Status"
            value={activeFilter}
            onChange={(e) => {
              setActiveFilter(e.target.value as 'all' | 'true' | 'false');
              setPage(0);
            }}
            sx={{ width: { xs: '100%', sm: 160 } }}
          >
            <MenuItem value="all">All</MenuItem>
            <MenuItem value="true">Active</MenuItem>
            <MenuItem value="false">Inactive</MenuItem>
          </TextField>
        </Stack>
      </Paper>

      <DataTable
        columns={canWrite ? columns : columns.filter((column) => column.id !== 'actions')}
        rows={customersQuery.data?.content ?? []}
        rowKey={(c) => c.id}
        totalElements={customersQuery.data?.totalElements ?? 0}
        page={page}
        rowsPerPage={rowsPerPage}
        sortField={sortField}
        sortDirection={sortDirection}
        loading={customersQuery.isLoading}
        error={customersQuery.error ? extractErrorMessage(customersQuery.error) : null}
        onRetry={() => customersQuery.refetch()}
        onPageChange={setPage}
        onRowsPerPageChange={(size) => {
          setRowsPerPage(size);
          setPage(0);
        }}
        onSortChange={handleSortChange}
        emptyTitle="No customers found"
        emptyDescription="Add a customer or adjust your search filter."
      />

      <CustomerFormDialog
        open={dialogOpen}
        customer={editingCustomer}
        loading={saveMutation.isPending}
        onClose={() => {
          setDialogOpen(false);
          setEditingCustomer(null);
        }}
        onSubmit={(payload) => saveMutation.mutate(payload)}
      />

      <ConfirmDialog
        open={Boolean(deletingCustomer)}
        title="Delete Customer"
        message={
          deletingCustomer
            ? `Deactivate customer "${deletingCustomer.name}"? Existing orders will preserve their record.`
            : ''
        }
        confirmLabel="Deactivate"
        confirmColor="error"
        loading={deleteMutation.isPending}
        onCancel={() => setDeletingCustomer(null)}
        onConfirm={() => deletingCustomer && deleteMutation.mutate(deletingCustomer.id)}
      />
    </Box>
  );
}
