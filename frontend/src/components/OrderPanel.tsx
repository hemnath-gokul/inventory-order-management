import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Box, Button, Table, TableBody, TableCell, TableHead, TableRow, Typography } from '@mui/material';
import PrintOutlinedIcon from '@mui/icons-material/PrintOutlined';
import { ordersApi } from '../api/ordersApi';
import type { OrderResponse } from '../api/types';
import { useOrderChange } from '../hooks/useOrderChange';
import { extractErrorMessage } from '../utils/errorUtils';
import { formatCurrency, formatInteger, formatWhen } from '../utils/formatters';
import { ConfirmDialog } from './ConfirmDialog';
import { ErrorState } from './ErrorState';
import { GuardedButton } from './GuardedButton';
import { Invoice } from './Invoice';
import { LoadingState } from './LoadingState';
import { SidePanel } from './SidePanel';
import { Soft } from './Soft';
import { StatusLabel } from './StatusLabel';
import { Sums } from './Sums';

/** One order beside the list, with everything that can be done with it. */
export function OrderPanel({ orderId, onClose }: { orderId: number; onClose: () => void }) {
  const isValid = Number.isInteger(orderId) && orderId > 0;
  const [asking, setAsking] = useState<'complete' | 'cancel' | null>(null);
  const change = useOrderChange(undefined, () => setAsking(null));
  const query = useQuery({ queryKey: ['order', orderId], queryFn: () => ordersApi.getById(orderId), enabled: isValid });
  const order = query.data;
  const count = order?.items.length ?? 0;

  return (
    <>
      <SidePanel
        open
        title={order?.orderNumber ?? 'Order'}
        subtitle={order ? `${order.customerName ?? 'Walk-in customer'}, ${formatWhen(order.createdAt)}` : undefined}
        onClose={onClose}
        actions={
          order ? (
            <>
              <Button variant="outlined" startIcon={<PrintOutlinedIcon />} onClick={() => window.print()} sx={{ mr: 'auto' }}>
                Print invoice
              </Button>
              {order.status === 'PENDING' ? (
                <>
                  <GuardedButton variant="outlined" sx={{ color: 'error.main', borderColor: 'error.main' }} onClick={() => setAsking('cancel')}>Cancel order</GuardedButton>
                  <GuardedButton variant="contained" onClick={() => setAsking('complete')}>Complete order</GuardedButton>
                </>
              ) : null}
            </>
          ) : undefined
        }
      >
        {!isValid || query.isError ? (
          <ErrorState
            title="The order did not load"
            message={isValid ? extractErrorMessage(query.error) : 'There is no order with this address.'}
            onRetry={isValid ? () => query.refetch() : undefined}
          />
        ) : order ? (
          <Details order={order} />
        ) : (
          <LoadingState variant="table" rows={4} />
        )}
      </SidePanel>
      {order ? <Invoice order={order} /> : null}

      <ConfirmDialog
        open={asking === 'complete'}
        title="Complete this order?"
        message={`${formatCurrency(order?.total)} is added to the sales. A completed order cannot be changed or cancelled.`}
        confirmLabel="Complete the order"
        confirmColor="primary"
        loading={change.isPending}
        onCancel={() => setAsking(null)}
        onConfirm={() => change.complete(orderId)}
      />
      <ConfirmDialog
        open={asking === 'cancel'}
        title="Cancel this order?"
        message={`The ${count === 1 ? 'product goes' : `${count} products go`} back on the shelf. This cannot be undone.`}
        confirmLabel="Cancel the order"
        cancelLabel="Keep the order"
        loading={change.isPending}
        onCancel={() => setAsking(null)}
        onConfirm={() => change.cancel(orderId)}
      />
    </>
  );
}

function Details({ order }: { order: OrderResponse }) {
  return (
    <>
      <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 1.25 }}>
        <StatusLabel status={order.status} />
        <Box component="span" sx={{ color: 'text.secondary', fontSize: '0.875rem', overflowWrap: 'anywhere' }}>Created by {order.createdByEmail}</Box>
      </Box>
      <Table
        aria-label="Products of this order"
        sx={{
          '&& tr > .MuiTableCell-root': { px: 0, bgcolor: 'transparent' },
          '&& tr > .MuiTableCell-root:not(:first-of-type)': { pl: 1.5, whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' },
          '& tbody tr:last-of-type td': { borderBottom: '3px double', borderColor: 'text.secondary' },
        }}
      >
        <TableHead>
          <TableRow>
            <TableCell>Product</TableCell>
            <TableCell align="right">Price</TableCell>
            <TableCell align="right">Qty</TableCell>
            <TableCell align="right">Amount</TableCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {order.items.map((item) => (
            <TableRow key={item.id}>
              <TableCell>
                {item.productNameSnapshot}
                <Typography component="div" sx={{ fontSize: '0.8125rem', lineHeight: 1.35, color: 'text.secondary' }}>{item.skuSnapshot}</Typography>
              </TableCell>
              <TableCell align="right"><Soft>{formatCurrency(item.unitPrice)}</Soft></TableCell>
              <TableCell align="right">{formatInteger(item.quantity)}</TableCell>
              <TableCell align="right">{formatCurrency(item.lineTotal)}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      <Sums subtotal={order.subtotal} discount={order.discount} tax={order.tax} total={order.total} />
      {order.notes ? (
        <div>
          <Typography variant="subtitle1" component="h3">Note</Typography>
          <Typography sx={{ whiteSpace: 'pre-line', overflowWrap: 'anywhere' }}>{order.notes}</Typography>
        </div>
      ) : null}
    </>
  );
}
