import { Chip } from '@mui/material';
import type { PurchaseOrderStatus } from '../api/types';

const STATUS_CONFIG: Record<
  PurchaseOrderStatus,
  { label: string; color: 'default' | 'info' | 'success' | 'error' }
> = {
  DRAFT: { label: 'Draft', color: 'default' },
  ORDERED: { label: 'Ordered', color: 'info' },
  RECEIVED: { label: 'Received', color: 'success' },
  CANCELLED: { label: 'Cancelled', color: 'error' },
};

export function PurchaseOrderStatusChip({ status }: { status: PurchaseOrderStatus }) {
  const { label, color } = STATUS_CONFIG[status] ?? { label: status, color: 'default' };
  return <Chip size="small" label={label} color={color} variant="outlined" />;
}
