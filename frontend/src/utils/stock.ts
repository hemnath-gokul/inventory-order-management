import type { StatusName } from '../components/StatusLabel';

/** The same rule as on the server: at the reorder level, the stock is low. */
export function stockStatus(quantity: number, reorderLevel: number): StatusName {
  if (quantity <= 0) return 'OUT_OF_STOCK';
  return quantity <= reorderLevel ? 'LOW_STOCK' : 'IN_STOCK';
}
