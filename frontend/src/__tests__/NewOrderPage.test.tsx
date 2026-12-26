import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { categoriesApi } from '../api/categoriesApi';
import { customersApi } from '../api/customersApi';
import { ordersApi } from '../api/ordersApi';
import { productsApi } from '../api/productsApi';
import type { OrderResponse } from '../api/types';
import { AuthContext, type AuthContextValue } from '../context/auth-context';
import { ToastProvider } from '../context/ToastContext';
import { NewOrderPage } from '../pages/NewOrderPage';

vi.mock('../api/categoriesApi', () => ({
  categoriesApi: { list: vi.fn() },
}));

vi.mock('../api/productsApi', () => ({
  productsApi: { list: vi.fn() },
}));

vi.mock('../api/customersApi', () => ({
  customersApi: { list: vi.fn(), create: vi.fn() },
}));

vi.mock('../api/ordersApi', () => ({
  ordersApi: { create: vi.fn() },
}));

function Address() {
  return <span>Address: {useLocation().pathname}</span>;
}

function renderNewOrder() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  const authValue: AuthContextValue = {
    user: { id: 1, fullName: 'Staff User', email: 'staff@inventory.local', role: 'ROLE_EMPLOYEE' },
    token: 'mock-jwt',
    isAuthenticated: true,
    isLoading: false,
    login: vi.fn().mockResolvedValue(undefined),
    loginAsDemo: vi.fn().mockResolvedValue(undefined),
    logout: vi.fn(),
    hasRole: (roles) => roles.includes('ROLE_EMPLOYEE'),
  };

  return render(
    <QueryClientProvider client={queryClient}>
      <AuthContext.Provider value={authValue}>
        <ToastProvider>
          <MemoryRouter>
            <NewOrderPage />
            <Address />
          </MemoryRouter>
        </ToastProvider>
      </AuthContext.Provider>
    </QueryClientProvider>,
  );
}

