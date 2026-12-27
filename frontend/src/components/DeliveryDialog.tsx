import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { TableCell, TableRow, TextField, Typography } from '@mui/material';
import { purchaseOrdersApi } from '../api/purchaseOrdersApi';
import type { PurchaseOrderItemResponse, PurchaseOrderResponse } from '../api/types';
import { STOCK_KEYS, useRefresh } from '../hooks/useRefresh';
import { useToast } from '../hooks/useToast';
import { extractErrorMessage } from '../utils/errorUtils';
import { formatInteger } from '../utils/formatters';
import { BookTable } from './BookTable';
import { FormDialog } from './FormDialog';
import { StatusLabel } from './StatusLabel';

interface Line {
  text: string;
  /** Browsers give '' for text they cannot read, such as "2e". It must not be skipped like an empty line. */
  unreadable?: boolean;
}

function errorOf(item: PurchaseOrderItemResponse, line: Line): string | undefined {
  const value = Number(line.text);
  if (line.unreadable || !Number.isInteger(value) || value < 0) return 'Whole number, 0 or more';
  return value > item.remainingQuantity ? `Only ${formatInteger(item.remainingQuantity)} open` : undefined;
}

/** Enters what arrived. Each line starts with everything that is still open. */
export function DeliveryDialog({ order, onClose }: { order: PurchaseOrderResponse; onClose: () => void }) {
  const refresh = useRefresh();
  const { showSuccess } = useToast();
  const [typed, setTyped] = useState<Record<number, Line>>({});
  const [nothing, setNothing] = useState(false);

  const lines = order.items.map((item) => {
    const line = typed[item.productId] ?? { text: String(item.remainingQuantity) };
    const isOpen = item.remainingQuantity > 0;
    return { item, line, isOpen, error: isOpen ? errorOf(item, line) : undefined };
  });

  const save = useMutation({
    mutationFn: () =>
      purchaseOrdersApi.receive(order.id, {
        items: lines
          .filter(({ isOpen, line }) => isOpen && Number(line.text) > 0)
          .map(({ item, line }) => ({ productId: item.productId, quantity: Number(line.text) })),
      }),
    onSuccess: (updated) => {
      showSuccess(updated.status === 'RECEIVED' ? `Delivery received. ${updated.poNumber} is complete.` : `Delivery received. The rest of ${updated.poNumber} stays open.`);
      onClose();
    },
    // Also after an error: somebody else may have entered the same delivery, or the answer was lost on the way.
    onSettled: () => refresh('purchase-order', 'purchase-orders', ...STOCK_KEYS),
  });

  const read = (productId: number, target: EventTarget) => {
    const input = target as HTMLInputElement;
    setNothing(false);
    setTyped((all) => ({ ...all, [productId]: { text: input.value, unreadable: input.validity.badInput } }));
  };

  return (
    <FormDialog
      title="Receive delivery"
      subtitle={`${order.poNumber}, ${order.supplierName}`}
      submitLabel="Receive delivery"
      pending={save.isPending}
      dirty={Object.keys(typed).length > 0}
      error={nothing ? 'Enter at least one product that arrived.' : save.error ? extractErrorMessage(save.error) : null}
      onSubmit={(event) => {
        event.preventDefault();
        if (save.isPending) return;
        const wrong = lines.find(({ error }) => error);
        if (wrong) {
          event.currentTarget.querySelector<HTMLInputElement>('input[aria-invalid="true"]')?.focus();
        } else if (lines.some(({ isOpen, line }) => isOpen && Number(line.text) > 0)) {
          save.mutate();
        } else {
          setNothing(true);
        }
      }}
      onClose={onClose}
    >
      <Typography>Enter what arrived today. A part of the order is fine, the rest stays open.</Typography>
      <BookTable
        label="Quantities that arrived"
        head={
          <TableRow>
            <TableCell>Product</TableCell>
            <TableCell align="right">Still open</TableCell>
            <TableCell sx={{ width: 132 }}>Arrived now</TableCell>
          </TableRow>
        }
      >
        {lines.map(({ item, line, isOpen, error }) => (
          <TableRow key={item.id}>
            <TableCell>
              {item.productName}
              <Typography component="div" sx={{ fontSize: '0.8125rem', lineHeight: 1.35, color: 'text.secondary', fontVariantNumeric: 'tabular-nums' }}>
                {formatInteger(item.quantityReceived)} of {formatInteger(item.quantityOrdered)} arrived before
              </Typography>
            </TableCell>
            <TableCell align="right">{formatInteger(item.remainingQuantity)}</TableCell>
            <TableCell>
              {isOpen ? (
                <TextField
                  size="small"
                  type="number"
                  value={line.text}
                  onChange={(event) => read(item.productId, event.target)}
                  // React reports no change from an empty field to an unreadable one, because both have the value ''.
                  onInput={(event) => read(item.productId, event.target)}
                  error={Boolean(error)}
                  helperText={error}
                  slotProps={{ htmlInput: { min: 0, max: item.remainingQuantity, 'aria-label': `Arrived now, ${item.productName}` }, formHelperText: { sx: { whiteSpace: 'normal', mx: 0 } } }}
                />
              ) : (
                <StatusLabel status="RECEIVED" />
              )}
            </TableCell>
          </TableRow>
        ))}
      </BookTable>
    </FormDialog>
  );
}
