import type { ProductResponse } from '../api/types';
import { formatInteger } from './formatters';
import type { CartItem } from './openOrder';

const TAX_RATE = 0.1;

/** What is wrong with the typed quantity, or null when it can be ordered. */
export function quantityError(item: CartItem): string | null {
  const quantity = Number(item.typedQuantity);
  if (!item.active) return 'No longer for sale';
  if (item.unreadable) return 'Enter a whole number';
  if (item.typedQuantity.trim() === '') return 'Enter a quantity';
  if (!Number.isInteger(quantity)) return 'Enter a whole number';
  if (quantity < 1) return 'Must be at least 1';
  if (quantity > item.maxStock) return item.maxStock > 0 ? `Only ${item.maxStock} in stock` : 'Out of stock';
  return null;
}

/** The quantity that counts: none while something else is typed. */
export const quantityOf = (item: CartItem) => (quantityError(item) ? 0 : Number(item.typedQuantity));

export const itemCount = (count: number) => `${formatInteger(count)} ${count === 1 ? 'item' : 'items'}`;

/** One more or one less, always inside the allowed range. An empty field counts as 0. */
export function stepQuantity(item: CartItem, step: 1 | -1): CartItem {
  const quantity = Number(item.typedQuantity);
  const next = step > 0 ? Math.floor(quantity) + 1 : Math.ceil(quantity) - 1;
  return { ...item, typedQuantity: String(Math.max(1, Math.min(item.maxStock, next))), unreadable: false };
}

export function withOneMore(basket: CartItem[], product: ProductResponse): CartItem[] {
  if (basket.some((item) => item.productId === product.id)) {
    return basket.map((item) =>
      item.productId === product.id ? stepQuantity({ ...item, active: true, maxStock: product.quantity }, 1) : item,
    );
  }
  return [
    ...basket,
    {
      productId: product.id,
      sku: product.sku,
      name: product.name,
      unitPrice: product.unitPrice,
      maxStock: product.quantity,
      active: true,
      typedQuantity: '1',
      unreadable: false,
    },
  ];
}

export interface Totals {
  items: number;
  /** A quantity is missing or wrong, so there is no total yet. */
  incomplete: boolean;
  subtotal: number;
  discount: number;
  discountError: 'decimals' | 'range' | null;
  tax: number;
  total: number;
}

/** Shown before the order is placed. The server calculates again and its result counts. */
export function totalsOf(basket: CartItem[], discountInput: string, discountUnreadable: boolean): Totals {
  const incomplete = basket.some((item) => quantityError(item) !== null);
  const items = basket.reduce((sum, item) => sum + quantityOf(item), 0);
  const subtotal = basket.reduce((sum, item) => sum + item.unitPrice * quantityOf(item), 0);
  const typed = discountInput.trim() === '' ? 0 : Number(discountInput);
  // Checks the number, not its text: 1e-3 has too many decimals, 5.000 does not.
  const tooPrecise = Number(typed.toFixed(2)) !== typed;
  const wrong = discountUnreadable || Number.isNaN(typed) || typed < 0 || (!incomplete && typed > subtotal);
  const discountError = tooPrecise ? 'decimals' : wrong ? 'range' : null;
  const discount = discountError ? 0 : typed;
  const taxable = Math.max(0, subtotal - discount);
  const tax = Math.round(taxable * TAX_RATE * 100) / 100;
  return { items, incomplete, subtotal, discount, discountError, tax, total: Math.round((taxable + tax) * 100) / 100 };
}
