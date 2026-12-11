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
import { categoriesApi } from '../api/categoriesApi';
import type { CategoryResponse } from '../api/types';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { DataTable, type DataTableColumn } from '../components/DataTable';
import { PageHeader } from '../components/PageHeader';
import { useAuth } from '../hooks/useAuth';
import { useDebounce } from '../hooks/useDebounce';
import { useToast } from '../hooks/useToast';
import { extractErrorMessage } from '../utils/errorUtils';
import { formatDateTime } from '../utils/formatters';

const categorySchema = z.object({
  name: z.string().trim().min(1, 'Category name is required').max(100, 'Max 100 characters'),
  description: z.string().trim().max(255, 'Max 255 characters').optional().or(z.literal('')),
});

type CategoryFormValues = z.infer<typeof categorySchema>;

export function CategoriesPage() {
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
  const [editingCategory, setEditingCategory] = useState<CategoryResponse | null>(null);
  const [deletingCategory, setDeletingCategory] = useState<CategoryResponse | null>(null);

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['categories', page, rowsPerPage, sortField, sortDirection, debouncedSearch, activeFilter],
    queryFn: () =>
      categoriesApi.list({
        page,
        size: rowsPerPage,
        sort: `${sortField},${sortDirection}`,
        search: debouncedSearch || undefined,
        active: activeFilter === 'all' ? undefined : activeFilter === 'true',
      }),
  });

  const form = useForm<CategoryFormValues>({
    resolver: zodResolver(categorySchema),
    defaultValues: { name: '', description: '' },
  });

  const saveMutation = useMutation({
    mutationFn: (values: CategoryFormValues) => {
      const payload = { name: values.name, description: values.description || undefined };
      return editingCategory
        ? categoriesApi.update(editingCategory.id, payload)
        : categoriesApi.create(payload);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['categories'] });
      showSuccess(editingCategory ? 'Category updated' : 'Category created');
      setDialogOpen(false);
      setEditingCategory(null);
    },
    onError: (err) => showError(extractErrorMessage(err)),
  });

  const deleteMutation = useMutation({
    mutationFn: categoriesApi.remove,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['categories'] });
      showSuccess('Category deactivated');
      setDeletingCategory(null);
    },
    onError: (err) => {
      showError(extractErrorMessage(err));
      setDeletingCategory(null);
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
    setEditingCategory(null);
    form.reset({ name: '', description: '' });
    setDialogOpen(true);
  };

  const openEdit = (category: CategoryResponse) => {
    setEditingCategory(category);
    form.reset({ name: category.name, description: category.description ?? '' });
    setDialogOpen(true);
  };

  const columns: DataTableColumn<CategoryResponse>[] = [
    { id: 'name', label: 'Name', sortField: 'name', render: (c) => c.name },
    {
      id: 'description',
      label: 'Description',
      render: (c) => c.description || '—',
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
    ...(isAdmin
      ? [
          {
            id: 'actions',
            label: 'Actions',
            align: 'right' as const,
            render: (c: CategoryResponse) => (
              <Stack direction="row" spacing={0.5} justifyContent="flex-end">
                <Tooltip title="Edit category">
                  <IconButton size="small" aria-label={`Edit ${c.name}`} onClick={() => openEdit(c)}>
                    <EditOutlinedIcon fontSize="small" />
                  </IconButton>
                </Tooltip>
                <Tooltip title="Delete category">
                  <IconButton
                    size="small"
                    color="error"
                    aria-label={`Delete ${c.name}`}
                    onClick={() => setDeletingCategory(c)}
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
        title="Categories"
        subtitle="Manage product category groupings."
        actions={
          isAdmin ? (
            <Button variant="contained" startIcon={<AddIcon />} onClick={openCreate}>
              Create Category
            </Button>
          ) : null
        }
      />

      <Paper sx={{ p: 2, mb: 2 }}>
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
          <TextField
            size="small"
            label="Search categories"
            placeholder="Search by category name…"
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
        rowKey={(c) => c.id}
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
        <DialogTitle>{editingCategory ? 'Edit Category' : 'Create Category'}</DialogTitle>
        <Box component="form" onSubmit={form.handleSubmit((v) => saveMutation.mutate(v))} noValidate>
          <DialogContent>
            <Stack spacing={2} sx={{ mt: 0.5 }}>
              <TextField
                label="Name"
                fullWidth
                autoComplete="off"
                error={Boolean(form.formState.errors.name)}
                helperText={form.formState.errors.name?.message}
                {...form.register('name')}
              />
              <TextField
                label="Description"
                fullWidth
                multiline
                rows={3}
                autoComplete="off"
                error={Boolean(form.formState.errors.description)}
                helperText={form.formState.errors.description?.message}
                {...form.register('description')}
              />
            </Stack>
          </DialogContent>
          <DialogActions sx={{ px: 3, pb: 2 }}>
            <Button onClick={() => setDialogOpen(false)} color="inherit">
              Cancel
            </Button>
            <Button type="submit" variant="contained" disabled={saveMutation.isPending}>
              {saveMutation.isPending ? 'Saving…' : editingCategory ? 'Save Changes' : 'Create Category'}
            </Button>
          </DialogActions>
        </Box>
      </Dialog>

      <ConfirmDialog
        open={Boolean(deletingCategory)}
        title="Delete category?"
        message={`Deactivate category "${deletingCategory?.name}"? Categories with active products cannot be deleted.`}
        confirmLabel="Delete Category"
        loading={deleteMutation.isPending}
        onConfirm={() => deletingCategory && deleteMutation.mutate(deletingCategory.id)}
        onCancel={() => setDeletingCategory(null)}
      />
    </Box>
  );
}
