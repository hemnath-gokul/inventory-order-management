import { Chip } from '@mui/material';
import type { OrderStatus } from '../api/types';

export function OrderStatusChip({ status }: { status: OrderStatus }) {
  if (status === 'COMPLETED') {
    return <Chip size="small" label="Completed" color="success" variant="outlined" />;
  }
  if (status === 'CANCELLED') {
    return <Chip size="small" label="Cancelled" color="error" variant="outlined" />;
  }
  return <Chip size="small" label="Pending" color="warning" variant="outlined" />;
}
