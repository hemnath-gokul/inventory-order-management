import { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Box, TableCell, TableRow, Typography } from '@mui/material';
import LocalShippingOutlinedIcon from '@mui/icons-material/LocalShippingOutlined';
import { purchaseOrdersApi } from '../api/purchaseOrdersApi';
import type { PurchaseOrderResponse } from '../api/types';
import { usePermissions } from '../hooks/usePermissions';
import { useRefresh } from '../hooks/useRefresh';
import { useToast } from '../hooks/useToast';
import { extractErrorMessage } from '../utils/errorUtils';
import { formatCurrency, formatInteger, formatLocalDate, formatWhen } from '../utils/formatters';
import { BookTable } from './BookTable';
import { ConfirmDialog } from './ConfirmDialog';
import { DeliveryDialog } from './DeliveryDialog';
import { ErrorState } from './ErrorState';
import { Facts } from './Facts';
import { GuardedButton } from './GuardedButton';
import { LoadingState } from './LoadingState';
import { SidePanel } from './SidePanel';
import { Soft } from './Soft';
import { Stages } from './Stages';
import { StatusLabel } from './StatusLabel';
import { StockLevel } from './StockLevel';

/** One purchase order beside the list, with everything that can be done with it. */
export function PurchaseOrderPanel({ orderId, onClose }: { orderId: number; onClose: () => void }) {
  const isValid = Number.isInteger(orderId) && orderId > 0;
  const { canViewAdminData } = usePermissions();
  const refresh = useRefresh();
  const { showSuccess, showError } = useToast();
  const [asking, setAsking] = useState<'order' | 'cancel' | 'receive' | null>(null);
  const query = useQuery({ queryKey: ['purchase-order', orderId], queryFn: () => purchaseOrdersApi.getById(orderId), enabled: isValid });
  const order = query.data;
  const close = () => setAsking(null);

  const change = useMutation({
    mutationFn: (what: 'order' | 'cancel') => (what === 'order' ? purchaseOrdersApi.submit(orderId) : purchaseOrdersApi.cancel(orderId)),
    onSuccess: (updated, what) =>
      showSuccess(what === 'order' ? `Marked as ordered. ${updated.poNumber} now waits for the delivery.` : 'Purchase order cancelled.'),
    onError: (error) => showError(extractErrorMessage(error)),
    onSettled: () => {
      // Also after an error: the order may have been changed somewhere else.
      refresh('purchase-order', 'purchase-orders');
      close();
    },
  });

  const isOpen = order?.status === 'DRAFT' || order?.status === 'ORDERED';
  const canCancel = canViewAdminData && isOpen && order.items.every((item) => item.quantityReceived === 0);

  return (
    <>
      <SidePanel
        open
        title={order?.poNumber ?? 'Purchase order'}
        subtitle={order ? `${order.supplierName}, ${formatWhen(order.createdAt)}` : undefined}
        onClose={onClose}
        actions={
          order && isOpen && (canViewAdminData || order.status === 'ORDERED') ? (
            <>
              {canCancel ? (
                <GuardedButton variant="outlined" sx={{ color: 'error.main', borderColor: 'error.main' }} onClick={() => setAsking('cancel')}>Cancel purchase order</GuardedButton>
              ) : null}
              {order.status === 'DRAFT' ? (
                <GuardedButton variant="contained" onClick={() => setAsking('order')}>Mark as ordered</GuardedButton>
              ) : (
                <GuardedButton variant="contained" startIcon={<LocalShippingOutlinedIcon />} onClick={() => setAsking('receive')}>Receive delivery</GuardedButton>
              )}
            </>
          ) : undefined
        }
      >
        {!isValid || query.isError ? (
          <ErrorState
            title="The purchase order did not load"
            message={isValid ? extractErrorMessage(query.error) : 'There is no purchase order with this address.'}
            onRetry={isValid ? () => query.refetch() : undefined}
          />
        ) : order ? (
          <Details order={order} withCost={canViewAdminData} />
        ) : (
          <LoadingState variant="table" rows={4} />
        )}
      </SidePanel>

      <ConfirmDialog
        open={asking === 'order'}
        title="Mark as ordered?"
        message={`Do this after ${order?.supplierName} has the order. The products can no longer be changed.`}
        confirmLabel="Mark as ordered"
        confirmColor="primary"
        loading={change.isPending}
        onCancel={close}
        onConfirm={() => change.mutate('order')}
      />
      <ConfirmDialog
        open={asking === 'cancel'}
        title="Cancel this purchase order?"
        message="This cannot be undone. Tell the supplier yourself."
        confirmLabel="Cancel purchase order"
        cancelLabel="Keep it"
        loading={change.isPending}
        onCancel={close}
        onConfirm={() => change.mutate('cancel')}
      />
      {order && asking === 'receive' ? <DeliveryDialog order={order} onClose={close} /> : null}
    </>
  );
}

function Details({ order, withCost }: { order: PurchaseOrderResponse; withCost: boolean }) {
  const ordered = order.items.reduce((sum, item) => sum + item.quantityOrdered, 0);
  const arrived = order.items.reduce((sum, item) => sum + item.quantityReceived, 0);
  return (
    <>
      {order.status === 'CANCELLED' ? (
        <div><StatusLabel status="CANCELLED" /></div>
      ) : (
        <Stages stages={['Draft', 'Ordered', 'Received']} current={['DRAFT', 'ORDERED', 'RECEIVED'].indexOf(order.status)} />
      )}
      <Facts
        entries={[
          ['Expected delivery', order.expectedDate ? formatLocalDate(order.expectedDate) : 'No date'],
          ['Arrived', `${formatInteger(arrived)} of ${formatInteger(ordered)} units`],
          ['Created by', order.createdByEmail],
          ['Last change', formatWhen(order.updatedAt)],
        ]}
      />
      <BookTable
        label="Products of this purchase order"
        closed={withCost}
        head={
          <TableRow>
            <TableCell>Product</TableCell>
            <TableCell sx={{ width: '22%', display: { xs: 'none', md: 'table-cell' } }}>Arrived</TableCell>
            <TableCell align="right">Got / ordered</TableCell>
            {withCost ? <TableCell align="right">Cost</TableCell> : null}
          </TableRow>
        }
      >
        {order.items.map((item) => (
          <TableRow key={item.id}>
            <TableCell>
              {item.productName}
              <Typography component="div" sx={{ fontSize: '0.8125rem', lineHeight: 1.35, color: 'text.secondary', fontVariantNumeric: 'tabular-nums' }}>
                {item.sku}{withCost ? `, ${formatCurrency(item.unitCost)} each` : ''}
              </Typography>
            </TableCell>
            <TableCell sx={{ display: { xs: 'none', md: 'table-cell' } }}><StockLevel goal quantity={item.quantityReceived} reorderLevel={item.quantityOrdered} /></TableCell>
            <TableCell align="right">{formatInteger(item.quantityReceived)} <Soft>/ {formatInteger(item.quantityOrdered)}</Soft></TableCell>
            {withCost ? <TableCell align="right">{formatCurrency(item.lineTotal)}</TableCell> : null}
          </TableRow>
        ))}
      </BookTable>
      {withCost ? (
        <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 2, fontSize: '1.25rem', fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}>
          <span>Total cost</span>
          <span>{formatCurrency(order.totalCost)}</span>
        </Box>
      ) : null}
      {order.notes ? (
        <div>
          <Typography variant="subtitle1" component="h3">Note</Typography>
          <Typography sx={{ whiteSpace: 'pre-line', overflowWrap: 'anywhere' }}>{order.notes}</Typography>
        </div>
      ) : null}
    </>
  );
}
