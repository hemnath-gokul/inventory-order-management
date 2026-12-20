import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ordersApi } from '../api/ordersApi';
import type { OrderResponse, OrderStatus } from '../api/types';
import { AuthContext, type AuthContextValue } from '../context/auth-context';
import { ToastProvider } from '../context/ToastContext';
import { OrderDetailPage } from '../pages/OrderDetailPage';

vi.mock('../api/ordersApi', () => ({
  ordersApi: {
    getById: vi.fn(),
    complete: vi.fn(),
    cancel: vi.fn(),
  },
}));

function buildOrder(status: OrderStatus, overrides: Partial<OrderResponse> = {}): OrderResponse {
  return {
    id: 42,
    orderNumber: 'ORD-20261211-0042',
    customerId: 7,
    customerName: 'Acme Retail',
    status,
    subtotal: 150,
    discount: 10,
    tax: 14,
    total: 154,
    notes: 'Deliver to loading dock B',
    createdById: 1,
    createdByEmail: 'staff@inventory.local',
    items: [
      {
        id: 1,
        productId: 5,
        productNameSnapshot: 'USB-C Dock',
        skuSnapshot: 'HUB-005',
        unitPrice: 50,
        quantity: 2,
        lineTotal: 100,
      },
      {
        id: 2,
        productId: 9,
        productNameSnapshot: 'HDMI Cable',
        skuSnapshot: 'CAB-009',
        unitPrice: 25,
        quantity: 2,
        lineTotal: 50,
      },
    ],
    createdAt: '2026-12-11T10:00:00Z',
    updatedAt: '2026-12-11T10:05:00Z',
    ...overrides,
  };
}

function renderOrderDetail(path = '/orders/42') {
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
          <MemoryRouter initialEntries={[path]}>
            <Routes>
              <Route path="/orders/:id" element={<OrderDetailPage />} />
            </Routes>
          </MemoryRouter>
        </ToastProvider>
      </AuthContext.Provider>
    </QueryClientProvider>,
  );
}

