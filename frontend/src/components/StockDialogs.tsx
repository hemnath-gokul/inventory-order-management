import { useState, type ReactNode } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { Alert, Box, Chip, TextField } from '@mui/material';
import { Controller, useForm } from 'react-hook-form';
import { z } from 'zod';
import { inventoryApi } from '../api/inventoryApi';
import { productsApi } from '../api/productsApi';
import { STOCK_KEYS, useRefresh } from '../hooks/useRefresh';
import { useToast } from '../hooks/useToast';
import { extractErrorMessage, isConflict } from '../utils/errorUtils';
import { formatInteger } from '../utils/formatters';
import { emptyAsMissing, MAX_QUANTITY, numberFormResolver, TOO_MANY } from '../utils/numberFields';
import { activeProducts } from '../utils/selectSources';
import { FormDialog } from './FormDialog';
import { Optional } from './Optional';
import { OptionCards } from './OptionCards';
import { SearchSelect } from './SearchSelect';
import { StockLevel } from './StockLevel';

export interface ReceivedProduct {
  id: number;
  name: string;
  quantity: number;
  reorderLevel: number;
}

export interface StockedProduct extends ReceivedProduct {
  /** What the user saw, for the server to compare. */
  version: number;
}

const receiveSchema = z.object({
  quantity: emptyAsMissing(
    z.coerce.number('Enter how many arrived').max(MAX_QUANTITY, TOO_MANY).int('Enter a whole number').min(1, 'Enter 1 or more'),
  ),
  reason: z.string().trim().max(255, 'Max 255 characters').optional().or(z.literal('')),
});

// A number field holds text while it is being edited. The schema turns it into a number.
type ReceiveInput = z.input<typeof receiveSchema>;
type ReceiveValues = z.output<typeof receiveSchema>;

const products = activeProducts();

interface ReceiveDialogProps {
  /** Without a product, it is chosen in the form. */
  product?: ReceivedProduct;
  onClose: () => void;
}

export function ReceiveDialog({ product, onClose }: ReceiveDialogProps) {
  const refresh = useRefresh();
  const { showSuccess } = useToast();
  const [chosen, setChosen] = useState<ReceivedProduct | undefined>(product);
  const [missing, setMissing] = useState(false);
  const form = useForm<ReceiveInput, unknown, ReceiveValues>({
    resolver: numberFormResolver(receiveSchema),
    defaultValues: { quantity: '', reason: '' },
  });
  const { errors, isDirty } = form.formState;
  const arrived = toNumber(form.watch('quantity'));

  const save = useMutation({
    mutationFn: ({ quantity, reason }: ReceiveValues) =>
      inventoryApi.receive({ productId: chosen!.id, quantity, reason: reason || undefined }),
    onSuccess: (movement) => {
      refresh(...STOCK_KEYS);
      showSuccess(`Stock received. ${chosen!.name}: ${formatInteger(movement.quantityAfter)} left now.`);
      onClose();
    },
  });

  return (
    <FormDialog
      title="Receive stock"
      subtitle={chosen?.name}
      submitLabel="Receive stock"
      pending={save.isPending}
      dirty={isDirty}
      error={save.error ? extractErrorMessage(save.error) : null}
      onSubmit={(event) => {
        setMissing(!chosen);
        void form.handleSubmit((values) => chosen && save.mutate(values))(event);
      }}
      onClose={onClose}
    >
      <SearchSelect
        source={products}
        label="Product"
        value={chosen ? String(chosen.id) : ''}
        valueLabel={chosen?.name}
        placeholder="Type a product"
        error={missing && !chosen}
        helperText={missing && !chosen ? 'Choose the product that arrived' : undefined}
        onChange={(_id, item) => item && setChosen(item)}
      />
      <TextField
        label="How many arrived"
        type="number"
        autoFocus={Boolean(product)}
        slotProps={{ htmlInput: { min: 1 } }}
        error={Boolean(errors.quantity)}
        helperText={errors.quantity?.message}
        {...form.register('quantity')}
      />
      {chosen ? <BeforeAfter product={chosen} after={arrived !== null && arrived > 0 ? chosen.quantity + arrived : null} /> : null}
      <TextField
        label={<Optional>Reason</Optional>}
        placeholder="For example: delivery note 118"
        error={Boolean(errors.reason)}
        helperText={errors.reason?.message}
        {...form.register('reason')}
      />
    </FormDialog>
  );
}

const adjustReason = z.string().trim().min(1, 'Enter a reason').max(255, 'Max 255 characters');
const CHANGE_MESSAGE = 'Enter a change that is not 0, for example -2 or 5';

// Only the visible field is checked. The other one is hidden, so nobody could correct it.
const adjustSchema = z.discriminatedUnion('mode', [
  z.object({
    mode: z.literal('target'),
    newQuantity: emptyAsMissing(
      z.coerce.number('Enter the number on the shelf').max(MAX_QUANTITY, TOO_MANY).int('Enter a whole number').min(0, 'Enter 0 or more'),
    ),
    delta: z.unknown(),
    reason: adjustReason,
  }),
  z.object({
    mode: z.literal('delta'),
    newQuantity: z.unknown(),
    delta: emptyAsMissing(
      z.coerce.number(CHANGE_MESSAGE).max(MAX_QUANTITY, TOO_MANY)
        .min(-MAX_QUANTITY, `Must not be less than -${MAX_QUANTITY}`).int('Enter a whole number').refine((delta) => delta !== 0, CHANGE_MESSAGE),
    ),
    reason: adjustReason,
  }),
]);

