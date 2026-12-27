import { useMemo, useRef, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { isAxiosError } from 'axios';
import { ordersApi } from '../api/ordersApi';
import { productsApi } from '../api/productsApi';
import { isServerUnreachable, ServerUnavailableError } from '../api/serverStatus';
import type { CreateOrderRequest, OrderResponse, ProductResponse } from '../api/types';
import { totalsOf, withOneMore } from '../utils/basket';
import { extractErrorMessage } from '../utils/errorUtils';
import { newIdempotencyKey } from '../utils/idempotency';
import { forgetOpenOrder, isSameOrder, keepOpenOrder, loadOpenOrder, type CartItem, type OpenOrder } from '../utils/openOrder';
import { useAuth } from './useAuth';
import { ORDER_KEYS, useRefresh } from './useRefresh';
import { useToast } from './useToast';

/** A big basket must not flood the small server with requests. */
const LOOKUPS_AT_ONCE = 5;

/**
 * The basket and everything that can happen to an order until the server has answered.
 * `loadShown` loads the products on the page again, so that only the others need a request of their own.
 */
export function useNewOrder(loadShown: () => Promise<ProductResponse[]>) {
  const refresh = useRefresh();
  const { showError } = useToast();
  const userId = useAuth().user?.id;

  // The last order, while nobody knows whether it was saved. It survives a reload and a look at Orders.
  const [unanswered, setUnanswered] = useState<OpenOrder | null>(() => loadOpenOrder(userId));
  const [asksForSecond, setAsksForSecond] = useState(false);
  const [placed, setPlaced] = useState<OrderResponse | null>(null);

  const [basket, setBasket] = useState<CartItem[]>(unanswered?.form.cart ?? []);
  const [customerId, setCustomerId] = useState(unanswered?.form.customerId ?? '');
  const [discountInput, setDiscountInput] = useState(unanswered?.form.discountInput ?? '0');
  // Browsers give '' for text they cannot read, such as "10e". It must not count as no discount.
  const [discountUnreadable, setDiscountUnreadable] = useState(false);
  const [notes, setNotes] = useState(unanswered?.form.notes ?? '');
  const [submitError, setSubmitError] = useState<string | null>(null);

  // One key per order attempt. Retrying the same basket (double click, timeout, network error) reuses
  // the key so the server returns the first order; changing the basket starts a new attempt. While the first
  // one may exist, that needs a confirmation (BUG-010).
  const attemptRef = useRef<{ order: OpenOrder; mayExist: boolean } | null>(
    unanswered && { order: unanswered, mayExist: true },
  );
  // Known at once, while the button is only disabled with the next drawing. A double click is faster.
  const submittingRef = useRef(false);
  const submissionsRef = useRef(0);

  const totals = useMemo(() => totalsOf(basket, discountInput, discountUnreadable), [basket, discountInput, discountUnreadable]);

  const fillForm = (form: OpenOrder['form']) => {
    setSubmitError(null);
    setBasket(form.cart);
    setCustomerId(form.customerId);
    setDiscountInput(form.discountInput);
    setDiscountUnreadable(false);
    setNotes(form.notes);
  };
  const emptyForm = () => fillForm({ cart: [], customerId: '', discountInput: '0', notes: '' });

  /** Someone else may have bought the stock. The limits change, the typed quantities do not. */
  const refreshLimits = async (productIds: number[]) => {
    const submission = submissionsRef.current;
    const latest = new Map((await loadShown()).map((product) => [product.id, product]));
    const hidden = productIds.filter((id) => !latest.has(id));
    for (let i = 0; i < hidden.length; i += LOOKUPS_AT_ONCE) {
      const answers = await Promise.allSettled(hidden.slice(i, i + LOOKUPS_AT_ONCE).map((id) => productsApi.get(id)));
      for (const answer of answers) {
        if (answer.status === 'fulfilled') latest.set(answer.value.id, answer.value);
      }
    }
    // A newer order may have taken this stock itself. Its lower limit would block the repeat of that order.
    if (submission !== submissionsRef.current) return;
    setBasket((current) =>
      current.map((item) => {
        const product = latest.get(item.productId);
        return product ? { ...item, active: product.active, maxStock: product.active ? product.quantity : 0 } : item;
      }),
    );
  };

  const send = useMutation({
    mutationFn: (order: OpenOrder) => ordersApi.create(order.payload, order.key),
    onSuccess: (created, order) => {
      attemptRef.current = null;
      setUnanswered(null);
      forgetOpenOrder(order.key);
      emptyForm();
      setPlaced(created);
      refresh(...ORDER_KEYS);
    },
    onError: (error, order) => {
      const message = extractErrorMessage(error, 'The order was not placed');
      const status = isAxiosError(error) ? error.response?.status : undefined;
      const attempt = attemptRef.current;
      // Without an answer, or after a failure inside the server, the order may exist. A refusal is clear.
      const unclear = !(error instanceof ServerUnavailableError) && (isServerUnreachable(error) || (status ?? 0) >= 500);
      if (unclear && attempt) {
        attempt.mayExist = true;
        setUnanswered(order);
      }
      // A refused repeat says nothing about the first request, which can still arrive.
      if (!attempt?.mayExist) forgetOpenOrder(order.key);
      // 409 is too little stock, 400 a product that is no longer sold. After a lost answer the order may exist,
      // and lower stock would block its repeat.
      if ((status === 400 || status === 409) && !attempt?.mayExist) {
        void refreshLimits(order.payload.items.map((item) => item.productId));
      }
      // The notice in the basket says what to do. A second, different advice would only confuse.
      setSubmitError(isServerUnreachable(error) ? null : message);
      if (isServerUnreachable(error)) {
        showError('The server did not answer. Your order may have been saved.');
      } else if (status === 401 && attempt?.mayExist) {
        // The session is over, and the notice with it. This is the last chance to say it.
        showError('You were signed out. Your last order may have been saved. Check Orders first.');
      } else {
        showError(message);
      }
    },
    onSettled: () => {
      submittingRef.current = false;
    },
  });

  const payload: CreateOrderRequest = {
    customerId: customerId ? Number(customerId) : null,
    items: basket.map((item) => ({ productId: item.productId, quantity: Number(item.typedQuantity) })),
    discount: totals.discount,
    notes: notes.trim() || undefined,
  };
  const wouldBeSecond = unanswered !== null && !isSameOrder(payload, unanswered.payload);
  const canPlace = basket.length > 0 && !totals.incomplete && !totals.discountError && !send.isPending;

  const place = (secondConfirmed = false) => {
    if (submittingRef.current || !canPlace) return;
    if (wouldBeSecond && !secondConfirmed) {
      setAsksForSecond(true);
      return;
    }
    setAsksForSecond(false);
    setSubmitError(null);
    let attempt = attemptRef.current;
    if (!attempt || !isSameOrder(payload, attempt.order.payload)) {
      const form = { cart: basket, customerId, discountInput, notes };
      attempt = { order: { key: newIdempotencyKey(), userId, payload, form }, mayExist: false };
      attemptRef.current = attempt;
      setUnanswered(null);
    }
    // Before the answer, because the page may be reloaded or left while the server is working.
    keepOpenOrder(attempt.order);
    submittingRef.current = true;
    submissionsRef.current += 1;
    send.mutate(attempt.order);
  };

  return {
    basket,
    totals,
    customerId,
    setCustomerId,
    discountInput,
    setDiscount: setDiscountInput,
    setDiscountUnreadable,
    notes,
    setNotes,
    submitError,
    canPlace,
    isPlacing: send.isPending,
    place,
    /** The order that was just placed, until the next one is started. */
    placed,
    setPlaced,
    unanswered,
    wouldBeSecond,
    asksForSecond,
    dropSecond: () => setAsksForSecond(false),
    restoreUnanswered: () => unanswered && fillForm(unanswered.form),
    startOver: () => {
      attemptRef.current = null;
      setUnanswered(null);
      forgetOpenOrder();
      emptyForm();
    },
    add: (product: ProductResponse) => {
      if (product.quantity <= 0) return;
      setSubmitError(null);
      setPlaced(null);
      setBasket((current) => withOneMore(current, product));
    },
    change: (productId: number, change: (item: CartItem) => CartItem) => {
      setSubmitError(null);
      setBasket((current) => current.map((item) => (item.productId === productId ? change(item) : item)));
    },
    remove: (productId: number) => {
      setSubmitError(null);
      setBasket((current) => current.filter((item) => item.productId !== productId));
    },
  };
}

export type NewOrder = ReturnType<typeof useNewOrder>;
