import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ordersApi } from '../api/ordersApi';
import type { OrderResponse, OrderStatus, RoleName } from '../api/types';
import { AuthContext, type AuthContextValue } from '../context/auth-context';
import { ToastProvider } from '../context/ToastContext';
import { OrdersPage } from '../pages/OrdersPage';

vi.mock('../api/ordersApi', () => ({
  ordersApi: {
    list: vi.fn(),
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

function Address() {
  const { pathname, search } = useLocation();
  return <output aria-label="Address">{pathname + search}</output>;
}

function renderOrders(path = '/orders/42', role: RoleName = 'ROLE_EMPLOYEE') {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  const authValue: AuthContextValue = {
    user: { id: 1, fullName: 'Staff User', email: 'staff@inventory.local', role },
    token: 'mock-jwt',
    isAuthenticated: true,
    isLoading: false,
    login: vi.fn().mockResolvedValue(undefined),
    loginAsDemo: vi.fn().mockResolvedValue(undefined),
    logout: vi.fn(),
    hasRole: (roles) => roles.includes(role),
  };

  return render(
    <QueryClientProvider client={queryClient}>
      <AuthContext.Provider value={authValue}>
        <ToastProvider>
          <MemoryRouter initialEntries={[path]}>
            <Routes>
              <Route path="/orders" element={<OrdersPage />}>
                <Route path=":id" element={null} />
              </Route>
            </Routes>
            <Address />
          </MemoryRouter>
        </ToastProvider>
      </AuthContext.Provider>
    </QueryClientProvider>,
  );
}

const panel = () => screen.findByRole('dialog', { name: /^ORD-/ });

describe('Orders', () => {
  beforeEach(() => {
    vi.mocked(ordersApi.getById).mockReset();
    vi.mocked(ordersApi.complete).mockReset();
    vi.mocked(ordersApi.cancel).mockReset();
    vi.mocked(ordersApi.list).mockReset().mockImplementation(async ({ status, size = 20 }) => ({
      content: size === 1 ? [] : [buildOrder(status ?? 'PENDING')],
      page: 0,
      size,
      totalElements: { PENDING: 2, COMPLETED: 58, CANCELLED: 3 }[status ?? 'PENDING'],
      totalPages: 1,
    }));
  });

  it('shows the numbers of each status and keeps the filter in the address', async () => {
    const user = userEvent.setup();
    renderOrders('/orders?search=acme');
    expect(await screen.findByRole('button', { name: 'All 63' })).toHaveAttribute('aria-pressed', 'true');
    await user.click(screen.getByRole('button', { name: 'Completed 58' }));
    expect(screen.getByLabelText('Address')).toHaveTextContent('/orders?search=acme&status=COMPLETED');
    await waitFor(() => expect(ordersApi.list).toHaveBeenLastCalledWith(expect.objectContaining({ search: 'acme', status: 'COMPLETED', size: 20, sort: 'createdAt,desc' })));
  });

  it('opens an order beside the list and comes back to the same place', async () => {
    const user = userEvent.setup();
    vi.mocked(ordersApi.getById).mockResolvedValue(buildOrder('PENDING'));
    renderOrders('/orders?status=PENDING&page=2');
    await user.click(await screen.findByRole('link', { name: 'ORD-20261211-0042' }));
    expect(screen.getByLabelText('Address')).toHaveTextContent('/orders/42?status=PENDING&page=2');
    await user.click(within(await panel()).getByRole('button', { name: 'Close' }));
    expect(screen.getByLabelText('Address')).toHaveTextContent(/^\/orders\?status=PENDING&page=2$/);
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('shows products, customer, note and amounts', async () => {
    vi.mocked(ordersApi.getById).mockResolvedValue(buildOrder('COMPLETED'));
    renderOrders();

    const order = within(await panel());
    expect(ordersApi.getById).toHaveBeenCalledWith(42);
    const products = within(order.getByRole('table', { name: 'Products of this order' }));
    for (const text of ['HUB-005', 'USB-C Dock', 'HDMI Cable', '₹100.00']) expect(products.getByText(text)).toBeInTheDocument();
    for (const text of [/^Acme Retail, /, 'Deliver to loading dock B', '₹150.00', '−₹10.00', '₹14.00', '₹154.00', 'Completed']) {
      expect(order.getByText(text)).toBeInTheDocument();
    }
  });

  it('says "Walk-in customer" when the order has no customer', async () => {
    vi.mocked(ordersApi.getById).mockResolvedValue(buildOrder('COMPLETED', { customerId: null, customerName: null, notes: null }));
    renderOrders();
    const order = within(await panel());
    expect(order.getByText(/^Walk-in customer, /)).toBeInTheDocument();
    expect(order.queryByText('Note')).not.toBeInTheDocument();
  });

  it('offers no change for an order that is no longer pending', async () => {
    vi.mocked(ordersApi.getById).mockResolvedValue(buildOrder('CANCELLED'));
    renderOrders();
    const order = within(await panel());
    expect(order.getByText('Cancelled')).toBeInTheDocument();
    expect(order.getByRole('button', { name: 'Print invoice' })).toBeInTheDocument();
    expect(order.queryByRole('button', { name: 'Complete order' })).not.toBeInTheDocument();
    expect(order.queryByRole('button', { name: 'Cancel order' })).not.toBeInTheDocument();
  });

  it('completes a pending order after a question', async () => {
    const user = userEvent.setup();
    vi.mocked(ordersApi.getById).mockResolvedValue(buildOrder('PENDING'));
    vi.mocked(ordersApi.complete).mockResolvedValue(buildOrder('COMPLETED'));
    renderOrders();
    await user.click(within(await panel()).getByRole('button', { name: 'Complete order' }));
    const question = await screen.findByRole('dialog', { name: 'Complete this order?' });
    await user.click(within(question).getByRole('button', { name: 'Complete the order' }));
    await waitFor(() => expect(ordersApi.complete).toHaveBeenCalledWith(42));
    expect(await screen.findByText('Order completed. ₹154.00 is now part of the sales.')).toBeInTheDocument();
  });

  it('cancels a pending order after a question that names the stock', async () => {
    const user = userEvent.setup();
    vi.mocked(ordersApi.getById).mockResolvedValue(buildOrder('PENDING'));
    vi.mocked(ordersApi.cancel).mockResolvedValue(buildOrder('CANCELLED'));
    renderOrders();
    await user.click(within(await panel()).getByRole('button', { name: 'Cancel order' }));
    const question = await screen.findByRole('dialog', { name: 'Cancel this order?' });
    expect(question).toHaveTextContent('The 2 products go back on the shelf.');
    await user.click(within(question).getByRole('button', { name: 'Cancel the order' }));
    await waitFor(() => expect(ordersApi.cancel).toHaveBeenCalledWith(42));
    expect(await screen.findByText('Order cancelled. The stock is back on the shelf.')).toBeInTheDocument();
  });

  it('changes nothing when the question is answered with no', async () => {
    const user = userEvent.setup();
    vi.mocked(ordersApi.getById).mockResolvedValue(buildOrder('PENDING'));
    renderOrders();
    await user.click(within(await panel()).getByRole('button', { name: 'Cancel order' }));
    const question = await screen.findByRole('dialog', { name: 'Cancel this order?' });
    await user.click(within(question).getByRole('button', { name: 'Keep the order' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Cancel this order?' })).not.toBeInTheDocument());
    expect(ordersApi.cancel).not.toHaveBeenCalled();
  });

  it('shows why an order could not be completed, and asks the server for its state again', async () => {
    const user = userEvent.setup();
    vi.mocked(ordersApi.getById).mockResolvedValue(buildOrder('PENDING'));
    vi.mocked(ordersApi.complete).mockRejectedValue(new Error('The order is cancelled already'));
    renderOrders();
    await user.click(within(await panel()).getByRole('button', { name: 'Complete order' }));
    const question = await screen.findByRole('dialog', { name: 'Complete this order?' });
    vi.mocked(ordersApi.getById).mockResolvedValue(buildOrder('CANCELLED'));
    await user.click(within(question).getByRole('button', { name: 'Complete the order' }));
    expect(await screen.findByText('The order is cancelled already')).toBeInTheDocument();
    await waitFor(async () => expect(within(await panel()).getByText('Cancelled')).toBeInTheDocument());
  });

  it('lets the demo look and print, but change nothing', async () => {
    const user = userEvent.setup();
    vi.mocked(ordersApi.getById).mockResolvedValue(buildOrder('PENDING'));
    renderOrders('/orders/42', 'ROLE_DEMO');
    const complete = within(await panel()).getByRole('button', { name: 'Complete order' });
    expect(complete).toHaveAttribute('aria-disabled', 'true');
    await user.click(complete);
    expect(screen.queryByRole('dialog', { name: 'Complete this order?' })).not.toBeInTheDocument();
  });

  it('says that an order did not load, and tries again', async () => {
    const user = userEvent.setup();
    vi.mocked(ordersApi.getById).mockRejectedValueOnce(new Error('Order not found with id 42')).mockResolvedValue(buildOrder('PENDING'));
    renderOrders();
    expect(await screen.findByText('Order not found with id 42')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await panel()).toBeInTheDocument();
  });

  it('asks for nothing when the address has no number', async () => {
    renderOrders('/orders/not-a-number');
    expect(await screen.findByText('There is no order with this address.')).toBeInTheDocument();
    expect(ordersApi.getById).not.toHaveBeenCalled();
  });
});