type AdjustInput = z.input<typeof adjustSchema>;
type AdjustValues = z.output<typeof adjustSchema>;

const REASONS = ['Stock count', 'Damaged', 'Expired', 'Returned by customer'];

/** Corrects the stock. The number that the user saw goes along, so a change made meanwhile is never overwritten. */
export function AdjustDialog({ product, onClose }: { product: StockedProduct; onClose: () => void }) {
  const refresh = useRefresh();
  const { showSuccess } = useToast();
  const [seen, setSeen] = useState(product);
  const [before, setBefore] = useState<number | null>(null);
  const form = useForm<AdjustInput, unknown, AdjustValues>({
    resolver: zodResolver(adjustSchema),
    defaultValues: { mode: 'target', newQuantity: '', delta: '', reason: '' },
  });
  const { errors, isDirty } = form.formState;
  const mode = form.watch('mode');
  const typed = toNumber(form.watch(mode === 'target' ? 'newQuantity' : 'delta'));
  const after = typed === null ? null : mode === 'target' ? typed : seen.quantity + typed;

  const save = useMutation({
    mutationFn: (values: AdjustValues) =>
      inventoryApi.adjust({
        productId: seen.id,
        newQuantity: values.mode === 'target' ? values.newQuantity : undefined,
        delta: values.mode === 'delta' ? values.delta : undefined,
        reason: values.reason,
        expectedVersion: seen.version,
      }),
    onSuccess: (movement) => {
      refresh(...STOCK_KEYS);
      showSuccess(`Stock adjusted. ${seen.name}: ${formatInteger(movement.quantityAfter)} left now.`);
      onClose();
    },
    onError: async (error) => {
      if (!isConflict(error)) return;
      refresh(...STOCK_KEYS);
      const fresh = await productsApi.get(seen.id).catch(() => null);
      if (fresh && fresh.version !== seen.version) {
        setBefore(seen.quantity);
        setSeen(fresh);
        save.reset();
      }
    },
  });

  return (
    <FormDialog
      title="Adjust stock"
      subtitle={seen.name}
      submitLabel="Adjust stock"
      pending={save.isPending}
      dirty={isDirty}
      error={save.error ? extractErrorMessage(save.error) : null}
      onSubmit={form.handleSubmit((values) => save.mutate(values))}
      onClose={onClose}
    >
      {before !== null ? (
        <Alert severity="warning">
          <strong>The product changed while this form was open.</strong> The stock is {formatInteger(seen.quantity)} now
          {seen.quantity === before ? '' : `, not ${formatInteger(before)}`}. Check your number and save again.
        </Alert>
      ) : null}
      <Controller
        name="mode"
        control={form.control}
        render={({ field }) => (
          <OptionCards legend="What happened?" value={field.value} onChange={field.onChange} options={[['target', 'I counted the shelf'], ['delta', 'Some came or went']]} />
        )}
      />
      {mode === 'target' ? (
        <TextField
          key="target"
          label="Number on the shelf"
          type="number"
          autoFocus
          slotProps={{ htmlInput: { min: 0 } }}
          error={Boolean(errors.newQuantity)}
          helperText={errors.newQuantity?.message}
          {...form.register('newQuantity')}
        />
      ) : (
        <TextField
          key="delta"
          label="Change, for example -2 or 5"
          type="number"
          error={Boolean(errors.delta)}
          helperText={errors.delta?.message}
          {...form.register('delta')}
        />
      )}
      <BeforeAfter product={seen} after={after} />
      <Box>
        <TextField
          label="Reason"
          fullWidth
          error={Boolean(errors.reason)}
          helperText={errors.reason?.message}
          {...form.register('reason')}
          // The buttons below fill the field too.
          value={form.watch('reason') ?? ''}
        />
        <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.75, mt: 1 }}>
          {REASONS.map((reason) => (
            <Chip
              key={reason}
              label={reason}
              variant="outlined"
              onClick={() => form.setValue('reason', reason, { shouldDirty: true, shouldValidate: form.formState.isSubmitted })}
            />
          ))}
        </Box>
      </Box>
    </FormDialog>
  );
}

function BeforeAfter({ product, after }: { product: ReceivedProduct; after: number | null }) {
  const possible = after !== null && after >= 0 && Number.isInteger(after) ? after : null;
  const figure = (name: string, value: ReactNode) => (
    <span>
      {name} <Box component="strong" sx={{ color: 'text.primary' }}>{value}</Box>
    </span>
  );
  return (
    <Box aria-live="polite" sx={{ p: 2, borderRadius: 1.5, bgcolor: 'surface.sunk' }}>
      <StockLevel quantity={possible ?? product.quantity} reorderLevel={product.reorderLevel} height={14} />
      <Box sx={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: 1, mt: 1.5, color: 'text.secondary', fontVariantNumeric: 'tabular-nums' }}>
        {figure('Now', formatInteger(product.quantity))}
        {figure('After', possible === null ? '?' : formatInteger(possible))}
        {figure('Reorder level', formatInteger(product.reorderLevel))}
      </Box>
    </Box>
  );
}

function toNumber(value: unknown): number | null {
  if (value === '' || value === undefined || value === null) return null;
  const number = Number(value);
  return Number.isNaN(number) ? null : number;
}
