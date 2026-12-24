import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Box,
  Button,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControlLabel,
  IconButton,
  MenuItem,
  Paper,
  Stack,
  Switch,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import { Controller, useForm } from 'react-hook-form';
import { useSearchParams } from 'react-router-dom';
import { z } from 'zod';
import { categoriesApi } from '../api/categoriesApi';
import { productsApi } from '../api/productsApi';
import { suppliersApi } from '../api/suppliersApi';
import type { ProductResponse } from '../api/types';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { DataTable, type DataTableColumn } from '../components/DataTable';
import { PageHeader } from '../components/PageHeader';
import { useAuth } from '../hooks/useAuth';
import { useDebounce } from '../hooks/useDebounce';
import { useToast } from '../hooks/useToast';
import { extractErrorMessage } from '../utils/errorUtils';
import { formatCurrency } from '../utils/formatters';
import {
  emptyAsMissing, MAX_AMOUNT, MAX_QUANTITY, numberFormResolver, TOO_EXPENSIVE, TOO_MANY,
} from '../utils/numberFields';
import { MONO_FONT_FAMILY } from '../utils/theme';

const SKU_REGEX = /^[A-Za-z0-9][A-Za-z0-9_-]{1,63}$/;

const OPTIONAL_NUMBER = 'Enter a number, or leave this empty';

const productFormSchema = z.object({
  sku: z
    .string()
    .trim()
    .regex(SKU_REGEX, 'SKU must be 2–64 chars (letters, digits, hyphens, underscores)'),
  name: z.string().trim().min(1, 'Product name is required').max(150, 'Max 150 characters'),
  description: z.string().trim().max(1000, 'Max 1000 characters').optional().or(z.literal('')),
  categoryId: z.coerce.number().int().positive('Select a category'),
  supplierId: z.union([z.coerce.number().int().positive(), z.literal('')]).optional(),
  unitPrice: emptyAsMissing(
    z.coerce.number('Enter a price').min(0, 'Unit price must be >= 0').max(MAX_AMOUNT, TOO_EXPENSIVE)
      .multipleOf(0.01, 'Max 2 decimals'),
  ),
  // Empty means that the cost is not known. That is not the same as a cost of 0.
  costPrice: emptyAsMissing(
    z.coerce.number(OPTIONAL_NUMBER).min(0, 'Cost price must be >= 0').max(MAX_AMOUNT, TOO_EXPENSIVE)
      .multipleOf(0.01, 'Max 2 decimals').optional(),
  ),
  quantity: emptyAsMissing(
    z.coerce.number(OPTIONAL_NUMBER).max(MAX_QUANTITY, TOO_MANY).int('Enter a whole number')
      .min(0, 'Quantity must be >= 0').optional(),
  ),
  reorderLevel: emptyAsMissing(
    z.coerce.number('Enter a reorder level').max(MAX_QUANTITY, TOO_MANY).int('Enter a whole number')
      .min(0, 'Reorder level must be >= 0'),
  ),
});

// A number field holds text while it is being edited. The schema turns it into a number.
type ProductFormInput = z.input<typeof productFormSchema>;
type ProductFormValues = z.output<typeof productFormSchema>;

