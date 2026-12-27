import { useMemo, useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { Alert, Box, Button, Checkbox, FormControlLabel, IconButton, Paper, TextField, Tooltip, Typography } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import { Controller, useFieldArray, useForm, useWatch } from 'react-hook-form';
import { Link as RouterLink, useLocation, useNavigate } from 'react-router-dom';
import { z } from 'zod';
import { purchaseOrdersApi } from '../api/purchaseOrdersApi';
import type { CreatePurchaseOrderRequest } from '../api/types';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { FieldRow } from '../components/FormDialog';
import { Optional } from '../components/Optional';
import { PageHeader } from '../components/PageHeader';
import { SearchSelect } from '../components/SearchSelect';
import { useLeaveQuestion } from '../hooks/useLeaveQuestion';
import { useRefresh } from '../hooks/useRefresh';
import { useToast } from '../hooks/useToast';
import { useWindowSize } from '../hooks/useWindowSize';
import { extractErrorMessage } from '../utils/errorUtils';
import { formatCurrency } from '../utils/formatters';
import { MAX_AMOUNT, MAX_QUANTITY, TOO_EXPENSIVE, TOO_MANY } from '../utils/numberFields';
import { activeProducts, activeSuppliers, productLabel } from '../utils/selectSources';

/** Optional prefill passed via router state, e.g. from the reorder suggestions page. */
export interface NewPurchaseOrderPrefill {
  supplierId: number;
  items: Array<{ productId: number; sku: string; name: string; quantityOrdered: number; unitCost: number | null }>;
}

const lineSchema = z.object({
  productId: z.string().min(1, 'Choose a product'),
  quantityOrdered: z
    .string()
    .trim()
    .min(1, 'Enter a quantity')
    .refine((v) => Number(v) >= 1, 'Enter 1 or more')
    .refine((v) => Number.isInteger(Number(v)), 'Enter a whole number')
    .refine((v) => Number(v) <= MAX_QUANTITY, TOO_MANY),
  unitCost: z
    .string()
    .trim()
    .min(1, 'Enter a cost')
    .refine((v) => /^\d+(\.\d+)?$/.test(v), 'Enter 0 or more')
    .refine((v) => !/\.\d{3,}$/.test(v), 'Max 2 decimals')
    .refine((v) => Number(v) <= MAX_AMOUNT, TOO_EXPENSIVE),
});

const purchaseOrderSchema = z
  .object({
    supplierId: z.string().min(1, 'Choose a supplier'),
    expectedDate: z.string().optional(),
    notes: z.string().trim().max(500, 'Max 500 characters').optional(),
    items: z.array(lineSchema).min(1, 'Add at least one product'),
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
          message: 'This product is already in the list',
        });
      }
      seen.add(item.productId);
    });
  });

type PurchaseOrderFormValues = z.infer<typeof purchaseOrderSchema>;

const EMPTY_LINE = { productId: '', quantityOrdered: '', unitCost: '' };

/** Product, quantity, unit cost, amount and the button to remove the line. */
const COLUMNS = 'minmax(0, 1fr) 110px 130px 110px 40px';

