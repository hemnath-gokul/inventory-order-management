import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Box,
  Button,
  Divider,
  Grid2,
  Paper,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Typography,
} from '@mui/material';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import CancelOutlinedIcon from '@mui/icons-material/CancelOutlined';
import CheckCircleOutlineIcon from '@mui/icons-material/CheckCircleOutline';
import PrintOutlinedIcon from '@mui/icons-material/PrintOutlined';
import { Link as RouterLink, useParams } from 'react-router-dom';
import { ordersApi } from '../api/ordersApi';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { ErrorState } from '../components/ErrorState';
import { LoadingState } from '../components/LoadingState';
import { StatusLabel } from '../components/StatusLabel';
import { PageHeader } from '../components/PageHeader';
import { usePermissions } from '../hooks/usePermissions';
import { useToast } from '../hooks/useToast';
import { extractErrorMessage } from '../utils/errorUtils';
import { formatCurrency, formatDateTime } from '../utils/formatters';
import { MONO_FONT_FAMILY } from '../utils/theme';

export function OrderDetailPage() {
  const { id } = useParams<{ id: string }>();
  const orderId = Number(id);
  const queryClient = useQueryClient();
  const { showSuccess, showError } = useToast();
  const { canWrite } = usePermissions();

  const [confirmAction, setConfirmAction] = useState<'complete' | 'cancel' | null>(null);

  const orderQuery = useQuery({
    queryKey: ['order', orderId],
    queryFn: () => ordersApi.getById(orderId),
    enabled: Number.isFinite(orderId) && orderId > 0,
  });

  const invalidateAfterStatusChange = () => {
    queryClient.invalidateQueries({ queryKey: ['order', orderId] });
    queryClient.invalidateQueries({ queryKey: ['orders'] });
    queryClient.invalidateQueries({ queryKey: ['products'] });
    queryClient.invalidateQueries({ queryKey: ['inventory'] });
    queryClient.invalidateQueries({ queryKey: ['inventory-movements'] });
    queryClient.invalidateQueries({ queryKey: ['notifications'] });
    queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    queryClient.invalidateQueries({ queryKey: ['reports'] });
  };

  const completeMutation = useMutation({
    mutationFn: () => ordersApi.complete(orderId),
    onSuccess: (updated) => {
      invalidateAfterStatusChange();
      showSuccess(`Order ${updated.orderNumber} marked as COMPLETED`);
      setConfirmAction(null);
    },
    onError: (err) => {
      showError(extractErrorMessage(err));
      setConfirmAction(null);
    },
  });

  const cancelMutation = useMutation({
    mutationFn: () => ordersApi.cancel(orderId),
    onSuccess: (updated) => {
      invalidateAfterStatusChange();
      showSuccess(`Order ${updated.orderNumber} cancelled and stock restored`);
      setConfirmAction(null);
    },
    onError: (err) => {
      showError(extractErrorMessage(err));
      setConfirmAction(null);
    },
  });

  if (orderQuery.isLoading) {
    return (
      <Box>
        <PageHeader title="Order Detail" />
        <LoadingState variant="table" rows={5} />
      </Box>
    );
  }

  if (orderQuery.error || !orderQuery.data) {
    return (
      <Box>
        <PageHeader
          title="Order Detail"
          actions={
            <Button component={RouterLink} to="/orders" startIcon={<ArrowBackIcon />} variant="outlined">
              Back to Orders
            </Button>
          }
        />
        <ErrorState
          message={orderQuery.error ? extractErrorMessage(orderQuery.error) : 'Order not found'}
          onRetry={() => orderQuery.refetch()}
        />
      </Box>
    );
  }

  const order = orderQuery.data;
  const isPending = order.status === 'PENDING';

  return (
    <Box>
      <PageHeader
        title={`Order ${order.orderNumber}`}
        subtitle={`Created ${formatDateTime(order.createdAt)} by ${order.createdByEmail}`}
        actions={
          <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
            <Button component={RouterLink} to="/orders" variant="outlined" startIcon={<ArrowBackIcon />}>
              Back
            </Button>
            <Button variant="outlined" startIcon={<PrintOutlinedIcon />} onClick={() => window.print()}>
              Print Invoice
            </Button>
            {isPending && canWrite ? (
              <>
                <Button
                  variant="contained"
                  color="success"
                  startIcon={<CheckCircleOutlineIcon />}
                  onClick={() => setConfirmAction('complete')}
                >
                  Complete
                </Button>
                <Button
                  variant="outlined"
                  color="error"
                  startIcon={<CancelOutlinedIcon />}
                  onClick={() => setConfirmAction('cancel')}
                >
                  Cancel Order
                </Button>
              </>
            ) : null}
          </Stack>
        }
      />

      {/* Invoice / Printable Document */}
      <Paper className="print-surface" sx={{ p: { xs: 2.5, sm: 4 } }}>
        <Stack
          direction={{ xs: 'column', sm: 'row' }}
          justifyContent="space-between"
          alignItems={{ xs: 'flex-start', sm: 'flex-start' }}
          spacing={2}
          sx={{ mb: 3 }}
        >
          <Box>
            <Typography variant="h6" fontWeight={700}>
              StockLedger
            </Typography>
            <Typography variant="caption" color="text.secondary">
              Inventory & Order Management Invoice
            </Typography>
          </Box>
          <Box sx={{ textAlign: { sm: 'right' } }}>
            <Typography variant="h6" sx={{ fontFamily: MONO_FONT_FAMILY }}>
              {order.orderNumber}
            </Typography>
            <Box sx={{ mt: 0.5 }}>
              <StatusLabel status={order.status} />
            </Box>
          </Box>
        </Stack>

        <Divider sx={{ mb: 3 }} />

        <Grid2 container spacing={2} sx={{ mb: 3 }}>
          <Grid2 size={{ xs: 12, sm: 6 }}>
            <Typography variant="caption" color="text.secondary" textTransform="uppercase" fontWeight={600}>
              Bill To
            </Typography>
            <Typography variant="body1" fontWeight={600} sx={{ mt: 0.25 }}>
              {order.customerName ?? 'Walk-in Customer'}
            </Typography>
            <Typography variant="caption" color="text.secondary">
              Recorded by {order.createdByEmail}
            </Typography>
          </Grid2>
          <Grid2 size={{ xs: 12, sm: 6 }} sx={{ textAlign: { sm: 'right' } }}>
            <Typography variant="caption" color="text.secondary" textTransform="uppercase" fontWeight={600}>
              Dates
            </Typography>
            <Typography variant="body2" sx={{ mt: 0.25 }}>
              Ordered: {formatDateTime(order.createdAt)}
            </Typography>
            <Typography variant="body2" color="text.secondary">
              Updated: {formatDateTime(order.updatedAt)}
            </Typography>
          </Grid2>
        </Grid2>

        <TableContainer sx={{ border: '1px solid', borderColor: 'divider', borderRadius: 1, mb: 3 }}>
          <Table size="small" aria-label="Order line items">
            <TableHead>
              <TableRow>
                <TableCell>SKU</TableCell>
                <TableCell>Product</TableCell>
                <TableCell align="right">Unit Price</TableCell>
                <TableCell align="right">Qty</TableCell>
                <TableCell align="right">Line Total</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {order.items.map((item) => (
                <TableRow key={item.id}>
                  <TableCell sx={{ fontFamily: MONO_FONT_FAMILY }}>{item.skuSnapshot}</TableCell>
                  <TableCell>{item.productNameSnapshot}</TableCell>
                  <TableCell align="right" sx={{ fontVariantNumeric: 'tabular-nums' }}>
                    {formatCurrency(item.unitPrice)}
                  </TableCell>
                  <TableCell align="right" sx={{ fontVariantNumeric: 'tabular-nums' }}>
                    {item.quantity}
                  </TableCell>
                  <TableCell align="right" sx={{ fontVariantNumeric: 'tabular-nums', fontWeight: 600 }}>
                    {formatCurrency(item.lineTotal)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>

        <Grid2 container spacing={2} justifyContent="space-between" alignItems="flex-end">
          <Grid2 size={{ xs: 12, sm: 6 }}>
            {order.notes ? (
              <Box sx={{ p: 1.5, bgcolor: 'surface.sunk', borderRadius: 1, border: '1px solid', borderColor: 'divider' }}>
                <Typography variant="caption" color="text.secondary" fontWeight={600}>
                  Notes
                </Typography>
                <Typography variant="body2" sx={{ mt: 0.25 }}>
                  {order.notes}
                </Typography>
              </Box>
            ) : null}
          </Grid2>
          <Grid2 size={{ xs: 12, sm: 5, md: 4 }}>
            <Stack spacing={0.75}>
              <Stack direction="row" justifyContent="space-between">
                <Typography variant="body2" color="text.secondary">
                  Subtotal
                </Typography>
                <Typography variant="body2" sx={{ fontVariantNumeric: 'tabular-nums' }}>
                  {formatCurrency(order.subtotal)}
                </Typography>
              </Stack>
              <Stack direction="row" justifyContent="space-between">
                <Typography variant="body2" color="text.secondary">
                  Discount
                </Typography>
                <Typography variant="body2" sx={{ fontVariantNumeric: 'tabular-nums' }}>
                  −{formatCurrency(order.discount)}
                </Typography>
              </Stack>
              <Stack direction="row" justifyContent="space-between">
                <Typography variant="body2" color="text.secondary">
                  Tax
                </Typography>
                <Typography variant="body2" sx={{ fontVariantNumeric: 'tabular-nums' }}>
                  {formatCurrency(order.tax)}
                </Typography>
              </Stack>
              <Divider />
              <Stack direction="row" justifyContent="space-between">
                <Typography variant="subtitle1" fontWeight={700}>
                  Total
                </Typography>
                <Typography variant="subtitle1" fontWeight={700} sx={{ fontVariantNumeric: 'tabular-nums' }}>
                  {formatCurrency(order.total)}
                </Typography>
              </Stack>
            </Stack>
          </Grid2>
        </Grid2>
      </Paper>

      <ConfirmDialog
        open={confirmAction === 'complete'}
        title="Complete Order"
        message={`Mark order ${order.orderNumber} as COMPLETED? Completed orders are counted in sales reports and cannot be modified.`}
        confirmLabel="Complete Order"
        confirmColor="primary"
        loading={completeMutation.isPending}
        onCancel={() => setConfirmAction(null)}
        onConfirm={() => completeMutation.mutate()}
      />

      <ConfirmDialog
        open={confirmAction === 'cancel'}
        title="Cancel Order"
        message={`Cancel order ${order.orderNumber}? Reserved stock for all ${order.items.length} line item(s) will be restored to inventory immediately.`}
        confirmLabel="Cancel Order"
        confirmColor="error"
        loading={cancelMutation.isPending}
        onCancel={() => setConfirmAction(null)}
        onConfirm={() => cancelMutation.mutate()}
      />
    </Box>
  );
}
