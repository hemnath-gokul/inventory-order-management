import { useEffect, useState } from 'react';
import { flushSync } from 'react-dom';
import { Box, Portal, Table, TableBody, TableCell, TableHead, TableRow, Typography } from '@mui/material';
import type { OrderResponse } from '../api/types';
import { formatCurrency, formatDateTime } from '../utils/formatters';
import { Sums } from './Sums';

/**
 * The paper version of an order. It is drawn only while the browser prints, with the button or with Ctrl+P,
 * and index.css then hides everything else.
 */
export function Invoice({ order }: { order: OrderResponse }) {
  const [printing, setPrinting] = useState(false);
  useEffect(() => {
    // The browser takes its picture right after this event, so the drawing cannot wait.
    const start = () => flushSync(() => setPrinting(true));
    const end = () => setPrinting(false);
    window.addEventListener('beforeprint', start);
    window.addEventListener('afterprint', end);
    return () => {
      window.removeEventListener('beforeprint', start);
      window.removeEventListener('afterprint', end);
    };
  }, []);
  if (!printing) return null;

  return (
    <Portal>
      <Box component="article" className="paper" aria-label={`Invoice ${order.orderNumber}`} sx={{ p: 3, display: 'grid', gap: 3 }}>
        <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 4 }}>
          <div>
            <Typography variant="h5" component="h1">StockLedger</Typography>
            <div>Invoice</div>
          </div>
          <Box sx={{ textAlign: 'right' }}>
            <Typography component="strong" sx={{ fontWeight: 650 }}>{order.orderNumber}</Typography>
            <div>{formatDateTime(order.createdAt)}</div>
            {order.status === 'COMPLETED' ? null : <strong>{order.status === 'CANCELLED' ? 'Cancelled' : 'Not completed yet'}</strong>}
          </Box>
        </Box>
        <div>
          <div>For</div>
          <strong>{order.customerName ?? 'Walk-in customer'}</strong>
        </div>
        <Table size="small" aria-label="Products on the invoice">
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
                <TableCell>{item.productNameSnapshot}<div>{item.skuSnapshot}</div></TableCell>
                <TableCell align="right">{formatCurrency(item.unitPrice)}</TableCell>
                <TableCell align="right">{item.quantity}</TableCell>
                <TableCell align="right">{formatCurrency(item.lineTotal)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        <Box sx={{ ml: 'auto', width: 260 }}>
          <Sums subtotal={order.subtotal} discount={order.discount} tax={order.tax} total={order.total} />
        </Box>
        {order.notes ? <Box sx={{ whiteSpace: 'pre-line' }}>Note: {order.notes}</Box> : null}
      </Box>
    </Portal>
  );
}
