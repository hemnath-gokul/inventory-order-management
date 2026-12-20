import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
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
    vi.mocked(reportsApi.getSalesReport).mockResolvedValue([]);
    vi.mocked(reportsApi.getTopProducts).mockResolvedValue([]);
    vi.mocked(reportsApi.getSalesByCategory).mockResolvedValue([]);
    vi.mocked(demoDataApi.getStatus).mockResolvedValue({ loaded: true, loading: false });
  });

  it('hides Inventory Value, profit figures, and revenue charts from ROLE_EMPLOYEE', async () => {
    vi.mocked(reportsApi.getDashboardSummary).mockResolvedValue({
      todaySales: 450,
      monthSales: 5200,
      ordersToday: 3,
      pendingOrders: 1,
      lowStockCount: 4,
      outOfStockCount: 1,
    });

    renderDashboardForRole('ROLE_EMPLOYEE');

    expect(await screen.findByText('₹450.00')).toBeInTheDocument();
    expect(screen.getByText('Low-Stock Watchlist')).toBeInTheDocument();
    expect(screen.queryByText('Inventory Value')).not.toBeInTheDocument();
    expect(screen.queryByText('Sales Over Time')).not.toBeInTheDocument();
    expect(reportsApi.getSalesReport).not.toHaveBeenCalled();
  });

  it('shows Inventory Value, profit subtitles, and sales charts for ROLE_ADMIN', async () => {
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

    expect(await screen.findByText('₹18,500.00')).toBeInTheDocument();
    expect(screen.getByText('Inventory Value')).toBeInTheDocument();
    expect(screen.getByText('Profit: ₹180.00')).toBeInTheDocument();
    expect(screen.getByText('Sales Over Time')).toBeInTheDocument();
    expect(screen.getByText('Top Products by Revenue')).toBeInTheDocument();
    expect(screen.getByText('Sales by Category')).toBeInTheDocument();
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

    expect(await screen.findByText('Low-Stock Watchlist')).toBeInTheDocument();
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

    expect(await screen.findByText('₹18,500.00')).toBeInTheDocument();
    expect(screen.getByText('Sales Over Time')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /new order/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Load sample data' })).not.toBeInTheDocument();
    expect(demoDataApi.getStatus).not.toHaveBeenCalled();
  });
});
