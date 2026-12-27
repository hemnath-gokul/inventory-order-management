import { useEffect, useRef } from 'react';
import { Box, Button, Typography } from '@mui/material';
import CheckCircleOutlineIcon from '@mui/icons-material/CheckCircleOutline';
import PrintOutlinedIcon from '@mui/icons-material/PrintOutlined';
import { Link as RouterLink } from 'react-router-dom';
import type { OrderResponse } from '../api/types';
import { useOrderChange } from '../hooks/useOrderChange';
import { formatCurrency } from '../utils/formatters';
import { Invoice } from './Invoice';

/** In place of the basket, right after an order was placed. */
export function PlacedOrder({ order, onChange }: { order: OrderResponse; onChange: (order: OrderResponse) => void }) {
  const change = useOrderChange(onChange);
  const titleRef = useRef<HTMLHeadingElement>(null);
  // The button that was pressed is gone. The next thing to read is this.
  useEffect(() => titleRef.current?.focus(), []);
  const isPending = order.status === 'PENDING';

  return (
    <Box sx={{ display: 'grid', gap: 1.75, p: 2, pt: 2.5 }}>
      <CheckCircleOutlineIcon aria-hidden="true" sx={{ fontSize: 36, color: 'success.main' }} />
      <div role="status">
        <Typography ref={titleRef} tabIndex={-1} variant="h6" component="h2" sx={{ outline: 'none' }}>Order placed</Typography>
        <Typography color="text.secondary">{order.orderNumber}, {order.customerName ?? 'walk-in customer'}</Typography>
      </div>
      <div>
        <Typography sx={{ fontSize: '1.875rem', fontWeight: 650, letterSpacing: '-0.03em', lineHeight: 1.1, fontVariantNumeric: 'tabular-nums' }}>
          {formatCurrency(order.total)}
        </Typography>
        <Typography color="text.secondary">
          {isPending ? 'It waits to be completed. The stock is already reserved.' : 'Completed. It counts in the sales.'}
        </Typography>
      </div>
      {isPending ? (
        <Button variant="contained" size="large" disabled={change.isPending} onClick={() => change.complete(order.id)}>
          {change.isPending ? 'Completing' : 'Complete order'}
        </Button>
      ) : null}
      <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
        <Button variant="outlined" startIcon={<PrintOutlinedIcon />} onClick={() => window.print()}>Print invoice</Button>
        <Button variant="outlined" component={RouterLink} to={`/orders/${order.id}`}>Open order</Button>
      </Box>
      <Typography sx={{ fontSize: '0.8125rem', color: 'text.secondary' }}>Choose a product to start the next order.</Typography>
      <Invoice order={order} />
    </Box>
  );
}