export function ProductsPage() {
  const { hasRole } = useAuth();
  const isAdmin = hasRole(['ROLE_ADMIN']);
  const queryClient = useQueryClient();
  const { showSuccess, showError } = useToast();
  const [searchParams] = useSearchParams();
  const initialQuerySearch = searchParams.get('search') ?? '';

  const [page, setPage] = useState(0);
  const [rowsPerPage, setRowsPerPage] = useState(20);
  const [sortField, setSortField] = useState('name');
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('asc');
  const [searchInput, setSearchInput] = useState(initialQuerySearch);
  const [categoryFilter, setCategoryFilter] = useState<string>('');
  const [supplierFilter, setSupplierFilter] = useState<string>('');
  const [activeFilter, setActiveFilter] = useState<'all' | 'true' | 'false'>('all');
  const [lowStockOnly, setLowStockOnly] = useState(false);
  const debouncedSearch = useDebounce(searchInput, 350);

  useEffect(() => {
    const paramSearch = searchParams.get('search');
    if (paramSearch !== null) {
      setSearchInput(paramSearch);
      setPage(0);
    }
  }, [searchParams]);

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<ProductResponse | null>(null);
  const [deletingProduct, setDeletingProduct] = useState<ProductResponse | null>(null);

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: [
      'products',
      page,
      rowsPerPage,
      sortField,
      sortDirection,
      debouncedSearch,
      categoryFilter,
      supplierFilter,
      activeFilter,
      lowStockOnly,
    ],
    queryFn: () =>
      productsApi.list({
        page,
        size: rowsPerPage,
        sort: `${sortField},${sortDirection}`,
        search: debouncedSearch || undefined,
        categoryId: categoryFilter ? Number(categoryFilter) : undefined,
        supplierId: supplierFilter ? Number(supplierFilter) : undefined,
        active: activeFilter === 'all' ? undefined : activeFilter === 'true',
        lowStockOnly,
      }),
  });

  const categoriesQuery = useQuery({
    queryKey: ['categories', 'dropdown'],
    queryFn: () => categoriesApi.list({ page: 0, size: 100, sort: 'name,asc', active: true }),
  });

  const suppliersQuery = useQuery({
    queryKey: ['suppliers', 'dropdown'],
    queryFn: () => suppliersApi.list({ page: 0, size: 100, sort: 'name,asc', active: true }),
  });

  const form = useForm<ProductFormInput, unknown, ProductFormValues>({
    resolver: numberFormResolver(productFormSchema),
    defaultValues: {
      sku: '',
      name: '',
      description: '',
      categoryId: 0,
      supplierId: '',
      unitPrice: 0,
      costPrice: '',
      quantity: 0,
      reorderLevel: 10,
    },
  });

  const saveMutation = useMutation({
    mutationFn: (values: ProductFormValues) => {
      const supplierId = values.supplierId === '' || values.supplierId === undefined
        ? null
        : Number(values.supplierId);
      const costPrice = values.costPrice ?? null;

      if (editingProduct) {
        return productsApi.update(editingProduct.id, {
          sku: values.sku,
          name: values.name,
          description: values.description || undefined,
          categoryId: values.categoryId,
          supplierId,
          unitPrice: values.unitPrice,
          costPrice,
          reorderLevel: values.reorderLevel,
          expectedVersion: editingProduct.version,
        });
      }

      return productsApi.create({
        sku: values.sku,
        name: values.name,
        description: values.description || undefined,
        categoryId: values.categoryId,
        supplierId,
        unitPrice: values.unitPrice,
        costPrice,
        quantity: values.quantity,
        reorderLevel: values.reorderLevel,
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['products'] });
      showSuccess(editingProduct ? 'Product updated' : 'Product created');
      setDialogOpen(false);
      setEditingProduct(null);
    },
    onError: (err) => showError(extractErrorMessage(err)),
  });

  const deleteMutation = useMutation({
    mutationFn: productsApi.remove,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['products'] });
      showSuccess('Product deactivated');
      setDeletingProduct(null);
    },
    onError: (err) => {
      showError(extractErrorMessage(err));
      setDeletingProduct(null);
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
    const firstCategoryId = categoriesQuery.data?.content[0]?.id ?? 0;
    setEditingProduct(null);
    form.reset({
      sku: '',
      name: '',
      description: '',
      categoryId: firstCategoryId,
      supplierId: '',
      unitPrice: 0,
      costPrice: '',
      quantity: 0,
      reorderLevel: 10,
    });
    setDialogOpen(true);
  };

  const openEdit = (product: ProductResponse) => {
    setEditingProduct(product);
    form.reset({
      sku: product.sku,
      name: product.name,
      description: product.description ?? '',
      categoryId: product.categoryId,
      supplierId: product.supplierId ?? '',
      unitPrice: product.unitPrice,
      costPrice: product.costPrice ?? '',
      quantity: product.quantity,
      reorderLevel: product.reorderLevel,
    });
    setDialogOpen(true);
  };

  const columns: DataTableColumn<ProductResponse>[] = [
    {
      id: 'sku',
      label: 'SKU',
      sortField: 'sku',
      render: (p) => (
        <Typography variant="body2" sx={{ fontFamily: MONO_FONT_FAMILY, fontWeight: 500 }}>
          {p.sku}
        </Typography>
      ),
    },
    { id: 'name', label: 'Name', sortField: 'name', render: (p) => p.name },
    { id: 'categoryName', label: 'Category', render: (p) => p.categoryName },
    { id: 'supplierName', label: 'Supplier', render: (p) => p.supplierName || '—' },
    {
      id: 'unitPrice',
      label: 'Unit Price',
      sortField: 'unitPrice',
      numeric: true,
      render: (p) => formatCurrency(p.unitPrice),
    },
    {
      id: 'quantity',
      label: 'Stock',
      sortField: 'quantity',
      numeric: true,
      render: (p) => (
        <Stack direction="row" spacing={1} justifyContent="flex-end" alignItems="center">
          <span>{p.quantity}</span>
          {p.quantity <= 0 ? (
            <Chip size="small" label="Out" color="error" variant="outlined" />
          ) : p.lowStock ? (
            <Chip size="small" label="Low" color="warning" variant="outlined" />
          ) : null}
        </Stack>
      ),
    },
    {
      id: 'active',
      label: 'Status',
      sortField: 'active',
      render: (p) => (
        <Chip
          size="small"
          label={p.active ? 'Active' : 'Inactive'}
          color={p.active ? 'success' : 'default'}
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
            render: (p: ProductResponse) => (
              <Stack direction="row" spacing={0.5} justifyContent="flex-end">
                <Tooltip title="Edit product">
                  <IconButton size="small" aria-label={`Edit ${p.name}`} onClick={() => openEdit(p)}>
                    <EditOutlinedIcon fontSize="small" />
                  </IconButton>
                </Tooltip>
                <Tooltip title="Delete product">
                  <IconButton
                    size="small"
                    color="error"
                    aria-label={`Delete ${p.name}`}
                    onClick={() => setDeletingProduct(p)}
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
        title="Products"
        subtitle="Search catalog SKUs, filter by category or supplier, and monitor stock thresholds."
        actions={
          isAdmin ? (
            <Button variant="contained" startIcon={<AddIcon />} onClick={openCreate}>
              Create Product
            </Button>
          ) : null
        }
      />

      <Paper sx={{ p: 2, mb: 2 }}>
        <Stack
          direction={{ xs: 'column', md: 'row' }}
          spacing={2}
          useFlexGap
          alignItems={{ md: 'center' }}
          flexWrap="wrap"
        >
          <TextField
            size="small"
            label="Search products"
            placeholder="Search by name or SKU…"
            value={searchInput}
            onChange={(e) => {
              setSearchInput(e.target.value);
              setPage(0);
            }}
            sx={{ minWidth: { xs: '100%', md: 240 } }}
          />
          <TextField
            select
            size="small"
            label="Category"
            value={categoryFilter}
            onChange={(e) => {
              setCategoryFilter(e.target.value);
              setPage(0);
            }}
            sx={{ minWidth: { xs: '100%', md: 180 } }}
          >
            <MenuItem value="">All Categories</MenuItem>
            {(categoriesQuery.data?.content ?? []).map((c) => (
              <MenuItem key={c.id} value={String(c.id)}>
                {c.name}
              </MenuItem>
            ))}
          </TextField>
          <TextField
            select
            size="small"
            label="Supplier"
            value={supplierFilter}
            onChange={(e) => {
              setSupplierFilter(e.target.value);
              setPage(0);
            }}
            sx={{ minWidth: { xs: '100%', md: 180 } }}
          >
            <MenuItem value="">All Suppliers</MenuItem>
            {(suppliersQuery.data?.content ?? []).map((s) => (
              <MenuItem key={s.id} value={String(s.id)}>
                {s.name}
              </MenuItem>
            ))}
          </TextField>
          <TextField
            select
            size="small"
            label="Status"
            value={activeFilter}
            onChange={(e) => {
              setActiveFilter(e.target.value as 'all' | 'true' | 'false');
              setPage(0);
            }}
            sx={{ minWidth: { xs: '100%', md: 130 } }}
          >
            <MenuItem value="all">All</MenuItem>
            <MenuItem value="true">Active</MenuItem>
            <MenuItem value="false">Inactive</MenuItem>
          </TextField>
          <FormControlLabel
            control={
              <Switch
                checked={lowStockOnly}
                onChange={(e) => {
                  setLowStockOnly(e.target.checked);
                  setPage(0);
                }}
              />
            }
            label="Low stock only"
          />
        </Stack>
      </Paper>

      <DataTable
        columns={columns}
        rows={data?.content ?? []}
        rowKey={(p) => p.id}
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
        <DialogTitle>{editingProduct ? 'Edit Product' : 'Create Product'}</DialogTitle>
        <Box component="form" onSubmit={form.handleSubmit((v) => saveMutation.mutate(v))} noValidate>
          <DialogContent>
            <Stack spacing={2} sx={{ mt: 0.5 }}>
              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
                <TextField
                  label="SKU"
                  fullWidth
                  autoComplete="off"
                  spellCheck={false}
                  error={Boolean(form.formState.errors.sku)}
                  helperText={form.formState.errors.sku?.message}
                  {...form.register('sku')}
                />
                <TextField
                  label="Name"
                  fullWidth
                  autoComplete="off"
                  error={Boolean(form.formState.errors.name)}
                  helperText={form.formState.errors.name?.message}
                  {...form.register('name')}
                />
              </Stack>

              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
                <Controller
                  name="categoryId"
                  control={form.control}
                  render={({ field }) => (
                    <TextField
                      select
                      label="Category"
                      fullWidth
                      value={field.value ? String(field.value) : ''}
                      onChange={(e) => field.onChange(Number(e.target.value))}
                      error={Boolean(form.formState.errors.categoryId)}
                      helperText={form.formState.errors.categoryId?.message}
                    >
                      {(categoriesQuery.data?.content ?? []).map((c) => (
                        <MenuItem key={c.id} value={String(c.id)}>
                          {c.name}
                        </MenuItem>
                      ))}
                    </TextField>
                  )}
                />
                <Controller
                  name="supplierId"
                  control={form.control}
                  render={({ field }) => (
                    <TextField
                      select
                      label="Supplier (Optional)"
                      fullWidth
                      value={field.value === undefined || field.value === null ? '' : String(field.value)}
                      onChange={(e) => field.onChange(e.target.value)}
                    >
                      <MenuItem value="">None</MenuItem>
                      {(suppliersQuery.data?.content ?? []).map((s) => (
                        <MenuItem key={s.id} value={String(s.id)}>
                          {s.name}
                        </MenuItem>
                      ))}
                    </TextField>
                  )}
                />
              </Stack>

              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
                <TextField
                  label="Unit Price"
                  type="number"
                  inputProps={{ step: '0.01', min: 0 }}
                  fullWidth
                  error={Boolean(form.formState.errors.unitPrice)}
                  helperText={form.formState.errors.unitPrice?.message}
                  {...form.register('unitPrice')}
                />
                <TextField
                  label="Cost Price"
                  type="number"
                  inputProps={{ step: '0.01', min: 0 }}
                  fullWidth
                  error={Boolean(form.formState.errors.costPrice)}
                  helperText={form.formState.errors.costPrice?.message}
                  {...form.register('costPrice')}
                />
              </Stack>

              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
                {!editingProduct ? (
                  <TextField
                    label="Initial Quantity"
                    type="number"
                    inputProps={{ min: 0 }}
                    fullWidth
                    error={Boolean(form.formState.errors.quantity)}
                    helperText={form.formState.errors.quantity?.message}
                    {...form.register('quantity')}
                  />
                ) : null}
                <TextField
                  label="Reorder Level"
                  type="number"
                  inputProps={{ min: 0 }}
                  fullWidth
                  error={Boolean(form.formState.errors.reorderLevel)}
                  helperText={
                    form.formState.errors.reorderLevel?.message ??
                    (editingProduct ? 'Stock quantity is managed via Inventory adjustments.' : undefined)
                  }
                  {...form.register('reorderLevel')}
                />
              </Stack>

              <TextField
                label="Description"
                fullWidth
                multiline
                rows={2}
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
              {saveMutation.isPending ? 'Saving…' : editingProduct ? 'Save Changes' : 'Create Product'}
            </Button>
          </DialogActions>
        </Box>
      </Dialog>

      <ConfirmDialog
        open={Boolean(deletingProduct)}
        title="Delete product?"
        message={`Deactivate product "${deletingProduct?.name}" (${deletingProduct?.sku})?`}
        confirmLabel="Delete Product"
        loading={deleteMutation.isPending}
        onConfirm={() => deletingProduct && deleteMutation.mutate(deletingProduct.id)}
        onCancel={() => setDeletingProduct(null)}
      />
    </Box>
  );
}
