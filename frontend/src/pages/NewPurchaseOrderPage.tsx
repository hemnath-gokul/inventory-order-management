import { useMemo, useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Alert,
  Autocomplete,
  Box,
  Button,
  FormControlLabel,
  Grid2,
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
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import { Controller, useFieldArray, useForm, useWatch } from 'react-hook-form';
import { Link as RouterLink, useLocation, useNavigate } from 'react-router-dom';
import { z } from 'zod';
import { productsApi } from '../api/productsApi';
import { purchaseOrdersApi } from '../api/purchaseOrdersApi';
import { suppliersApi } from '../api/suppliersApi';
import type { CreatePurchaseOrderRequest } from '../api/types';
import { PageHeader } from '../components/PageHeader';
import { useToast } from '../hooks/useToast';
import { extractErrorMessage } from '../utils/errorUtils';
import { formatCurrency } from '../utils/formatters';
import { MAX_AMOUNT, MAX_QUANTITY, TOO_EXPENSIVE, TOO_MANY } from '../utils/numberFields';

/** Optional prefill passed via router state, e.g. from the reorder suggestions page. */
export interface NewPurchaseOrderPrefill {
  supplierId: number;
  items: Array<{ productId: number; sku: string; name: string; quantityOrdered: number; unitCost: number | null }>;
}

interface ProductOption {
  id: number;
  sku: string;
  name: string;
  costPrice: number | null;
}

const lineSchema = z.object({
  productId: z.string().min(1, 'Select a product'),
  quantityOrdered: z
    .string()
    .trim()
    .min(1, 'Required')
    .refine((v) => Number.isInteger(Number(v)) && Number(v) >= 1, 'Whole number ≥ 1')
    .refine((v) => Number(v) <= MAX_QUANTITY, TOO_MANY),
  unitCost: z
    .string()
    .trim()
    .min(1, 'Required')
    .refine((v) => /^\d+(\.\d{1,2})?$/.test(v), 'Amount ≥ 0, max 2 decimals')
    .refine((v) => Number(v) <= MAX_AMOUNT, TOO_EXPENSIVE),
});

const purchaseOrderSchema = z
  .object({
    supplierId: z.string().min(1, 'Select a supplier'),
    expectedDate: z.string().optional(),
    notes: z.string().trim().max(500, 'Max 500 characters').optional(),
    items: z.array(lineSchema).min(1, 'Add at least one line item'),
  })
  .superRefine((values, ctx) => {
    const seen = new Set<string>();
    values.items.forEach((item, index) => {
      if (!item.productId) {
        return;
      }
      if (seen.has(item.productId)) {
        ctx.addIssue({
          code: 'custom',
          path: ['items', index, 'productId'],
          message: 'Product already added on another line',
        });
      }
      seen.add(item.productId);
    });
  });

type PurchaseOrderFormValues = z.infer<typeof purchaseOrderSchema>;

const EMPTY_LINE = { productId: '', quantityOrdered: '1', unitCost: '' };

export function NewPurchaseOrderPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const queryClient = useQueryClient();
  const { showSuccess, showError } = useToast();
  const prefill = (location.state as { prefill?: NewPurchaseOrderPrefill } | null)?.prefill;

  const [supplierProductsOnly, setSupplierProductsOnly] = useState(true);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const form = useForm<PurchaseOrderFormValues>({
    resolver: zodResolver(purchaseOrderSchema),
    defaultValues: {
      supplierId: prefill ? String(prefill.supplierId) : '',
      expectedDate: '',
      notes: '',
      items:
        prefill && prefill.items.length > 0
          ? prefill.items.map((i) => ({
              productId: String(i.productId),
              quantityOrdered: String(i.quantityOrdered),
              unitCost: i.unitCost !== null ? i.unitCost.toFixed(2) : '',
            }))
          : [EMPTY_LINE],
    },
  });
  const { fields, append, remove } = useFieldArray({ control: form.control, name: 'items' });
  const supplierId = useWatch({ control: form.control, name: 'supplierId' });
  const watchedItems = useWatch({ control: form.control, name: 'items' });

  const suppliersQuery = useQuery({
    queryKey: ['suppliers', 'lookup', 'active'],
    queryFn: () => suppliersApi.list({ page: 0, size: 100, sort: 'name,asc', active: true }),
  });

  const filterBySupplier = supplierProductsOnly && Boolean(supplierId);
  const productsQuery = useQuery({
    queryKey: ['products', 'po-lookup', filterBySupplier ? supplierId : 'all'],
    queryFn: () =>
      productsApi.list({
        page: 0,
        size: 100,
        sort: 'name,asc',
        active: true,
        supplierId: filterBySupplier ? Number(supplierId) : undefined,
      }),
  });

  const productOptions = useMemo(() => {
    const byId = new Map<number, ProductOption>();
    for (const item of prefill?.items ?? []) {
      byId.set(item.productId, { id: item.productId, sku: item.sku, name: item.name, costPrice: item.unitCost });
    }
    for (const p of productsQuery.data?.content ?? []) {
      byId.set(p.id, { id: p.id, sku: p.sku, name: p.name, costPrice: p.costPrice });
    }
    return Array.from(byId.values());
  }, [prefill, productsQuery.data]);

  const optionById = useMemo(() => new Map(productOptions.map((o) => [String(o.id), o])), [productOptions]);

  const estimatedTotal = (watchedItems ?? []).reduce((sum, line) => {
    const qty = Number(line?.quantityOrdered);
    const cost = Number(line?.unitCost);
    return Number.isFinite(qty) && Number.isFinite(cost) ? sum + qty * cost : sum;
  }, 0);

  const createMutation = useMutation({
    mutationFn: (payload: CreatePurchaseOrderRequest) => purchaseOrdersApi.create(payload),
    onSuccess: (created) => {
      queryClient.invalidateQueries({ queryKey: ['purchase-orders'] });
      showSuccess(`Draft purchase order ${created.poNumber} created`);
      navigate(`/purchase-orders/${created.id}`);
    },
    onError: (err) => {
      const message = extractErrorMessage(err);
      setSubmitError(message);
      showError(message);
    },
  });

  const handleValidSubmit = (values: PurchaseOrderFormValues) => {
    setSubmitError(null);
    createMutation.mutate({
      supplierId: Number(values.supplierId),
      expectedDate: values.expectedDate || null,
      notes: values.notes?.trim() || undefined,
      items: values.items.map((item) => ({
        productId: Number(item.productId),
        quantityOrdered: Number(item.quantityOrdered),
        unitCost: Number(item.unitCost),
      })),
    });
  };

  const itemsRootError = form.formState.errors.items?.root?.message ?? form.formState.errors.items?.message;

  return (
    <Box>
      <PageHeader
        title="New Purchase Order"
        subtitle="Create a draft order for a supplier. You can mark it as ordered once it has been placed."
        actions={
          <Button component={RouterLink} to="/purchase-orders" variant="outlined" startIcon={<ArrowBackIcon />}>
            Back
          </Button>
        }
      />

      <Box component="form" noValidate onSubmit={form.handleSubmit(handleValidSubmit)}>
        {submitError ? (
          <Alert severity="error" sx={{ mb: 2 }}>
            {submitError}
          </Alert>
        ) : null}

        <Paper sx={{ p: { xs: 2, sm: 3 }, mb: 2 }}>
          <Grid2 container spacing={2}>
            <Grid2 size={{ xs: 12, md: 5 }}>
              <Controller
                control={form.control}
                name="supplierId"
                render={({ field, fieldState }) => (
                  <TextField
                    {...field}
                    // Avoid MUI out-of-range warnings while a prefilled supplier's option is still loading.
                    value={suppliersQuery.data ? field.value : ''}
                    select
                    fullWidth
                    label="Supplier"
                    required
                    error={Boolean(fieldState.error)}
                    helperText={fieldState.error?.message}
                    disabled={suppliersQuery.isLoading}
                  >
                    {(suppliersQuery.data?.content ?? []).map((s) => (
                      <MenuItem key={s.id} value={String(s.id)}>
                        {s.name}
                      </MenuItem>
                    ))}
                  </TextField>
                )}
              />
            </Grid2>
            <Grid2 size={{ xs: 12, md: 3 }}>
              <TextField
                fullWidth
                type="date"
                label="Expected delivery"
                InputLabelProps={{ shrink: true }}
                {...form.register('expectedDate')}
              />
            </Grid2>
            <Grid2 size={{ xs: 12, md: 4 }}>
              <TextField
                fullWidth
                label="Notes"
                {...form.register('notes')}
                error={Boolean(form.formState.errors.notes)}
                helperText={form.formState.errors.notes?.message}
              />
            </Grid2>
          </Grid2>
        </Paper>

        <Paper sx={{ p: { xs: 2, sm: 3 }, mb: 2 }}>
          <Stack
            direction={{ xs: 'column', sm: 'row' }}
            justifyContent="space-between"
            alignItems={{ sm: 'center' }}
            spacing={1}
            sx={{ mb: 2 }}
          >
            <Typography variant="subtitle1" fontWeight={600}>
              Line items
            </Typography>
            <FormControlLabel
              control={
                <Switch
                  checked={supplierProductsOnly}
                  onChange={(e) => setSupplierProductsOnly(e.target.checked)}
                  disabled={!supplierId}
                />
              }
              label="Only this supplier's products"
            />
          </Stack>

          {itemsRootError ? (
            <Alert severity="error" sx={{ mb: 2 }}>
              {itemsRootError}
            </Alert>
          ) : null}

          <Stack spacing={2}>
            {fields.map((field, index) => {
              const lineErrors = form.formState.errors.items?.[index];
              const line = watchedItems?.[index];
              const lineTotal = Number(line?.quantityOrdered) * Number(line?.unitCost);
              return (
                <Grid2 container spacing={1.5} key={field.id} alignItems="flex-start">
                  <Grid2 size={{ xs: 12, md: 5 }}>
                    <Controller
                      control={form.control}
                      name={`items.${index}.productId`}
                      render={({ field: productField }) => (
                        <Autocomplete
                          options={productOptions}
                          loading={productsQuery.isLoading}
                          value={optionById.get(productField.value) ?? null}
                          isOptionEqualToValue={(option, value) => option.id === value.id}
                          getOptionLabel={(option) => `${option.sku} · ${option.name}`}
                          onChange={(_event, option) => {
                            productField.onChange(option ? String(option.id) : '');
                            const currentCost = form.getValues(`items.${index}.unitCost`);
                            if (option && option.costPrice !== null && !currentCost) {
                              form.setValue(`items.${index}.unitCost`, option.costPrice.toFixed(2));
                            }
                          }}
                          renderInput={(params) => (
                            <TextField
                              {...params}
                              label={`Product ${index + 1}`}
                              error={Boolean(lineErrors?.productId)}
                              helperText={lineErrors?.productId?.message}
                            />
                          )}
                        />
                      )}
                    />
                  </Grid2>
                  <Grid2 size={{ xs: 6, md: 2 }}>
                    <TextField
                      fullWidth
                      type="number"
                      label="Quantity"
                      inputProps={{ min: 1, step: 1, 'aria-label': `Quantity for line ${index + 1}` }}
                      {...form.register(`items.${index}.quantityOrdered`)}
                      error={Boolean(lineErrors?.quantityOrdered)}
                      helperText={lineErrors?.quantityOrdered?.message}
                    />
                  </Grid2>
                  <Grid2 size={{ xs: 6, md: 2 }}>
                    <TextField
                      fullWidth
                      type="number"
                      label="Unit cost"
                      inputProps={{ min: 0, step: '0.01', 'aria-label': `Unit cost for line ${index + 1}` }}
                      {...form.register(`items.${index}.unitCost`)}
                      error={Boolean(lineErrors?.unitCost)}
                      helperText={lineErrors?.unitCost?.message}
                    />
                  </Grid2>
                  <Grid2 size={{ xs: 10, md: 2 }} sx={{ display: 'flex', alignItems: 'center', minHeight: 56 }}>
                    <Typography variant="body2" fontWeight={600} sx={{ fontVariantNumeric: 'tabular-nums' }}>
                      {Number.isFinite(lineTotal) ? formatCurrency(lineTotal) : '—'}
                    </Typography>
                  </Grid2>
                  <Grid2 size={{ xs: 2, md: 1 }} sx={{ display: 'flex', alignItems: 'center', minHeight: 56 }}>
                    <Tooltip title="Remove line">
                      <span>
                        <IconButton
                          aria-label={`Remove line ${index + 1}`}
                          onClick={() => remove(index)}
                          disabled={fields.length === 1}
                        >
                          <DeleteOutlineIcon fontSize="small" />
                        </IconButton>
                      </span>
                    </Tooltip>
                  </Grid2>
                </Grid2>
              );
            })}
          </Stack>

          <Stack
            direction={{ xs: 'column', sm: 'row' }}
            justifyContent="space-between"
            alignItems={{ sm: 'center' }}
            spacing={2}
            sx={{ mt: 2 }}
          >
            <Button startIcon={<AddIcon />} onClick={() => append({ ...EMPTY_LINE })}>
              Add line
            </Button>
            <Typography variant="subtitle1" fontWeight={700} sx={{ fontVariantNumeric: 'tabular-nums' }}>
              Estimated total: {formatCurrency(estimatedTotal)}
            </Typography>
          </Stack>
        </Paper>

        <Stack direction="row" justifyContent="flex-end" spacing={1}>
          <Button component={RouterLink} to="/purchase-orders" color="inherit">
            Cancel
          </Button>
          <Button type="submit" variant="contained" disabled={createMutation.isPending}>
            {createMutation.isPending ? 'Creating…' : 'Create Draft'}
          </Button>
        </Stack>
      </Box>
    </Box>
  );
}
