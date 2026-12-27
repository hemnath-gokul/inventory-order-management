import { useMutation } from '@tanstack/react-query';
import { TextField } from '@mui/material';
import { Controller, useForm } from 'react-hook-form';
import { z } from 'zod';
import { productsApi } from '../api/productsApi';
import type { ProductResponse } from '../api/types';
import { STOCK_KEYS, useRefresh } from '../hooks/useRefresh';
import { useToast } from '../hooks/useToast';
import { extractErrorMessage } from '../utils/errorUtils';
import { emptyAsMissing, MAX_AMOUNT, MAX_QUANTITY, numberFormResolver, TOO_EXPENSIVE, TOO_MANY } from '../utils/numberFields';
import { activeCategories, activeSuppliers } from '../utils/selectSources';
import { FieldRow, FormDialog } from './FormDialog';
import { Optional } from './Optional';
import { SearchSelect } from './SearchSelect';

const SKU_REGEX = /^[A-Za-z0-9][A-Za-z0-9_-]{1,63}$/;
const OPTIONAL_NUMBER = 'Enter a number, or leave this empty';

const productSchema = z.object({
  sku: z.string().trim().regex(SKU_REGEX, 'Use 2 to 64 letters, numbers, - or _'),
  name: z.string().trim().min(1, 'Enter a name').max(150, 'Max 150 characters'),
  description: z.string().trim().max(1000, 'Max 1000 characters').optional().or(z.literal('')),
  categoryId: z.coerce.number().int().positive('Choose a category'),
  supplierId: z.union([z.coerce.number().int().positive(), z.literal('')]).optional(),
  unitPrice: emptyAsMissing(
    z.coerce.number('Enter a price').min(0, 'Enter 0 or more').max(MAX_AMOUNT, TOO_EXPENSIVE).multipleOf(0.01, 'Max 2 decimals'),
  ),
  // Empty means that the cost is not known. That is not the same as a cost of 0.
  costPrice: emptyAsMissing(
    z.coerce.number(OPTIONAL_NUMBER).min(0, 'Enter 0 or more').max(MAX_AMOUNT, TOO_EXPENSIVE).multipleOf(0.01, 'Max 2 decimals').optional(),
  ),
  quantity: emptyAsMissing(
    z.coerce.number(OPTIONAL_NUMBER).max(MAX_QUANTITY, TOO_MANY).int('Enter a whole number').min(0, 'Enter 0 or more').optional(),
  ),
  reorderLevel: emptyAsMissing(
    z.coerce.number('Enter a reorder level').max(MAX_QUANTITY, TOO_MANY).int('Enter a whole number').min(0, 'Enter 0 or more'),
  ),
});

// A number field holds text while it is being edited. The schema turns it into a number.
type ProductInput = z.input<typeof productSchema>;
type ProductValues = z.output<typeof productSchema>;

interface ProductFormDialogProps {
  /** Without a product, a new one is added. */
  product?: ProductResponse;
  onClose: () => void;
}

export function ProductFormDialog({ product, onClose }: ProductFormDialogProps) {
  const refresh = useRefresh();
  const { showSuccess } = useToast();
  const form = useForm<ProductInput, unknown, ProductValues>({
    resolver: numberFormResolver(productSchema),
    defaultValues: {
      sku: product?.sku ?? '',
      name: product?.name ?? '',
      description: product?.description ?? '',
      categoryId: product?.categoryId ?? 0,
      supplierId: product?.supplierId ?? '',
      unitPrice: product?.unitPrice ?? '',
      costPrice: product?.costPrice ?? '',
      quantity: product?.quantity ?? 0,
      reorderLevel: product?.reorderLevel ?? 10,
    },
  });
  const { errors, isDirty } = form.formState;

  const save = useMutation({
    mutationFn: (values: ProductValues) => {
      const shared = {
        sku: values.sku,
        name: values.name,
        description: values.description || undefined,
        categoryId: values.categoryId,
        supplierId: values.supplierId ? Number(values.supplierId) : null,
        unitPrice: values.unitPrice,
        costPrice: values.costPrice ?? null,
        reorderLevel: values.reorderLevel,
      };
      return product
        ? productsApi.update(product.id, { ...shared, expectedVersion: product.version })
        : productsApi.create({ ...shared, quantity: values.quantity });
    },
    onSuccess: () => {
      refresh(...STOCK_KEYS);
      showSuccess(product ? 'Product saved' : 'Product added');
      onClose();
    },
  });

  const number = (name: 'unitPrice' | 'costPrice' | 'quantity' | 'reorderLevel', isMoney = false) => ({
    type: 'number',
    slotProps: { htmlInput: { min: 0, ...(isMoney ? { step: '0.01' } : {}) } },
    error: Boolean(errors[name]),
    ...form.register(name),
  });

  return (
    <FormDialog
      title={product ? 'Edit product' : 'Add product'}
      submitLabel={product ? 'Save product' : 'Add product'}
      pending={save.isPending}
      dirty={isDirty}
      error={save.error ? extractErrorMessage(save.error) : null}
      onSubmit={form.handleSubmit((values) => save.mutate(values))}
      onClose={onClose}
    >
      <TextField label="Name" autoFocus autoComplete="off" error={Boolean(errors.name)} helperText={errors.name?.message} {...form.register('name')} />
      <FieldRow>
        <TextField
          label="Product code (SKU)"
          autoComplete="off"
          spellCheck={false}
          error={Boolean(errors.sku)}
          helperText={errors.sku?.message ?? 'Letters, numbers, - and _'}
          {...form.register('sku')}
        />
        <Controller
          name="categoryId"
          control={form.control}
          render={({ field }) => (
            <SearchSelect
              source={activeCategories}
              label="Category"
              placeholder="Choose a category"
              value={field.value ? String(field.value) : ''}
              valueLabel={product?.categoryId === field.value ? product?.categoryName : undefined}
              onChange={(id) => field.onChange(Number(id))}
              error={Boolean(errors.categoryId)}
              helperText={errors.categoryId?.message}
            />
          )}
        />
        <TextField label="Selling price, ₹" helperText={errors.unitPrice?.message} {...number('unitPrice', true)} />
        <TextField
          label={<Optional>Cost price, ₹</Optional>}
          helperText={errors.costPrice?.message ?? 'Needed for profit and stock value'}
          {...number('costPrice', true)}
        />
        {product ? null : <TextField label={<Optional>First stock</Optional>} helperText={errors.quantity?.message} {...number('quantity')} />}
        <TextField
          label="Reorder level"
          helperText={errors.reorderLevel?.message ?? 'You get a message at this number'}
          {...number('reorderLevel')}
        />
        <Controller
          name="supplierId"
          control={form.control}
          render={({ field }) => (
            <SearchSelect
              source={activeSuppliers}
              label={<Optional>Supplier</Optional>}
              emptyLabel="No supplier"
              value={field.value ? String(field.value) : ''}
              valueLabel={product?.supplierId === field.value ? (product?.supplierName ?? undefined) : undefined}
              onChange={(id) => field.onChange(id === '' ? '' : Number(id))}
            />
          )}
        />
      </FieldRow>
      <TextField
        label={<Optional>Description</Optional>}
        multiline
        minRows={2}
        autoComplete="off"
        error={Boolean(errors.description)}
        helperText={errors.description?.message}
        {...form.register('description')}
      />
    </FormDialog>
  );
}
