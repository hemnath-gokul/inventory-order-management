import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Box,
  Button,
  Divider,
  Grid2,
  LinearProgress,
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
import MoveToInboxOutlinedIcon from '@mui/icons-material/MoveToInboxOutlined';
import SendOutlinedIcon from '@mui/icons-material/SendOutlined';
import { Link as RouterLink, useParams } from 'react-router-dom';
import { purchaseOrdersApi } from '../api/purchaseOrdersApi';
import type { ReceivePurchaseOrderItemRequest } from '../api/types';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { ErrorState } from '../components/ErrorState';
import { LoadingState } from '../components/LoadingState';
import { PageHeader } from '../components/PageHeader';
import { PurchaseOrderStatusChip } from '../components/PurchaseOrderStatusChip';
import { ReceiveStockDialog } from '../components/ReceiveStockDialog';
import { usePermissions } from '../hooks/usePermissions';
import { useToast } from '../hooks/useToast';
import { extractErrorMessage } from '../utils/errorUtils';
import { formatCurrency, formatDateTime, formatLocalDate } from '../utils/formatters';
import { MONO_FONT_FAMILY } from '../utils/theme';

export function PurchaseOrderDetailPage() {
  const { id } = useParams<{ id: string }>();
  const purchaseOrderId = Number(id);
  const queryClient = useQueryClient();
  const { showSuccess, showError } = useToast();
  const { isAdmin, canViewAdminData, canWrite: canReceive } = usePermissions();

  const [confirmAction, setConfirmAction] = useState<'submit' | 'cancel' | null>(null);
  const [receiveOpen, setReceiveOpen] = useState(false);
  const [receiveError, setReceiveError] = useState<string | null>(null);

  const purchaseOrderQuery = useQuery({
    queryKey: ['purchase-order', purchaseOrderId],
    queryFn: () => purchaseOrdersApi.getById(purchaseOrderId),
    enabled: Number.isFinite(purchaseOrderId) && purchaseOrderId > 0,
  });

  const invalidatePurchaseOrder = () => {
    queryClient.invalidateQueries({ queryKey: ['purchase-order', purchaseOrderId] });
    queryClient.invalidateQueries({ queryKey: ['purchase-orders'] });
  };

  const invalidateStock = () => {
    invalidatePurchaseOrder();
    queryClient.invalidateQueries({ queryKey: ['products'] });
    queryClient.invalidateQueries({ queryKey: ['inventory'] });
    queryClient.invalidateQueries({ queryKey: ['inventory-movements'] });
    queryClient.invalidateQueries({ queryKey: ['notifications'] });
    queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    queryClient.invalidateQueries({ queryKey: ['reports'] });
    queryClient.invalidateQueries({ queryKey: ['reorder-suggestions'] });
  };

  const submitMutation = useMutation({
    mutationFn: () => purchaseOrdersApi.submit(purchaseOrderId),
    onSuccess: (updated) => {
      invalidatePurchaseOrder();
      showSuccess(`Purchase order ${updated.poNumber} marked as ORDERED`);
      setConfirmAction(null);
    },
    onError: (err) => {
      showError(extractErrorMessage(err));
      setConfirmAction(null);
    },
  });

  const cancelMutation = useMutation({
    mutationFn: () => purchaseOrdersApi.cancel(purchaseOrderId),
    onSuccess: (updated) => {
      invalidatePurchaseOrder();
      showSuccess(`Purchase order ${updated.poNumber} cancelled`);
      setConfirmAction(null);
    },
    onError: (err) => {
      showError(extractErrorMessage(err));
      setConfirmAction(null);
    },
  });

  const receiveMutation = useMutation({
    mutationFn: (items: ReceivePurchaseOrderItemRequest[]) => purchaseOrdersApi.receive(purchaseOrderId, { items }),
    onSuccess: (updated) => {
      invalidateStock();
      showSuccess(
        updated.status === 'RECEIVED'
          ? `Purchase order ${updated.poNumber} fully received`
          : `Partial receipt recorded for ${updated.poNumber}`,
      );
      setReceiveOpen(false);
      setReceiveError(null);
    },
    onError: (err) => {
      const message = extractErrorMessage(err);
      setReceiveError(message);
      showError(message);
    },
  });

  if (purchaseOrderQuery.isLoading) {
    return (
      <Box>
        <PageHeader title="Purchase Order" />
        <LoadingState variant="table" rows={5} />
      </Box>
    );
  }

  if (purchaseOrderQuery.error || !purchaseOrderQuery.data) {
    return (
      <Box>
        <PageHeader
          title="Purchase Order"
          actions={
            <Button component={RouterLink} to="/purchase-orders" startIcon={<ArrowBackIcon />} variant="outlined">
              Back to Purchase Orders
            </Button>
          }
        />
        <ErrorState
          message={
            purchaseOrderQuery.error ? extractErrorMessage(purchaseOrderQuery.error) : 'Purchase order not found'
          }
          onRetry={() => purchaseOrderQuery.refetch()}
        />
      </Box>
    );
  }

  const po = purchaseOrderQuery.data;
  const totalOrdered = po.items.reduce((sum, i) => sum + i.quantityOrdered, 0);
  const totalReceived = po.items.reduce((sum, i) => sum + i.quantityReceived, 0);
  const anyReceived = totalReceived > 0;
  const receivedPercent = totalOrdered > 0 ? Math.round((totalReceived / totalOrdered) * 100) : 0;

  const showSubmit = isAdmin && po.status === 'DRAFT';
  const showCancel = isAdmin && (po.status === 'DRAFT' || (po.status === 'ORDERED' && !anyReceived));
  const showReceive = canReceive && po.status === 'ORDERED';

  return (
    <Box>
      <PageHeader
        title={`Purchase Order ${po.poNumber}`}
        subtitle={`Created ${formatDateTime(po.createdAt)} by ${po.createdByEmail}`}
        actions={
          <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
            <Button component={RouterLink} to="/purchase-orders" variant="outlined" startIcon={<ArrowBackIcon />}>
              Back
            </Button>
            {showSubmit ? (
              <Button variant="contained" startIcon={<SendOutlinedIcon />} onClick={() => setConfirmAction('submit')}>
                Mark as Ordered
              </Button>
            ) : null}
            {showReceive ? (
              <Button
                variant="contained"
                color="success"
                startIcon={<MoveToInboxOutlinedIcon />}
                onClick={() => {
                  setReceiveError(null);
                  setReceiveOpen(true);
                }}
              >
                Receive Stock
              </Button>
            ) : null}
            {showCancel ? (
              <Button
                variant="outlined"
                color="error"
                startIcon={<CancelOutlinedIcon />}
                onClick={() => setConfirmAction('cancel')}
              >
                Cancel PO
              </Button>
            ) : null}
          </Stack>
        }
      />

      <Paper sx={{ p: { xs: 2.5, sm: 4 } }}>
        <Stack direction={{ xs: 'column', sm: 'row' }} justifyContent="space-between" spacing={2} sx={{ mb: 3 }}>
          <Box>
            <Typography variant="caption" color="text.secondary" textTransform="uppercase" fontWeight={600}>
              Supplier
            </Typography>
            <Typography variant="h6" fontWeight={700}>
              {po.supplierName}
            </Typography>
          </Box>
          <Box sx={{ textAlign: { sm: 'right' } }}>
            <Typography variant="h6" sx={{ fontFamily: MONO_FONT_FAMILY }}>
              {po.poNumber}
            </Typography>
            <Box sx={{ mt: 0.5 }}>
              <PurchaseOrderStatusChip status={po.status} />
            </Box>
          </Box>
        </Stack>

        <Divider sx={{ mb: 3 }} />

        <Grid2 container spacing={2} sx={{ mb: 3 }}>
          <Grid2 size={{ xs: 12, sm: 4 }}>
            <Typography variant="caption" color="text.secondary" textTransform="uppercase" fontWeight={600}>
              Expected Delivery
            </Typography>
            <Typography variant="body1" sx={{ mt: 0.25 }}>
              {formatLocalDate(po.expectedDate)}
            </Typography>
          </Grid2>
          <Grid2 size={{ xs: 12, sm: 4 }}>
            <Typography variant="caption" color="text.secondary" textTransform="uppercase" fontWeight={600}>
              Last Updated
            </Typography>
            <Typography variant="body1" sx={{ mt: 0.25 }}>
              {formatDateTime(po.updatedAt)}
            </Typography>
          </Grid2>
          <Grid2 size={{ xs: 12, sm: 4 }}>
            <Typography variant="caption" color="text.secondary" textTransform="uppercase" fontWeight={600}>
              Received
            </Typography>
            <Typography variant="body1" sx={{ mt: 0.25 }}>
              {totalReceived} of {totalOrdered} units ({receivedPercent}%)
            </Typography>
            <LinearProgress
              variant="determinate"
              value={receivedPercent}
              color={receivedPercent >= 100 ? 'success' : 'primary'}
              sx={{ mt: 0.75, height: 6, borderRadius: 3 }}
              aria-label="Received progress"
            />
          </Grid2>
        </Grid2>

        <TableContainer sx={{ border: '1px solid', borderColor: 'divider', borderRadius: 1, mb: 3 }}>
          <Table size="small" aria-label="Purchase order line items">
            <TableHead>
              <TableRow>
                <TableCell>SKU</TableCell>
                <TableCell>Product</TableCell>
                {canViewAdminData ? <TableCell align="right">Unit Cost</TableCell> : null}
                <TableCell align="right">Ordered</TableCell>
                <TableCell align="right">Received</TableCell>
                <TableCell align="right">Remaining</TableCell>
                {canViewAdminData ? <TableCell align="right">Line Total</TableCell> : null}
              </TableRow>
            </TableHead>
            <TableBody>
              {po.items.map((item) => (
                <TableRow key={item.id}>
                  <TableCell sx={{ fontFamily: MONO_FONT_FAMILY }}>{item.sku}</TableCell>
                  <TableCell>{item.productName}</TableCell>
                  {canViewAdminData ? (
                    <TableCell align="right" sx={{ fontVariantNumeric: 'tabular-nums' }}>
                      {formatCurrency(item.unitCost)}
                    </TableCell>
                  ) : null}
                  <TableCell align="right" sx={{ fontVariantNumeric: 'tabular-nums' }}>
                    {item.quantityOrdered}
                  </TableCell>
                  <TableCell align="right" sx={{ fontVariantNumeric: 'tabular-nums' }}>
                    {item.quantityReceived}
                  </TableCell>
                  <TableCell
                    align="right"
                    sx={{
                      fontVariantNumeric: 'tabular-nums',
                      color: item.remainingQuantity > 0 ? 'warning.main' : 'text.secondary',
                    }}
                  >
                    {item.remainingQuantity}
                  </TableCell>
                  {canViewAdminData ? (
                    <TableCell align="right" sx={{ fontVariantNumeric: 'tabular-nums', fontWeight: 600 }}>
                      {formatCurrency(item.lineTotal)}
                    </TableCell>
                  ) : null}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>

        <Grid2 container spacing={2} justifyContent="space-between" alignItems="flex-end">
          <Grid2 size={{ xs: 12, sm: 6 }}>
            {po.notes ? (
              <Box sx={{ p: 1.5, bgcolor: '#F8FAFC', borderRadius: 1, border: '1px solid #E2E8F0' }}>
                <Typography variant="caption" color="text.secondary" fontWeight={600}>
                  Notes
                </Typography>
                <Typography variant="body2" sx={{ mt: 0.25 }}>
                  {po.notes}
                </Typography>
              </Box>
            ) : null}
          </Grid2>
          {canViewAdminData ? (
            <Grid2 size={{ xs: 12, sm: 5, md: 4 }}>
              <Stack direction="row" justifyContent="space-between">
                <Typography variant="subtitle1" fontWeight={700}>
                  Total Cost
                </Typography>
                <Typography variant="subtitle1" fontWeight={700} sx={{ fontVariantNumeric: 'tabular-nums' }}>
                  {formatCurrency(po.totalCost)}
                </Typography>
              </Stack>
            </Grid2>
          ) : null}
        </Grid2>
      </Paper>

      <ConfirmDialog
        open={confirmAction === 'submit'}
        title="Mark as Ordered"
        message={`Mark ${po.poNumber} as ORDERED? Line items can no longer be changed once the order is placed with ${po.supplierName}.`}
        confirmLabel="Mark as Ordered"
        confirmColor="primary"
        loading={submitMutation.isPending}
        onCancel={() => setConfirmAction(null)}
        onConfirm={() => submitMutation.mutate()}
      />

      <ConfirmDialog
        open={confirmAction === 'cancel'}
        title="Cancel Purchase Order"
        message={`Cancel ${po.poNumber}? This cannot be undone.`}
        confirmLabel="Cancel PO"
        confirmColor="error"
        loading={cancelMutation.isPending}
        onCancel={() => setConfirmAction(null)}
        onConfirm={() => cancelMutation.mutate()}
      />

      <ReceiveStockDialog
        open={receiveOpen}
        poNumber={po.poNumber}
        items={po.items}
        loading={receiveMutation.isPending}
        errorMessage={receiveError}
        onCancel={() => setReceiveOpen(false)}
        onSubmit={(items) => receiveMutation.mutate(items)}
      />
    </Box>
  );
}
