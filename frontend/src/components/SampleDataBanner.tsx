import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Alert, Button } from '@mui/material';
import { demoDataApi } from '../api/demoDataApi';
import { useToast } from '../hooks/useToast';
import { extractErrorMessage } from '../utils/errorUtils';
import { ConfirmDialog } from './ConfirmDialog';

/** Admin-only prompt to fill an empty store with sample Indian data so the dashboard has something to show. */
export function SampleDataBanner() {
  const queryClient = useQueryClient();
  const { showSuccess, showError } = useToast();
  const [confirmOpen, setConfirmOpen] = useState(false);

  const statusQuery = useQuery({
    queryKey: ['demo-data', 'status'],
    queryFn: demoDataApi.getStatus,
    staleTime: 60_000,
  });

  const loadMutation = useMutation({
    mutationFn: demoDataApi.load,
    onSuccess: (summary) => {
      setConfirmOpen(false);
      showSuccess(
        `Sample data added: ${summary.products} products, ${summary.orders} orders and ${summary.purchaseOrders} purchase orders`,
      );
      queryClient.invalidateQueries();
    },
    onError: (err) => {
      setConfirmOpen(false);
      showError(extractErrorMessage(err));
      queryClient.invalidateQueries({ queryKey: ['demo-data'] });
    },
  });

  if (!statusQuery.data || statusQuery.data.loaded) {
    return null;
  }

  const busy = loadMutation.isPending || statusQuery.data.loading;

  return (
    <>
      <Alert
        severity="info"
        sx={{ mb: 2.5 }}
        action={
          <Button color="inherit" size="small" disabled={busy} onClick={() => setConfirmOpen(true)}>
            {busy ? 'Loading…' : 'Load sample data'}
          </Button>
        }
      >
        Want to see the dashboard in action? Load a sample Indian store with products in rupees, 90 days of
        orders and purchase orders.
      </Alert>
      <ConfirmDialog
        open={confirmOpen}
        title="Load sample data?"
        message="This adds 6 categories, 6 suppliers, 38 products, 16 customers, 180 orders and 9 purchase orders to this store. Your existing data is kept. It can only be loaded once and takes up to a minute."
        confirmLabel="Load sample data"
        confirmColor="primary"
        loading={loadMutation.isPending}
        onConfirm={() => loadMutation.mutate()}
        onCancel={() => setConfirmOpen(false)}
      />
    </>
  );
}