describe('OrderDetailPage', () => {
  beforeEach(() => {
    vi.mocked(ordersApi.getById).mockReset();
    vi.mocked(ordersApi.complete).mockReset();
    vi.mocked(ordersApi.cancel).mockReset();
  });

  it('loads the order from the route id and renders line items, customer, notes, and totals', async () => {
    vi.mocked(ordersApi.getById).mockResolvedValue(buildOrder('COMPLETED'));

    renderOrderDetail();

    expect(await screen.findByRole('heading', { name: 'Order ORD-20261211-0042' })).toBeInTheDocument();
    expect(ordersApi.getById).toHaveBeenCalledWith(42);

    const itemsTable = screen.getByRole('table', { name: 'Order line items' });
    expect(within(itemsTable).getByText('HUB-005')).toBeInTheDocument();
    expect(within(itemsTable).getByText('USB-C Dock')).toBeInTheDocument();
    expect(within(itemsTable).getByText('HDMI Cable')).toBeInTheDocument();
    expect(within(itemsTable).getByText('₹100.00')).toBeInTheDocument();

    expect(screen.getByText('Acme Retail')).toBeInTheDocument();
    expect(screen.getByText('Deliver to loading dock B')).toBeInTheDocument();
    expect(screen.getByText('₹150.00')).toBeInTheDocument();
    expect(screen.getByText('−₹10.00')).toBeInTheDocument();
    expect(screen.getByText('₹14.00')).toBeInTheDocument();
    expect(screen.getByText('₹154.00')).toBeInTheDocument();
    expect(screen.getByText('Completed')).toBeInTheDocument();
  });

  it('falls back to "Walk-in Customer" when the order has no customer', async () => {
    vi.mocked(ordersApi.getById).mockResolvedValue(
      buildOrder('COMPLETED', { customerId: null, customerName: null, notes: null }),
    );

    renderOrderDetail();

    expect(await screen.findByText('Walk-in Customer')).toBeInTheDocument();
    expect(screen.queryByText('Notes')).not.toBeInTheDocument();
  });

  it('hides Complete and Cancel actions for orders that are no longer pending', async () => {
    vi.mocked(ordersApi.getById).mockResolvedValue(buildOrder('CANCELLED'));

    renderOrderDetail();

    expect(await screen.findByText('Cancelled')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Print Invoice' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Complete' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Cancel Order' })).not.toBeInTheDocument();
  });

  it('completes a pending order after confirmation and shows a success toast', async () => {
    const user = userEvent.setup();
    vi.mocked(ordersApi.getById).mockResolvedValue(buildOrder('PENDING'));
    vi.mocked(ordersApi.complete).mockResolvedValue(buildOrder('COMPLETED'));

    renderOrderDetail();

    await user.click(await screen.findByRole('button', { name: 'Complete' }));

    const dialog = await screen.findByRole('dialog', { name: 'Complete Order' });
    await user.click(within(dialog).getByRole('button', { name: 'Complete Order' }));

    await waitFor(() => expect(ordersApi.complete).toHaveBeenCalledWith(42));
    expect(await screen.findByText('Order ORD-20261211-0042 marked as COMPLETED')).toBeInTheDocument();
  });

  it('cancels a pending order after confirmation and mentions restored stock', async () => {
    const user = userEvent.setup();
    vi.mocked(ordersApi.getById).mockResolvedValue(buildOrder('PENDING'));
    vi.mocked(ordersApi.cancel).mockResolvedValue(buildOrder('CANCELLED'));

    renderOrderDetail();

    await user.click(await screen.findByRole('button', { name: 'Cancel Order' }));

    const dialog = await screen.findByRole('dialog', { name: 'Cancel Order' });
    expect(within(dialog).getByText(/all 2 line item\(s\) will be restored/)).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Cancel Order' }));

    await waitFor(() => expect(ordersApi.cancel).toHaveBeenCalledWith(42));
    expect(
      await screen.findByText('Order ORD-20261211-0042 cancelled and stock restored'),
    ).toBeInTheDocument();
  });

  it('does not call the API when the confirmation dialog is dismissed', async () => {
    const user = userEvent.setup();
    vi.mocked(ordersApi.getById).mockResolvedValue(buildOrder('PENDING'));

    renderOrderDetail();

    await user.click(await screen.findByRole('button', { name: 'Complete' }));
    const dialog = await screen.findByRole('dialog', { name: 'Complete Order' });
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(ordersApi.complete).not.toHaveBeenCalled();
  });

  it('shows the API error message when completing fails', async () => {
    const user = userEvent.setup();
    vi.mocked(ordersApi.getById).mockResolvedValue(buildOrder('PENDING'));
    vi.mocked(ordersApi.complete).mockRejectedValue(new Error('Insufficient stock for HUB-005'));

    renderOrderDetail();

    await user.click(await screen.findByRole('button', { name: 'Complete' }));
    const dialog = await screen.findByRole('dialog', { name: 'Complete Order' });
    await user.click(within(dialog).getByRole('button', { name: 'Complete Order' }));

    expect(await screen.findByText('Insufficient stock for HUB-005')).toBeInTheDocument();
  });

  it('renders an error state with a way back when the order cannot be loaded', async () => {
    vi.mocked(ordersApi.getById).mockRejectedValue(new Error('Order not found with id 42'));

    renderOrderDetail();

    expect(await screen.findByText('Order not found with id 42')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to Orders' })).toHaveAttribute('href', '/orders');
    expect(screen.getByRole('button', { name: 'Try Again' })).toBeInTheDocument();
  });

  it('does not request an order when the route id is invalid', async () => {
    renderOrderDetail('/orders/not-a-number');

    expect(await screen.findByText('Order not found')).toBeInTheDocument();
    expect(ordersApi.getById).not.toHaveBeenCalled();
  });
});
