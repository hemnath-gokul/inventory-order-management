import type { CreateOrderRequest } from '../api/types';

export interface CartItem {
  productId: number;
  sku: string;
  name: string;
  unitPrice: number;
  maxStock: number;
  /** False when the product was taken out of the catalog while it was in the cart. */
  active: boolean;
  /** Exactly what stands in the field. It may be empty or wrong while someone is typing. */
  typedQuantity: string;
  /** Browsers give '' for text they cannot read, such as "2e". That is not the same as empty. */
  unreadable: boolean;
}

/** An order that was sent, for as long as nobody knows whether it was saved (BUG-010). */
export interface OpenOrder {
  /** The Idempotency-Key. Sending the same payload with it again never creates a second order. */
  key: string;
  userId?: number;
  payload: CreateOrderRequest;
  /** The fields of the page, to show the order again. */
  form: { cart: CartItem[]; customerId: string; discountInput: string; notes: string };
}

// Kept in the tab like the session itself. App.tsx removes it when the session ends.
const STORAGE_KEY = 'stockledger_open_order';

export function keepOpenOrder(order: OpenOrder) {
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(order));
  } catch {
    // Without storage the page still remembers the order until it is left.
  }
}

/** True while nobody knows whether the last order was saved. */
export function hasOpenOrder(): boolean {
  return read() !== null;
}

/** Without a key it forgets any order. With one it leaves a newer order alone. */
export function forgetOpenOrder(key?: string) {
  try {
    if (key === undefined || read()?.key === key) {
      sessionStorage.removeItem(STORAGE_KEY);
    }
  } catch {
    // Nothing was kept.
  }
}

/** The open order of this user. One of somebody else, or one that cannot be read, is removed. */
export function loadOpenOrder(userId: number | undefined): OpenOrder | null {
  const order = read();
  if (order?.key && order.payload?.items && order.form?.cart && userId !== undefined && order.userId === userId) {
    return order;
  }
  forgetOpenOrder();
  return null;
}

function read(): OpenOrder | null {
  try {
    return JSON.parse(sessionStorage.getItem(STORAGE_KEY) ?? 'null') as OpenOrder | null;
  } catch {
    return null;
  }
}

/** The server compares two requests in the same way: the order of the lines does not matter. */
export function isSameOrder(a: CreateOrderRequest, b: CreateOrderRequest): boolean {
  const content = ({ customerId, items, discount, notes }: CreateOrderRequest) =>
    JSON.stringify([
      customerId ?? null,
      discount ?? 0,
      notes ?? '',
      items.map((item) => [item.productId, item.quantity]).sort(([x], [y]) => x - y),
    ]);
  return content(a) === content(b);
}
