import { useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { keepPreviousData, useMutation, useQuery } from '@tanstack/react-query';
import { IconButton, MenuItem, Stack, TextField, Tooltip } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import Inventory2OutlinedIcon from '@mui/icons-material/Inventory2Outlined';
import { useForm } from 'react-hook-form';
import { Link as RouterLink } from 'react-router-dom';
import { z } from 'zod';
import { categoriesApi } from '../api/categoriesApi';
import type { CategoryResponse } from '../api/types';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { DataTable, type DataTableColumn } from '../components/DataTable';
import { FilterBar } from '../components/FilterBar';
import { FormDialog } from '../components/FormDialog';
import { GuardedButton, GuardedIconButton } from '../components/GuardedButton';
import { NameCell } from '../components/NameCell';
import { Optional } from '../components/Optional';
import { Soft } from '../components/Soft';
import { StatusLabel } from '../components/StatusLabel';
import { StockHeader } from '../components/StockHeader';
import { tableProps, useListParams } from '../hooks/useListParams';
import { usePermissions } from '../hooks/usePermissions';
import { useRefresh } from '../hooks/useRefresh';
import { useToast } from '../hooks/useToast';
import { emptyList } from '../utils/emptyList';
import { extractErrorMessage } from '../utils/errorUtils';

const FILTERS = ['search', 'active'] as const;

export function CategoriesPage() {
  const { canViewAdminData } = usePermissions();
  const refresh = useRefresh();
  const { showSuccess, showError } = useToast();
  const list = useListParams(FILTERS, { sortField: 'name', sortDirection: 'asc' });
  const { search, active } = list.filters;
  const [form, setForm] = useState<'add' | CategoryResponse | null>(null);
  const [removing, setRemoving] = useState<CategoryResponse | null>(null);

  const query = useQuery({
    queryKey: ['categories', list.page, list.size, list.sort, search, active],
    queryFn: () =>
      categoriesApi.list({
        page: list.page,
        size: list.size,
        sort: list.sort,
        search: search || undefined,
        active: active ? active === 'yes' : undefined,
      }),
    placeholderData: keepPreviousData,
  });

  const remove = useMutation({
    mutationFn: categoriesApi.remove,
    onSuccess: () => {
      refresh('categories');
      showSuccess('Category removed');
    },
    onError: (error) => showError(extractErrorMessage(error)),
    onSettled: () => setRemoving(null),
  });

  const columns: DataTableColumn<CategoryResponse>[] = [
    { id: 'name', label: 'Category', sortField: 'name', phone: 'name', render: (c) => <NameCell name={c.name} /> },
    { id: 'description', label: 'Description', phone: 'note', render: (c) => <Soft>{c.description || 'No description'}</Soft> },
    { id: 'active', label: 'Status', sortField: 'active', phone: 'number', render: (c) => <StatusLabel status={c.active ? 'ACTIVE' : 'INACTIVE'} /> },
    {
      id: 'actions',
      label: 'Actions',
      align: 'right',
      phone: 'state',
      render: (c) => (
        <Stack direction="row" justifyContent="flex-end">
          <Tooltip title="Products in this category">
            <IconButton size="small" component={RouterLink} to={`/products?category=${c.id}`} aria-label={`Products in ${c.name}`}>
              <Inventory2OutlinedIcon fontSize="small" />
            </IconButton>
          </Tooltip>
          {canViewAdminData ? (
            <>
              <GuardedIconButton size="small" label={`Edit ${c.name}`} onClick={() => setForm(c)}>
                <EditOutlinedIcon fontSize="small" />
              </GuardedIconButton>
              <GuardedIconButton size="small" label={`Remove ${c.name}`} onClick={() => setRemoving(c)} disabled={!c.active}>
                <DeleteOutlineIcon fontSize="small" />
              </GuardedIconButton>
            </>
          ) : null}
        </Stack>
      ),
    },
  ];

  const addButton = canViewAdminData ? (
    <GuardedButton variant="contained" startIcon={<AddIcon />} onClick={() => setForm('add')}>Add category</GuardedButton>
  ) : null;

  return (
    <>
      <StockHeader tab="Categories" subtitle="Groups for the shelves and the reports." actions={addButton} />
      <FilterBar
        search={{ label: 'Category name', value: search, onChange: (value) => list.setFilter('search', value) }}
        active={active ? 1 : 0}
        onClear={list.clearFilters}
      >
        <TextField select size="small" label="Active or inactive" value={active} onChange={(event) => list.setFilter('active', event.target.value)} slotProps={{ select: { displayEmpty: true } }}>
          <MenuItem value="">Active and inactive</MenuItem>
          <MenuItem value="yes">Active</MenuItem>
          <MenuItem value="no">Inactive</MenuItem>
        </TextField>
      </FilterBar>
      <DataTable
        label="Categories"
        columns={columns}
        rowKey={(c) => c.id}
        {...tableProps(list, query)}
        {...emptyList('category', list, search, { title: 'No categories yet', description: 'A product needs a category. Add the first one.', action: addButton })}
      />
      {form ? <CategoryForm category={form === 'add' ? undefined : form} onClose={() => setForm(null)} /> : null}
      <ConfirmDialog
        open={Boolean(removing)}
        title={`Remove ${removing?.name}?`}
        message="It can no longer be chosen for a product. A category with active products stays: move them first."
        confirmLabel="Remove category"
        loading={remove.isPending}
        onConfirm={() => removing && remove.mutate(removing.id)}
        onCancel={() => setRemoving(null)}
      />
    </>
  );
}

const categorySchema = z.object({
  name: z.string().trim().min(1, 'Enter a name').max(100, 'Max 100 characters'),
  description: z.string().trim().max(255, 'Max 255 characters').optional().or(z.literal('')),
});

type CategoryValues = z.infer<typeof categorySchema>;

function CategoryForm({ category, onClose }: { category?: CategoryResponse; onClose: () => void }) {
  const refresh = useRefresh();
  const { showSuccess } = useToast();
  const form = useForm<CategoryValues>({
    resolver: zodResolver(categorySchema),
    defaultValues: { name: category?.name ?? '', description: category?.description ?? '' },
  });
  const { errors, isDirty } = form.formState;
  const save = useMutation({
    mutationFn: ({ name, description }: CategoryValues) => {
      const payload = { name, description: description || undefined };
      return category ? categoriesApi.update(category.id, payload) : categoriesApi.create(payload);
    },
    onSuccess: () => {
      // The lists of products show the name of their category.
      refresh('categories', 'products', 'inventory');
      showSuccess(category ? 'Category saved' : 'Category added');
      onClose();
    },
  });

  return (
    <FormDialog
      title={category ? 'Edit category' : 'Add category'}
      submitLabel={category ? 'Save category' : 'Add category'}
      maxWidth="xs"
      pending={save.isPending}
      dirty={isDirty}
      error={save.error ? extractErrorMessage(save.error) : null}
      onSubmit={form.handleSubmit((values) => save.mutate(values))}
      onClose={onClose}
    >
      <TextField label="Name" autoFocus error={Boolean(errors.name)} helperText={errors.name?.message} {...form.register('name')} />
      <TextField
        label={<Optional>Description</Optional>}
        multiline
        minRows={2}
        error={Boolean(errors.description)}
        helperText={errors.description?.message}
        {...form.register('description')}
      />
    </FormDialog>
  );
}
