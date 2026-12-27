import { useCallback } from 'react';
import { useQueryClient } from '@tanstack/react-query';

/** Asks again for everything that a change may have altered. Only what is on the screen is loaded at once. */
export function useRefresh() {
  const queryClient = useQueryClient();
  return useCallback(
    (...keys: string[]) => {
      for (const key of keys) void queryClient.invalidateQueries({ queryKey: [key] });
    },
    [queryClient],
  );
}

/** All answers that contain a stock number. */
export const STOCK_KEYS = ['inventory', 'inventory-movements', 'products', 'pos-products', 'notifications', 'dashboard', 'reports', 'reorder-suggestions'];

/** All answers that a new, completed or cancelled order changes. */
export const ORDER_KEYS = ['order', 'orders', ...STOCK_KEYS];
