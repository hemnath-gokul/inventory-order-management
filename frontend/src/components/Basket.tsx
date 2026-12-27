import { useEffect, useRef, useState } from 'react';
import { Alert, Box, Button, CircularProgress, FormHelperText, IconButton, TextField, Typography } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import RemoveIcon from '@mui/icons-material/Remove';
import type { CustomerResponse } from '../api/types';
import type { NewOrder } from '../hooks/useNewOrder';
import { usePermissions } from '../hooks/usePermissions';
import { itemCount, quantityError, stepQuantity } from '../utils/basket';
import { formatCurrency, formatInteger } from '../utils/formatters';
import type { CartItem } from '../utils/openOrder';
import { activeCustomers } from '../utils/selectSources';
import { CustomerFormDialog } from './CustomerFormDialog';
import { EmptyState } from './EmptyState';
import { GuardedButton } from './GuardedButton';
import { PlacedOrder } from './PlacedOrder';
import { SearchSelect } from './SearchSelect';
import { Sums } from './Sums';
import { UnansweredOrderNotice } from './UnansweredOrderNotice';

/** What will be sold, for whom and for how much. The same on a laptop (beside the products) and on a phone (a sheet). */
export function Basket({ order }: { order: NewOrder }) {
  const { basket, placed, unanswered } = order;
  if (placed && basket.length === 0) return <PlacedOrder order={placed} onChange={order.setPlaced} />;

  return (
    <>
      <Box component="header" sx={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 2, px: 2, pt: 1.5, pb: 1.25 }}>
        <Typography variant="subtitle1" component="h2">Basket</Typography>
        <Box component="span" sx={{ color: 'text.secondary', fontVariantNumeric: 'tabular-nums' }}>{itemCount(order.totals.items)}</Box>
      </Box>
      {unanswered || order.submitError ? (
        <Box sx={{ px: 2, pb: 1.5, display: 'grid', gap: 1.5 }}>
          {order.submitError ? <Alert severity="error">{order.submitError}</Alert> : null}
          {unanswered ? (
            <UnansweredOrderNotice
              changed={order.wouldBeSecond}
              disabled={order.isPlacing}
              onRestore={order.restoreUnanswered}
              onSaved={order.startOver}
            />
          ) : null}
        </Box>
      ) : null}
      {basket.length === 0 ? (
        <EmptyState title="The basket is empty" description="Choose a product. The total appears here." />
      ) : (
        <>
          <Lines order={order} />
          <Checkout order={order} />
        </>
      )}
    </>
  );
}

function Lines({ order }: { order: NewOrder }) {
  const listRef = useRef<HTMLUListElement>(null);
  const count = order.basket.length;
  const before = useRef(count);
  useEffect(() => {
    // A new product comes last, maybe below the visible part.
    if (count > before.current && listRef.current) listRef.current.scrollTop = listRef.current.scrollHeight;
    before.current = count;
  }, [count]);

  return (
    <Box
      component="ul"
      ref={listRef}
      aria-label="Products in the basket"
      sx={{ listStyle: 'none', m: 0, px: 2, py: 0, borderBlock: '1px solid', borderColor: 'divider', overflowY: 'auto', flex: '0 1 auto', minHeight: 78, '& > li + li': { borderTop: '1px solid', borderColor: 'divider' } }}
    >
      {order.basket.map((item) => <Line key={item.productId} item={item} order={order} />)}
    </Box>
  );
}

function Line({ item, order }: { item: CartItem; order: NewOrder }) {
  const error = quantityError(item);
  const errorId = `quantity-error-${item.productId}`;
  const quantity = Number(item.typedQuantity);
  const change = (next: (current: CartItem) => CartItem) => order.change(item.productId, next);
  const stepButton = { borderRadius: 0, width: 34, height: 32, color: 'text.primary' };
  // At one, or when nothing is left to sell, one less means none.
  const isLast = !(quantity > 1) || item.maxStock < 1;

  return (
    <Box component="li" sx={{ py: 1.1 }}>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 1.5, mb: 0.75 }}>
        <Box component="span" sx={{ fontWeight: 550, minWidth: 0, overflowWrap: 'anywhere' }}>{item.name}</Box>
        <Box component="strong" sx={{ fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}>{error ? '—' : formatCurrency(item.unitPrice * quantity)}</Box>
      </Box>
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1.5 }}>
        <Box sx={{ display: 'inline-flex', border: '1px solid', borderColor: error ? 'error.main' : 'surface.control', borderRadius: 0.75, overflow: 'hidden' }}>
          {isLast ? (
            <IconButton aria-label={`Remove ${item.name}`} onClick={() => order.remove(item.productId)} sx={stepButton}>
              <DeleteOutlineIcon sx={{ fontSize: 18 }} />
            </IconButton>
          ) : (
            <IconButton aria-label={`One less ${item.name}`} onClick={() => change((current) => stepQuantity(current, -1))} sx={stepButton}>
              <RemoveIcon sx={{ fontSize: 18 }} />
            </IconButton>
          )}
          <Box
            component="input"
            type="number"
            inputMode="numeric"
            min={1}
            max={item.maxStock}
            value={item.typedQuantity}
            aria-label={`Quantity for ${item.name}`}
            aria-invalid={error !== null}
            aria-describedby={error ? errorId : undefined}
            onChange={(event: React.ChangeEvent<HTMLInputElement>) => {
              const typedQuantity = event.target.value;
              change((current) => ({ ...current, typedQuantity }));
            }}
            onInput={(event: React.FormEvent<HTMLInputElement>) => {
              const unreadable = event.currentTarget.validity.badInput;
              change((current) => ({ ...current, unreadable }));
            }}
            sx={{
              width: 52, border: 0, borderInline: '1px solid', borderColor: 'divider', textAlign: 'center', bgcolor: 'transparent', color: 'inherit', font: 'inherit', fontVariantNumeric: 'tabular-nums', borderRadius: 0,
              MozAppearance: 'textfield', '&::-webkit-inner-spin-button, &::-webkit-outer-spin-button': { WebkitAppearance: 'none', m: 0 },
              '&:focus-visible': { outline: '2px solid', outlineColor: 'primary.main', outlineOffset: '-2px' },
            }}
          />
          <IconButton
            aria-label={`One more ${item.name}`}
            disabled={quantity >= item.maxStock}
            onClick={() => change((current) => stepQuantity(current, 1))}
            sx={stepButton}
          >
            <AddIcon sx={{ fontSize: 18 }} />
          </IconButton>
        </Box>
        {error ? null : (
          <Box component="span" sx={{ fontSize: '0.8125rem', color: 'text.secondary', textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>
            {formatInteger(item.maxStock - quantity)} left after this order
          </Box>
        )}
      </Box>
      {error ? <FormHelperText id={errorId} error>{error}</FormHelperText> : null}
    </Box>
  );
}

