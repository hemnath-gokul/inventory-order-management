import { useMutation } from '@tanstack/react-query';
import { ordersApi } from '../api/ordersApi';
import type { OrderResponse } from '../api/types';
import { extractErrorMessage } from '../utils/errorUtils';
import { formatCurrency } from '../utils/formatters';
import { ORDER_KEYS, useRefresh } from './useRefresh';
import { useToast } from './useToast';

/** Completes or cancels a waiting order. */
export function useOrderChange(onChanged?: (order: OrderResponse) => void, onSettled?: () => void) {
  const refresh = useRefresh();
  const { showSuccess, showError } = useToast();
  const change = useMutation({
    mutationFn: ({ id, to }: { id: number; to: 'complete' | 'cancel' }) => ordersApi[to](id),
    onSuccess: (order, { to }) => {
      showSuccess(
        to === 'complete'
          ? `Order completed. ${formatCurrency(order.total)} is now part of the sales.`
          : 'Order cancelled. The stock is back on the shelf.',
      );
      onChanged?.(order);
    },
    onError: (error) => showError(extractErrorMessage(error)),
    // After a refusal too: somebody else may have completed or cancelled it meanwhile.
    onSettled: () => {
      refresh(...ORDER_KEYS);
      onSettled?.();
    },
  });
  return {
    isPending: change.isPending,
    complete: (id: number) => change.mutate({ id, to: 'complete' }),
    cancel: (id: number) => change.mutate({ id, to: 'cancel' }),
  };
}