describe('NewOrderPage', () => {
  beforeEach(() => {
    sessionStorage.clear();
    vi.mocked(categoriesApi.list).mockResolvedValue({
      content: [],
      page: 0,
      size: 100,
      totalElements: 0,
      totalPages: 0,
    });
    vi.mocked(customersApi.list).mockResolvedValue({
      content: [],
      page: 0,
      size: 100,
      totalElements: 0,
      totalPages: 0,
    });
    vi.mocked(productsApi.list).mockResolvedValue({
      content: [
        {
          id: 5,
          sku: 'HUB-005',
          name: 'USB-C Dock',
          description: null,
          categoryId: 1,
          categoryName: 'Accessories',
          supplierId: null,
          supplierName: null,
          unitPrice: 50,
          costPrice: 25,
          quantity: 2,
          reorderLevel: 5,
          lowStock: true,
          active: true,
          version: 0,
          createdAt: '',
          updatedAt: '',
        },
      ],
      page: 0,
      size: 12,
      totalElements: 1,
      totalPages: 1,
    });
  });

  it('clamps quantity to available stock and keeps cart intact when order submission fails', async () => {
    const user = userEvent.setup();
    vi.mocked(ordersApi.create).mockRejectedValue({
      isAxiosError: true,
      response: { data: { message: 'Insufficient stock for product USB-C Dock (available: 1, requested: 2)' } },
    });

    renderNewOrder();

    const addButton = await screen.findByRole('button', { name: 'Add' });
    await user.click(addButton);

    const increaseBtn = screen.getByRole('button', { name: 'Increase quantity for USB-C Dock' });
    await user.click(increaseBtn);

    expect(increaseBtn).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Max in cart' })).toBeDisabled();

    await user.click(screen.getByRole('button', { name: 'Place Order' }));

    await waitFor(() => {
      expect(ordersApi.create).toHaveBeenCalledTimes(1);
      expect(vi.mocked(ordersApi.create).mock.calls[0][0]).toEqual({
        customerId: null,
        items: [{ productId: 5, quantity: 2 }],
        discount: 0,
        notes: undefined,
      });
    });

    const alerts = await screen.findAllByText(
      'Insufficient stock for product USB-C Dock (available: 1, requested: 2)',
    );
    expect(alerts.length).toBeGreaterThanOrEqual(1);
    // Cart still holds the item after error so the user can adjust qty
    expect(screen.getByRole('button', { name: 'Decrease quantity for USB-C Dock' })).toBeInTheDocument();
  });

  it('reads an empty discount as no discount, but refuses text the browser cannot read', async () => {
    const user = userEvent.setup();
    vi.mocked(ordersApi.create).mockReset();
    renderNewOrder();
    await user.click(await screen.findByRole('button', { name: 'Add' }));
    const discount = screen.getByLabelText('Discount (₹)');

    // Browsers give '' for text such as "10e", although it is still visible in the field.
    Object.defineProperty(discount, 'validity', { configurable: true, value: { badInput: true } });
    fireEvent.input(discount, { target: { value: '' } });
    expect(discount).toBeInvalid();
    expect(screen.getByRole('button', { name: 'Place Order' })).toBeDisabled();

    Object.defineProperty(discount, 'validity', { value: { badInput: false } });
    fireEvent.input(discount, { target: { value: '0.005' } });
    expect(screen.getByText('Max 2 decimals')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Place Order' })).toBeDisabled();

    fireEvent.input(discount, { target: { value: '' } });
    await user.click(screen.getByRole('button', { name: 'Place Order' }));
    await waitFor(() => expect(ordersApi.create).toHaveBeenCalledTimes(1));
    expect(vi.mocked(ordersApi.create).mock.calls[0][0].discount).toBe(0);
  });

  // The value counts, not the way it is written. The subtotal is 50.
  it.each([
    ['0', 0],
    ['0.00', 0],
    ['0.01', 0.01],
    ['0.29', 0.29],
    ['49.99', 49.99],
    ['50', 50],
    ['1e-2', 0.01],
    ['1e1', 10],
    ['1.234e1', 12.34],
    ['5.000', 5],
    ['1.230', 1.23],
  ])('sends the discount %s as %d', async (typed, sent) => {
    const user = userEvent.setup();
    vi.mocked(ordersApi.create).mockReset();
    renderNewOrder();
    await user.click(await screen.findByRole('button', { name: 'Add' }));
    fireEvent.input(screen.getByLabelText('Discount (₹)'), { target: { value: typed } });

    await user.click(screen.getByRole('button', { name: 'Place Order' }));
    await waitFor(() => expect(ordersApi.create).toHaveBeenCalledTimes(1));
    expect(vi.mocked(ordersApi.create).mock.calls[0][0].discount).toBe(sent);
  });

  it.each([
    ['0.001', 'Max 2 decimals'],
    ['1.234', 'Max 2 decimals'],
    ['1e-3', 'Max 2 decimals'],
    ['1e-7', 'Max 2 decimals'],
    ['1.2345e1', 'Max 2 decimals'],
    ['-0.01', /^Discount must be between/],
    ['-1', /^Discount must be between/],
    ['50.01', /^Discount must be between/],
    ['1e2', /^Discount must be between/],
    ['1e21', /^Discount must be between/],
    ['99999999999', /^Discount must be between/],
  ])('refuses the discount %s', async (typed, message) => {
    const user = userEvent.setup();
    renderNewOrder();
    await user.click(await screen.findByRole('button', { name: 'Add' }));
    const discount = screen.getByLabelText('Discount (₹)');
    fireEvent.input(discount, { target: { value: typed } });

    expect(discount).toBeInvalid();
    expect(screen.getByText(message)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Place Order' })).toBeDisabled();
  });

  it('reuses the Idempotency-Key when the same cart is retried and makes a new one when the cart changes', async () => {
    const user = userEvent.setup();
    vi.mocked(ordersApi.create).mockClear();
    vi.mocked(ordersApi.create).mockRejectedValue({
      isAxiosError: true,
      response: { data: { message: 'Network timeout' } },
    });

    renderNewOrder();

    await user.click(await screen.findByRole('button', { name: 'Add' }));
    await user.click(screen.getByRole('button', { name: 'Increase quantity for USB-C Dock' }));

    await user.click(screen.getByRole('button', { name: 'Place Order' }));
    await waitFor(() => expect(ordersApi.create).toHaveBeenCalledTimes(1));
    await user.click(screen.getByRole('button', { name: 'Place Order' }));
    await waitFor(() => expect(ordersApi.create).toHaveBeenCalledTimes(2));

    const calls = vi.mocked(ordersApi.create).mock.calls;
    const firstKey = calls[0][1];
    expect(firstKey).toEqual(expect.any(String));
    expect(firstKey).not.toHaveLength(0);
    expect(calls[1][1]).toBe(firstKey);

    // Changing the cart is a different order, so it must not reuse the old key.
    await user.click(screen.getByRole('button', { name: 'Decrease quantity for USB-C Dock' }));
    await user.click(screen.getByRole('button', { name: 'Place Order' }));
    await waitFor(() => expect(ordersApi.create).toHaveBeenCalledTimes(3));
    expect(vi.mocked(ordersApi.create).mock.calls[2][1]).not.toBe(firstKey);
  });

  it('opens the saved order when the repeat after a lost answer succeeds, and starts the next order with a new key', async () => {
    const user = userEvent.setup();
    vi.mocked(ordersApi.create).mockReset();
    // The first answer is lost. The API then returns the order that the first request saved (BUG-007).
    vi.mocked(ordersApi.create).mockRejectedValueOnce({ isAxiosError: true, message: 'Network Error' });
    vi.mocked(ordersApi.create).mockResolvedValue({ id: 41, orderNumber: 'ORD-20261226-0041' } as OrderResponse);

    renderNewOrder();
    await user.click(await screen.findByRole('button', { name: 'Add' }));
    await user.click(screen.getByRole('button', { name: 'Place Order' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Place Order' })).toBeEnabled());
    expect(screen.queryByText('Address: /orders/41')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Place Order' }));
    expect(await screen.findByText('Order ORD-20261226-0041 created')).toBeInTheDocument();
    expect(await screen.findByText('Address: /orders/41')).toBeInTheDocument();

    // The page stays open only in this test. The same cart sent again must be a new order.
    await user.click(screen.getByRole('button', { name: 'Place Order' }));
    await waitFor(() => expect(ordersApi.create).toHaveBeenCalledTimes(3));
    const keys = vi.mocked(ordersApi.create).mock.calls.map((call) => call[1]);
    expect(keys[1]).toBe(keys[0]);
    expect(keys[2]).not.toBe(keys[0]);
  });
});
