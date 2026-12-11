import { useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Box,
  Button,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  MenuItem,
  Paper,
  Stack,
  TextField,
  Tooltip,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { suppliersApi } from '../api/suppliersApi';
import type { SupplierResponse } from '../api/types';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { DataTable, type DataTableColumn } from '../components/DataTable';
import { PageHeader } from '../components/PageHeader';
import { useAuth } from '../hooks/useAuth';
import { useDebounce } from '../hooks/useDebounce';
import { useToast } from '../hooks/useToast';
import { extractErrorMessage } from '../utils/errorUtils';

const supplierSchema = z.object({
  name: z.string().trim().min(1, 'Supplier name is required').max(150, 'Max 150 characters'),
  contactPerson: z.string().trim().max(100, 'Max 100 characters').optional().or(z.literal('')),
  email: z
    .string()
    .trim()
    .email('Enter a valid email')
    .max(150, 'Max 150 characters')
    .optional()
    .or(z.literal('')),
  phone: z.string().trim().max(30, 'Max 30 characters').optional().or(z.literal('')),
  address: z.string().trim().max(255, 'Max 255 characters').optional().or(z.literal('')),
});

type SupplierFormValues = z.infer<typeof supplierSchema>;

export function SuppliersPage() {
  const { hasRole } = useAuth();
  const isAdmin = hasRole(['ROLE_ADMIN']);
  const queryClient = useQueryClient();
  const { showSuccess, showError } = useToast();

  const [page, setPage] = useState(0);
  const [rowsPerPage, setRowsPerPage] = useState(20);
  const [sortField, setSortField] = useState('name');
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('asc');
  const [searchInput, setSearchInput] = useState('');
  const [activeFilter, setActiveFilter] = useState<'all' | 'true' | 'false'>('all');
  const debouncedSearch = useDebounce(searchInput, 350);

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingSupplier, setEditingSupplier] = useState<SupplierResponse | null>(null);
  const [deletingSupplier, setDeletingSupplier] = useState<SupplierResponse | null>(null);

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['suppliers', page, rowsPerPage, sortField, sortDirection, debouncedSearch, activeFilter],
    queryFn: () =>
      suppliersApi.list({
        page,
        size: rowsPerPage,
        sort: `${sortField},${sortDirection}`,
        search: debouncedSearch || undefined,
        active: activeFilter === 'all' ? undefined : activeFilter === 'true',
      }),
  });

  const form = useForm<SupplierFormValues>({
    resolver: zodResolver(supplierSchema),
    defaultValues: { name: '', contactPerson: '', email: '', phone: '', address: '' },
  });

  const saveMutation = useMutation({
    mutationFn: (values: SupplierFormValues) => {
      const payload = {
        name: values.name,
        contactPerson: values.contactPerson || undefined,
        email: values.email || undefined,
        phone: values.phone || undefined,
        address: values.address || undefined,
      };
      return editingSupplier
        ? suppliersApi.update(editingSupplier.id, payload)
        : suppliersApi.create(payload);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['suppliers'] });
      showSuccess(editingSupplier ? 'Supplier updated' : 'Supplier created');
      setDialogOpen(false);
      setEditingSupplier(null);
    },
    onError: (err) => showError(extractErrorMessage(err)),
  });

  const deleteMutation = useMutation({
    mutationFn: suppliersApi.remove,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['suppliers'] });
      showSuccess('Supplier deactivated');
      setDeletingSupplier(null);
    },
    onError: (err) => {
      showError(extractErrorMessage(err));
      setDeletingSupplier(null);
    },
  });

  const handleSort = (field: string) => {
    if (sortField === field) {
      setSortDirection((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortDirection('asc');
    }
    setPage(0);
  };

  const openCreate = () => {
    setEditingSupplier(null);
    form.reset({ name: '', contactPerson: '', email: '', phone: '', address: '' });
    setDialogOpen(true);
  };

  const openEdit = (supplier: SupplierResponse) => {
    setEditingSupplier(supplier);
    form.reset({
      name: supplier.name,
      contactPerson: supplier.contactPerson ?? '',
      email: supplier.email ?? '',
      phone: supplier.phone ?? '',
      address: supplier.address ?? '',
    });
    setDialogOpen(true);
  };

  const columns: DataTableColumn<SupplierResponse>[] = [
    { id: 'name', label: 'Supplier Name', sortField: 'name', render: (s) => s.name },
    { id: 'contactPerson', label: 'Contact', render: (s) => s.contactPerson || '—' },
    { id: 'email', label: 'Email', render: (s) => s.email || '—' },
    { id: 'phone', label: 'Phone', render: (s) => s.phone || '—' },
    {
      id: 'active',
      label: 'Status',
      sortField: 'active',
      render: (s) => (
        <Chip
          size="small"
          label={s.active ? 'Active' : 'Inactive'}
          color={s.active ? 'success' : 'default'}
          variant="outlined"
        />
      ),
    },
    ...(isAdmin
      ? [
          {
            id: 'actions',
            label: 'Actions',
            align: 'right' as const,
            render: (s: SupplierResponse) => (
              <Stack direction="row" spacing={0.5} justifyContent="flex-end">
                <Tooltip title="Edit supplier">
                  <IconButton size="small" aria-label={`Edit ${s.name}`} onClick={() => openEdit(s)}>
                    <EditOutlinedIcon fontSize="small" />
                  </IconButton>
                </Tooltip>
                <Tooltip title="Delete supplier">
                  <IconButton
                    size="small"
                    color="error"
                    aria-label={`Delete ${s.name}`}
                    onClick={() => setDeletingSupplier(s)}
                  >
                    <DeleteOutlineIcon fontSize="small" />
                  </IconButton>
                </Tooltip>
              </Stack>
            ),
          },
        ]
      : []),
  ];

  return (
    <Box>
      <PageHeader
        title="Suppliers"
        subtitle="Manage product vendors and sourcing contacts."
        actions={
          isAdmin ? (
            <Button variant="contained" startIcon={<AddIcon />} onClick={openCreate}>
              Create Supplier
            </Button>
          ) : null
        }
      />

      <Paper sx={{ p: 2, mb: 2 }}>
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
          <TextField
            size="small"
            label="Search suppliers"
            placeholder="Search by supplier name…"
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
        columns={columns}
        rows={data?.content ?? []}
        rowKey={(s) => s.id}
        totalElements={data?.totalElements ?? 0}
        page={page}
        rowsPerPage={rowsPerPage}
        sortField={sortField}
        sortDirection={sortDirection}
        loading={isLoading}
        error={error ? extractErrorMessage(error) : null}
        onRetry={() => refetch()}
        onPageChange={setPage}
        onRowsPerPageChange={(size) => {
          setRowsPerPage(size);
          setPage(0);
        }}
        onSortChange={handleSort}
      />

      <Dialog open={dialogOpen} onClose={() => setDialogOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>{editingSupplier ? 'Edit Supplier' : 'Create Supplier'}</DialogTitle>
        <Box component="form" onSubmit={form.handleSubmit((v) => saveMutation.mutate(v))} noValidate>
          <DialogContent>
            <Stack spacing={2} sx={{ mt: 0.5 }}>
              <TextField
                label="Supplier Name"
                fullWidth
                autoComplete="off"
                error={Boolean(form.formState.errors.name)}
                helperText={form.formState.errors.name?.message}
                {...form.register('name')}
              />
              <TextField
                label="Contact Person"
                fullWidth
                autoComplete="off"
                error={Boolean(form.formState.errors.contactPerson)}
                helperText={form.formState.errors.contactPerson?.message}
                {...form.register('contactPerson')}
              />
              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
                <TextField
                  label="Email"
                  type="email"
                  fullWidth
                  autoComplete="off"
                  spellCheck={false}
                  error={Boolean(form.formState.errors.email)}
                  helperText={form.formState.errors.email?.message}
                  {...form.register('email')}
                />
                <TextField
                  label="Phone"
                  type="tel"
                  fullWidth
                  autoComplete="off"
                  error={Boolean(form.formState.errors.phone)}
                  helperText={form.formState.errors.phone?.message}
                  {...form.register('phone')}
                />
              </Stack>
              <TextField
                label="Address"
                fullWidth
                multiline
                rows={2}
                autoComplete="off"
                error={Boolean(form.formState.errors.address)}
                helperText={form.formState.errors.address?.message}
                {...form.register('address')}
              />
            </Stack>
          </DialogContent>
          <DialogActions sx={{ px: 3, pb: 2 }}>
            <Button onClick={() => setDialogOpen(false)} color="inherit">
              Cancel
            </Button>
            <Button type="submit" variant="contained" disabled={saveMutation.isPending}>
              {saveMutation.isPending ? 'Saving…' : editingSupplier ? 'Save Changes' : 'Create Supplier'}
            </Button>
          </DialogActions>
        </Box>
      </Dialog>

      <ConfirmDialog
        open={Boolean(deletingSupplier)}
        title="Delete supplier?"
        message={`Deactivate supplier "${deletingSupplier?.name}"? Suppliers with active products cannot be deleted.`}
        confirmLabel="Delete Supplier"
        loading={deleteMutation.isPending}
        onConfirm={() => deletingSupplier && deleteMutation.mutate(deletingSupplier.id)}
        onCancel={() => setDeletingSupplier(null)}
      />
    </Box>
  );
}
