import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ordersApi } from '../api/ordersApi';
import { demoDataApi } from '../api/demoDataApi';
import { reportsApi } from '../api/reportsApi';
import type { RoleName } from '../api/types';
import { AuthContext, type AuthContextValue } from '../context/auth-context';
import { ToastProvider } from '../context/ToastContext';
import { DashboardPage } from '../pages/DashboardPage';

vi.mock('../api/reportsApi', () => ({
  reportsApi: {
    getDashboardSummary: vi.fn(),
    getSalesReport: vi.fn(),
    getTopProducts: vi.fn(),
    getSalesByCategory: vi.fn(),
    getLowStock: vi.fn(),
  },
}));

vi.mock('../api/ordersApi', () => ({ ordersApi: { list: vi.fn() } }));

vi.mock('../api/demoDataApi', () => ({
  demoDataApi: {
    getStatus: vi.fn(),
    load: vi.fn(),
  },
}));

function renderDashboardForRole(role: RoleName) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  const authValue: AuthContextValue = {
    user: {
      id: 1,
      fullName: role === 'ROLE_ADMIN' ? 'Admin User' : 'Employee User',
      email: 'user@inventory.local',
      role,
    },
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
          <MemoryRouter>
            <DashboardPage />
          </MemoryRouter>
        </ToastProvider>
      </AuthContext.Provider>
    </QueryClientProvider>,
  );
}