export function NewPurchaseOrderPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const refresh = useRefresh();
  const { showSuccess } = useToast();
  const prefill = (location.state as { prefill?: NewPurchaseOrderPrefill } | null)?.prefill;
  const [supplierProductsOnly, setSupplierProductsOnly] = useState(true);

  const form = useForm<PurchaseOrderFormValues>({
    resolver: zodResolver(purchaseOrderSchema),
    defaultValues: {
      supplierId: prefill ? String(prefill.supplierId) : '',
      expectedDate: '',
      notes: '',
      items: prefill?.items.length
        ? prefill.items.map((item) => ({
            productId: String(item.productId),
            quantityOrdered: String(item.quantityOrdered),
            unitCost: item.unitCost === null ? '' : item.unitCost.toFixed(2),
          }))
        : [EMPTY_LINE],
    },
  });
  const { errors, isDirty } = form.formState;
  const { fields, append, remove } = useFieldArray({ control: form.control, name: 'items' });
  const supplierId = useWatch({ control: form.control, name: 'supplierId' });
  const lines = useWatch({ control: form.control, name: 'items' });
  const leaving = useLeaveQuestion(isDirty);
  // Only there: on a wide window the names stand above the columns.
  const { isPhone } = useWindowSize();

  const filterBySupplier = supplierProductsOnly && Boolean(supplierId);
  const productSource = useMemo(() => activeProducts(filterBySupplier ? Number(supplierId) : undefined), [filterBySupplier, supplierId]);
  const prefillLabels = new Map((prefill?.items ?? []).map((item) => [String(item.productId), productLabel(item)]));

  // Nothing or something wrong counts as 0 here. The messages say what is missing.
  const amountOf = (line?: { quantityOrdered?: string; unitCost?: string }) => Number(line?.quantityOrdered) * Number(line?.unitCost) || 0;
  const total = lines.reduce((sum, line) => sum + amountOf(line), 0);

  const save = useMutation({
    mutationFn: (payload: CreatePurchaseOrderRequest) => purchaseOrdersApi.create(payload),
    onSuccess: (created) => {
      refresh('purchase-orders');
      showSuccess(`Draft saved as ${created.poNumber}.`);
      leaving.allow();
      navigate(`/purchase-orders/${created.id}`);
    },
  });

  const submit = (values: PurchaseOrderFormValues) =>
    save.mutate({
      supplierId: Number(values.supplierId),
      expectedDate: values.expectedDate || null,
      notes: values.notes || undefined,
      items: values.items.map((item) => ({
        productId: Number(item.productId),
        quantityOrdered: Number(item.quantityOrdered),
        unitCost: Number(item.unitCost),
      })),
    });

  return (
    <>
      <PageHeader title="New purchase order" subtitle="It starts as a draft. Mark it as ordered when the supplier has it." />
      <Paper component="form" noValidate onSubmit={form.handleSubmit(submit)} sx={{ maxWidth: 940 }}>
        <Box sx={{ display: 'grid', gap: 2.5, p: { xs: 2, md: 3 }, '& > *': { minWidth: 0 } }}>
          {save.error ? <Alert severity="error">{extractErrorMessage(save.error)}</Alert> : null}
          <FieldRow>
            <Controller
              control={form.control}
              name="supplierId"
              render={({ field, fieldState }) => (
                <SearchSelect
                  source={activeSuppliers}
                  size="small"
                  label="Supplier"
                  placeholder="Type a supplier"
                  value={field.value}
                  onChange={(id) => field.onChange(id)}
                  error={Boolean(fieldState.error)}
                  helperText={fieldState.error?.message}
                />
              )}
            />
            <TextField size="small" type="date" label={<Optional>Expected delivery</Optional>} {...form.register('expectedDate')} />
          </FieldRow>

          <section aria-labelledby="purchase-products">
            <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 1, mb: 1 }}>
              <Typography id="purchase-products" variant="subtitle1" component="h2">Products</Typography>
              <FormControlLabel
                control={<Checkbox size="small" checked={supplierProductsOnly} onChange={(event) => setSupplierProductsOnly(event.target.checked)} />}
                label="Only products of this supplier"
                disabled={!supplierId}
                sx={{ mr: 0 }}
              />
            </Box>
            <Box
              aria-hidden="true"
              sx={{ display: { xs: 'none', md: 'grid' }, gridTemplateColumns: COLUMNS, gap: 1.25, mb: 0.75, fontSize: '0.8125rem', color: 'text.secondary' }}
            >
              <span>Product</span>
              <span>Quantity</span>
              <span>Unit cost, ₹</span>
              <Box component="span" sx={{ textAlign: 'right' }}>Cost</Box>
            </Box>
            <Box sx={{ display: 'grid', gap: { xs: 2, md: 1.25 } }}>
              {fields.map((field, index) => {
                const wrong = errors.items?.[index];
                const number = index + 1;
                return (
                  <Box
                    key={field.id}
                    role="group"
                    aria-label={`Product ${number}`}
                    sx={{
                      display: 'grid',
                      gridTemplateColumns: { xs: '1fr 1fr 40px', md: COLUMNS },
                      gap: 1.25,
                      alignItems: { xs: 'end', md: 'start' },
                      '& > *': { minWidth: 0 },
                      '& > .MuiAutocomplete-root': { gridColumn: { xs: '1 / -1', md: 'auto' } },
                      pb: { xs: 2, md: 0 },
                      borderBottom: { xs: '1px solid', md: 0 },
                      borderColor: { xs: 'divider', md: 'transparent' },
                    }}
                  >
                    <Controller
                      control={form.control}
                      name={`items.${index}.productId`}
                      render={({ field: product }) => (
                        <SearchSelect
                          source={productSource}
                          size="small"
                          label=""
                          ariaLabel={`Product ${number}`}
                          placeholder="Type a product"
                          value={product.value}
                          valueLabel={prefillLabels.get(product.value)}
                          onChange={(id, item) => {
                            product.onChange(id);
                            // The known cost is a start. What was typed already stays.
                            if (item && item.costPrice !== null && !form.getValues(`items.${index}.unitCost`)) {
                              form.setValue(`items.${index}.unitCost`, item.costPrice.toFixed(2));
                            }
                          }}
                          error={Boolean(wrong?.productId)}
                          helperText={wrong?.productId?.message}
                        />
                      )}
                    />
                    <TextField
                      size="small"
                      type="number"
                      label={isPhone ? 'Quantity' : undefined}
                      slotProps={{ htmlInput: { min: 1, 'aria-label': `Quantity, product ${number}` } }}
                      error={Boolean(wrong?.quantityOrdered)}
                      helperText={wrong?.quantityOrdered?.message}
                      {...form.register(`items.${index}.quantityOrdered`)}
                    />
                    <TextField
                      size="small"
                      type="number"
                      label={isPhone ? 'Unit cost, ₹' : undefined}
                      slotProps={{ htmlInput: { min: 0, step: '0.01', 'aria-label': `Unit cost, product ${number}` } }}
                      error={Boolean(wrong?.unitCost)}
                      helperText={wrong?.unitCost?.message}
                      {...form.register(`items.${index}.unitCost`)}
                    />
                    <Box sx={{ display: { xs: 'none', md: 'block' }, textAlign: 'right', lineHeight: '40px', fontVariantNumeric: 'tabular-nums' }}>
                      {formatCurrency(amountOf(lines[index]))}
                    </Box>
                    <Tooltip title={fields.length === 1 ? '' : 'Remove'}>
                      <span>
                        <IconButton aria-label={`Remove product ${number}`} onClick={() => remove(index)} disabled={fields.length === 1}>
                          <DeleteOutlineIcon fontSize="small" />
                        </IconButton>
                      </span>
                    </Tooltip>
                  </Box>
                );
              })}
            </Box>
            <Button variant="outlined" startIcon={<AddIcon />} onClick={() => append({ ...EMPTY_LINE }, { shouldFocus: false })} sx={{ mt: 1.5 }}>
              Add a product
            </Button>
          </section>

          <TextField
            label={<Optional>Note</Optional>}
            multiline
            minRows={2}
            error={Boolean(errors.notes)}
            helperText={errors.notes?.message}
            {...form.register('notes')}
          />
        </Box>
        <Box
          sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'flex-end', gap: 1.25, px: { xs: 2, md: 3 }, py: 1.75, borderTop: '1px solid', borderColor: 'divider' }}
        >
          <Box aria-live="polite" sx={{ mr: 'auto', fontSize: '1.125rem', fontVariantNumeric: 'tabular-nums' }}>
            Total <strong>{formatCurrency(total)}</strong>
          </Box>
          <Button component={RouterLink} to="/purchase-orders" variant="outlined">Cancel</Button>
          <Button type="submit" variant="contained" disabled={save.isPending}>{save.isPending ? 'Saving…' : 'Save as draft'}</Button>
        </Box>
      </Paper>
      <ConfirmDialog
        open={leaving.isAsking}
        title="Leave without saving?"
        message="This purchase order is not saved yet. What you entered is lost."
        confirmLabel="Leave"
        cancelLabel="Stay here"
        onConfirm={leaving.leave}
        onCancel={leaving.stay}
      />
    </>
  );
}