function Checkout({ order }: { order: NewOrder }) {
  const { isReadOnly } = usePermissions();
  const { totals } = order;
  const [added, setAdded] = useState<CustomerResponse | null>(null);
  const [addsCustomer, setAddsCustomer] = useState(false);
  const [noteOpen, setNoteOpen] = useState(false);
  const discountMessage =
    totals.discountError === 'decimals'
      ? 'Max 2 decimals'
      : totals.discountError
        ? totals.incomplete ? 'Discount must be 0 or more' : `Discount must be between ${formatCurrency(0)} and ${formatCurrency(totals.subtotal)}`
        : null;

  return (
    <Box sx={{ px: 2, pt: 1.5, pb: 2 }}>
      <Box sx={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 108px', gap: 1.25, alignItems: 'start' }}>
        <SearchSelect
          source={activeCustomers}
          size="small"
          label="Customer"
          emptyLabel="Walk-in customer"
          value={order.customerId}
          valueLabel={added && String(added.id) === order.customerId ? added.name : undefined}
          onChange={(id) => order.setCustomerId(id)}
        />
        <TextField
          size="small"
          label="Discount, ₹"
          type="number"
          value={order.discountInput}
          onChange={(event) => order.setDiscount(event.target.value)}
          onInput={(event) => order.setDiscountUnreadable((event.target as HTMLInputElement).validity.badInput)}
          error={discountMessage !== null}
          slotProps={{ htmlInput: { min: 0, step: '0.01', 'aria-describedby': discountMessage ? 'discount-error' : undefined } }}
        />
      </Box>
      {discountMessage ? <FormHelperText id="discount-error" error>{discountMessage}</FormHelperText> : null}
      <Box sx={{ display: 'flex', gap: 2, my: 0.5, '& .MuiButton-root': { px: 0, minWidth: 0 } }}>
        <GuardedButton size="small" onClick={() => setAddsCustomer(true)}>New customer</GuardedButton>
        <Button size="small" aria-expanded={noteOpen} onClick={() => setNoteOpen(!noteOpen)}>
          {noteOpen ? 'Hide the note' : order.notes ? 'Edit the note' : 'Add a note'}
        </Button>
      </Box>
      {noteOpen ? (
        <TextField
          fullWidth
          multiline
          minRows={2}
          size="small"
          placeholder="For example: collect before 6 pm"
          value={order.notes}
          onChange={(event) => order.setNotes(event.target.value)}
          slotProps={{ htmlInput: { maxLength: 500, 'aria-label': 'Note for this order' } }}
          sx={{ mb: 1 }}
        />
      ) : null}
      <Box sx={{ mt: 0.75, mb: 1.5 }}>
        <Sums subtotal={totals.subtotal} discount={totals.discount} tax={totals.tax} taxLabel="Tax, 10%" total={totals.total} unknown={totals.incomplete} />
      </Box>
      <GuardedButton
        variant="contained"
        size="large"
        fullWidth
        disabled={!order.canPlace}
        startIcon={order.isPlacing ? <CircularProgress size={16} color="inherit" /> : undefined}
        onClick={() => order.place()}
        reason="The demo cannot place an order. You can fill the basket and see the totals."
      >
        {order.isPlacing ? 'Placing the order' : 'Place order'}
      </GuardedButton>
      {isReadOnly ? (
        <Typography sx={{ mt: 1, fontSize: '0.8125rem', color: 'text.secondary' }}>
          The demo cannot place this order. The basket is only in your browser, and it is gone when you leave this page.
        </Typography>
      ) : null}
      {addsCustomer ? (
        <CustomerFormDialog
          onClose={() => setAddsCustomer(false)}
          onSaved={(customer) => {
            setAdded(customer);
            order.setCustomerId(String(customer.id));
          }}
        />
      ) : null}
    </Box>
  );
}