describe('DashboardPage role-based metrics', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(reportsApi.getLowStock).mockResolvedValue({
      content: [],
      page: 0,
      size: 6,
      totalElements: 0,
      totalPages: 0,
    });
    vi.mocked(ordersApi.list).mockResolvedValue({ content: [], page: 0, size: 6, totalElements: 7, totalPages: 2 });
    vi.mocked(reportsApi.getSalesReport).mockResolvedValue([]);
    vi.mocked(reportsApi.getTopProducts).mockResolvedValue([]);
    vi.mocked(reportsApi.getSalesByCategory).mockResolvedValue([]);
    vi.mocked(demoDataApi.getStatus).mockResolvedValue({ loaded: true, loading: false });
  });

  it('hides the stock value, profit and sales chart from ROLE_EMPLOYEE, and never asks for them', async () => {
    vi.mocked(reportsApi.getDashboardSummary).mockResolvedValue({
      todaySales: 450,
      monthSales: 5200,
      ordersToday: 3,
      pendingOrders: 1,
      lowStockCount: 4,
      outOfStockCount: 1,
    });

    renderDashboardForRole('ROLE_EMPLOYEE');

    expect(await screen.findByText('₹450')).toBeInTheDocument();
    expect(screen.getByText('5 products need stock')).toBeInTheDocument();
    expect(screen.queryByText('Stock value at cost')).not.toBeInTheDocument();
    expect(screen.queryByText(/Profit/)).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Sales' })).not.toBeInTheDocument();
    expect(reportsApi.getSalesReport).not.toHaveBeenCalled();
    expect(reportsApi.getTopProducts).not.toHaveBeenCalled();
  });

  it('shows the stock value, profit and sales chart to ROLE_ADMIN', async () => {
    vi.mocked(reportsApi.getDashboardSummary).mockResolvedValue({
      todaySales: 450,
      monthSales: 5200,
      ordersToday: 3,
      pendingOrders: 1,
      lowStockCount: 4,
      outOfStockCount: 1,
      todayProfit: 180,
      monthProfit: 2100,
      totalInventoryValue: 18500,
    });

    renderDashboardForRole('ROLE_ADMIN');

    expect(await screen.findByText('₹18,500')).toBeInTheDocument();
    expect(screen.getByText('Stock value at cost')).toBeInTheDocument();
    expect(screen.getByText('Profit ₹180')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Sales' })).toBeInTheDocument();
    expect(await screen.findByText('21 orders by status')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: '1 pending order' })).toHaveAttribute('href', '/orders?status=PENDING');
    expect(reportsApi.getSalesReport).toHaveBeenCalledTimes(1);
  });

  it('offers admins a sample data load when it has not been loaded yet', async () => {
    vi.mocked(reportsApi.getDashboardSummary).mockResolvedValue({
      todaySales: 0,
      monthSales: 0,
      ordersToday: 0,
      pendingOrders: 0,
      lowStockCount: 0,
      outOfStockCount: 0,
      todayProfit: 0,
      monthProfit: 0,
      totalInventoryValue: 0,
    });
    vi.mocked(demoDataApi.getStatus).mockResolvedValue({ loaded: false, loading: false });
    vi.mocked(demoDataApi.load).mockResolvedValue({
      categories: 6,
      suppliers: 6,
      products: 38,
      customers: 16,
      orders: 180,
      purchaseOrders: 9,
    });

    renderDashboardForRole('ROLE_ADMIN');

    await userEvent.click(await screen.findByRole('button', { name: 'Load sample data' }));
    const dialogButtons = await screen.findAllByRole('button', { name: 'Load sample data' });
    await userEvent.click(dialogButtons[dialogButtons.length - 1]);

    await waitFor(() => expect(demoDataApi.load).toHaveBeenCalledTimes(1));
    expect(await screen.findByText(/Sample data added: 38 products, 180 orders/)).toBeInTheDocument();
  });

  it('never shows the sample data prompt to employees', async () => {
    vi.mocked(reportsApi.getDashboardSummary).mockResolvedValue({
      todaySales: 0,
      monthSales: 0,
      ordersToday: 0,
      pendingOrders: 0,
      lowStockCount: 0,
      outOfStockCount: 0,
    });
    vi.mocked(demoDataApi.getStatus).mockResolvedValue({ loaded: false, loading: false });

    renderDashboardForRole('ROLE_EMPLOYEE');

    expect(await screen.findByText('Products to restock')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Load sample data' })).not.toBeInTheDocument();
    expect(demoDataApi.getStatus).not.toHaveBeenCalled();
  });

  it('shows the demo account the admin figures but no New Order or sample data buttons', async () => {
    vi.mocked(reportsApi.getDashboardSummary).mockResolvedValue({
      todaySales: 450,
      monthSales: 5200,
      ordersToday: 3,
      pendingOrders: 1,
      lowStockCount: 4,
      outOfStockCount: 1,
      todayProfit: 180,
      monthProfit: 2100,
      totalInventoryValue: 18500,
    });

    renderDashboardForRole('ROLE_DEMO');

    expect(await screen.findByText('₹18,500')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Sales' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /new order/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Load sample data' })).not.toBeInTheDocument();
    expect(demoDataApi.getStatus).not.toHaveBeenCalled();
  });

  it('one failed part keeps the others, and can be asked again', async () => {
    vi.mocked(reportsApi.getDashboardSummary).mockResolvedValue({
      todaySales: 450, monthSales: 5200, ordersToday: 3, pendingOrders: 0, lowStockCount: 0, outOfStockCount: 0,
      todayProfit: 180, monthProfit: 2100, totalInventoryValue: 18500,
    });
    vi.mocked(reportsApi.getTopProducts).mockRejectedValueOnce(new Error('down'));

    renderDashboardForRole('ROLE_ADMIN');

    expect(await screen.findByText('₹18,500')).toBeInTheDocument();
    expect(await screen.findByText('Everything is in stock')).toBeInTheDocument();
    await userEvent.click(await screen.findByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('Nothing sold in this period')).toBeInTheDocument();
  });

  it('asks for 12 months and the year before, and shows the numbers as a table', async () => {
    vi.mocked(reportsApi.getDashboardSummary).mockResolvedValue({
      todaySales: 0, monthSales: 0, ordersToday: 0, pendingOrders: 0, lowStockCount: 0, outOfStockCount: 0, totalInventoryValue: 5,
    });
    renderDashboardForRole('ROLE_ADMIN');

    await userEvent.click(await screen.findByRole('button', { name: '12 months' }));
    await userEvent.click(screen.getByRole('button', { name: 'Show table' }));
    const table = await screen.findByRole('table', { name: 'Sales for each period' });
    expect(within(table).getAllByRole('row')).toHaveLength(13);
    const monthly = vi.mocked(reportsApi.getSalesReport).mock.calls.filter(([params]) => params.groupBy === 'MONTH');
    expect(monthly).toHaveLength(2);
  });

  it('shows a new shop its first steps', async () => {
    vi.mocked(ordersApi.list).mockResolvedValue({ content: [], page: 0, size: 6, totalElements: 0, totalPages: 0 });
    vi.mocked(reportsApi.getDashboardSummary).mockResolvedValue({
      todaySales: 0, monthSales: 0, ordersToday: 0, pendingOrders: 0, lowStockCount: 0, outOfStockCount: 0, totalInventoryValue: 0,
    });
    renderDashboardForRole('ROLE_ADMIN');
    expect(await screen.findByRole('link', { name: 'Add the first product' })).toHaveAttribute('href', '/products');
  });
});
