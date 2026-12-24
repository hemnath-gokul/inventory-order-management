import { useEffect, useState } from 'react';
import {
  Alert,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from '@mui/material';
import type { PurchaseOrderItemResponse, ReceivePurchaseOrderItemRequest } from '../api/types';
import { MONO_FONT_FAMILY } from '../utils/theme';

interface ReceiveStockDialogProps {
  open: boolean;
  poNumber: string;
  items: PurchaseOrderItemResponse[];
  loading?: boolean;
  errorMessage?: string | null;
  onCancel: () => void;
  onSubmit: (items: ReceivePurchaseOrderItemRequest[]) => void;
}

type QuantityMap = Record<number, string>;

function buildDefaults(items: PurchaseOrderItemResponse[]): QuantityMap {
  return Object.fromEntries(
    items.filter((i) => i.remainingQuantity > 0).map((i) => [i.productId, String(i.remainingQuantity)]),
  );
}

export function ReceiveStockDialog({
  open,
  poNumber,
  items,
  loading = false,
  errorMessage = null,
  onCancel,
  onSubmit,
}: ReceiveStockDialogProps) {
  const openItems = items.filter((i) => i.remainingQuantity > 0);
  const [quantities, setQuantities] = useState<QuantityMap>(() => buildDefaults(items));
  // Browsers give '' for text they cannot read, such as "2e". It must not be skipped like an empty line.
  const [unreadable, setUnreadable] = useState<Record<number, boolean>>({});

  useEffect(() => {
    if (open) {
      setQuantities(buildDefaults(items));
      setUnreadable({});
    }
    // Reset only when the dialog opens, not on every refetch of items.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const lineErrors: Record<number, string | undefined> = {};
  for (const item of openItems) {
    if (unreadable[item.productId]) {
      lineErrors[item.productId] = 'Whole number, 0 or more';
      continue;
    }
    const raw = quantities[item.productId] ?? '';
    if (raw.trim() === '') {
      continue;
    }
    const value = Number(raw);
    if (!Number.isInteger(value) || value < 0) {
      lineErrors[item.productId] = 'Whole number, 0 or more';
    } else if (value > item.remainingQuantity) {
      lineErrors[item.productId] = `Max ${item.remainingQuantity}`;
    }
  }

  const payload: ReceivePurchaseOrderItemRequest[] = openItems
    .map((item) => ({ productId: item.productId, quantity: Number(quantities[item.productId] || 0) }))
    .filter((line) => Number.isInteger(line.quantity) && line.quantity > 0);

  const hasErrors = Object.values(lineErrors).some(Boolean);
  const canSubmit = !hasErrors && payload.length > 0 && !loading;
  const totalUnits = payload.reduce((sum, line) => sum + line.quantity, 0);

  return (
    <Dialog
      open={open}
      onClose={loading ? undefined : onCancel}
      maxWidth="md"
      fullWidth
      aria-labelledby="receive-stock-dialog-title"
    >
      <DialogTitle id="receive-stock-dialog-title">Receive Stock · {poNumber}</DialogTitle>
      <DialogContent>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
          Enter the quantity delivered for each line. Leave a line at 0 if nothing arrived for it. Received
          units are added to inventory immediately.
        </Typography>
        {errorMessage ? (
          <Alert severity="error" sx={{ mb: 2 }}>
            {errorMessage}
          </Alert>
        ) : null}
        <TableContainer sx={{ border: '1px solid', borderColor: 'divider', borderRadius: 1 }}>
          <Table size="small" aria-label="Lines to receive">
            <TableHead>
              <TableRow>
                <TableCell>SKU</TableCell>
                <TableCell>Product</TableCell>
                <TableCell align="right">Ordered</TableCell>
                <TableCell align="right">Received</TableCell>
                <TableCell align="right">Remaining</TableCell>
                <TableCell align="right" sx={{ width: 140 }}>
                  Receive Now
                </TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {openItems.map((item) => (
                <TableRow key={item.id}>
                  <TableCell sx={{ fontFamily: MONO_FONT_FAMILY }}>{item.sku}</TableCell>
                  <TableCell>{item.productName}</TableCell>
                  <TableCell align="right" sx={{ fontVariantNumeric: 'tabular-nums' }}>
                    {item.quantityOrdered}
                  </TableCell>
                  <TableCell align="right" sx={{ fontVariantNumeric: 'tabular-nums' }}>
                    {item.quantityReceived}
                  </TableCell>
                  <TableCell align="right" sx={{ fontVariantNumeric: 'tabular-nums' }}>
                    {item.remainingQuantity}
                  </TableCell>
                  <TableCell align="right">
                    <TextField
                      size="small"
                      type="number"
                      value={quantities[item.productId] ?? ''}
                      onChange={(e) => setQuantities((prev) => ({ ...prev, [item.productId]: e.target.value }))}
                      onInput={(e) => {
                        const { badInput } = (e.target as HTMLInputElement).validity;
                        setUnreadable((prev) => ({ ...prev, [item.productId]: badInput }));
                      }}
                      error={Boolean(lineErrors[item.productId])}
                      helperText={lineErrors[item.productId]}
                      inputProps={{
                        min: 0,
                        max: item.remainingQuantity,
                        step: 1,
                        'aria-label': `Quantity to receive for ${item.productName}`,
                      }}
                    />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button onClick={onCancel} disabled={loading} color="inherit">
          Cancel
        </Button>
        <Button variant="contained" disabled={!canSubmit} onClick={() => onSubmit(payload)}>
          {loading ? 'Receiving…' : `Receive ${totalUnits} unit${totalUnits === 1 ? '' : 's'}`}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
