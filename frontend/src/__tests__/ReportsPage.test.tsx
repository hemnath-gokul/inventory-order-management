import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { reportsApi } from '../api/reportsApi';
import type { RoleName } from '../api/types';
import { AuthContext, type AuthContextValue } from '../context/auth-context';
import { ToastProvider } from '../context/ToastContext';
import { ReportsPage } from '../pages/ReportsPage';

vi.mock('../api/reportsApi', () => ({
  reportsApi: {
    getDashboardSummary: vi.fn(),
    getSalesReport: vi.fn(),
    getTopProducts: vi.fn(),
    getSalesByCategory: vi.fn(),
    getLowStock: vi.fn(),
    getInventoryValuation: vi.fn(),
    downloadSalesCsv: vi.fn(),
    downloadValuationCsv: vi.fn(),
  },
}));

function renderReportsForRole(role: RoleName) {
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
          <ReportsPage />
        </ToastProvider>
      </AuthContext.Provider>
    </QueryClientProvider>,
  );
}

describe('ReportsPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(reportsApi.getSalesReport).mockResolvedValue([
      { period: '2026-12-10', orderCount: 3, revenue: 300, averageOrderValue: 100, cost: 180, profit: 120 },
      { period: '2026-12-11', orderCount: 2, revenue: 250, averageOrderValue: 125, cost: 150, profit: 100 },
    ]);
    vi.mocked(reportsApi.getTopProducts).mockResolvedValue([
      {
        productId: 5,
        sku: 'HUB-005',
        name: 'USB-C Dock',
        categoryName: 'Electronics',
        unitsSold: 12,
        revenue: 600,
        cost: 360,
        profit: 240,
      },
    ]);
    vi.mocked(reportsApi.getSalesByCategory).mockResolvedValue([
      {
        categoryId: 1,
        categoryName: 'Accessories',
        unitsSold: 20,
        orderCount: 8,
        revenue: 400,
        cost: 250,
        profit: 150,
      },
    ]);
    vi.mocked(reportsApi.getLowStock).mockResolvedValue({
      content: [
        {
          productId: 9,
          sku: 'CAB-009',
          name: 'HDMI Cable',
          categoryName: 'Accessories',
          supplierName: null,
          quantity: 0,
          reorderLevel: 10,
          status: 'OUT_OF_STOCK',
        },
      ],
      page: 0,
      size: 20,
      totalElements: 1,
      totalPages: 1,
    });
    vi.mocked(reportsApi.getInventoryValuation).mockResolvedValue({
      content: [
        {
          productId: 5,
          sku: 'HUB-005',
          name: 'USB-C Dock',
          categoryName: 'Electronics',
          quantity: 10,
          costPrice: 30,
          unitPrice: 50,
          totalCostValue: 300,
          totalRetailValue: 500,
        },
      ],
      page: 0,
      size: 20,
      totalElements: 1,
      totalPages: 1,
    });
  });

  it('shows only the Low Stock report to ROLE_EMPLOYEE and never requests financial data', async () => {
    renderReportsForRole('ROLE_EMPLOYEE');

    expect(await screen.findByText('HDMI Cable')).toBeInTheDocument();
    expect(screen.getByText('Out')).toBeInTheDocument();

    const tabs = screen.getAllByRole('tab');
    expect(tabs).toHaveLength(1);
    expect(tabs[0]).toHaveTextContent('Low Stock');

    expect(screen.queryByRole('button', { name: 'Export CSV' })).not.toBeInTheDocument();
    expect(reportsApi.getSalesReport).not.toHaveBeenCalled();
    expect(reportsApi.getTopProducts).not.toHaveBeenCalled();
    expect(reportsApi.getInventoryValuation).not.toHaveBeenCalled();
  });

  it('opens on the Sales Report for ROLE_ADMIN with period rows and summed totals', async () => {
    renderReportsForRole('ROLE_ADMIN');

    const table = await screen.findByRole('table', { name: 'Sales report table' });
    expect(within(table).getByText('2026-12-10')).toBeInTheDocument();
    expect(within(table).getByText('2026-12-11')).toBeInTheDocument();

    expect(screen.getByText('Orders: 5')).toBeInTheDocument();
    expect(screen.getByText('Revenue: ₹550.00')).toBeInTheDocument();
    expect(screen.getByText('Cost: ₹330.00')).toBeInTheDocument();
    expect(screen.getByText('Profit: ₹220.00')).toBeInTheDocument();

    expect(screen.getAllByRole('tab')).toHaveLength(4);
    expect(reportsApi.getSalesReport).toHaveBeenCalledWith(expect.objectContaining({ groupBy: 'DAY' }));
  });

  it('shows net sales and tax beside the profit, and a loss as a negative amount', async () => {
    vi.mocked(reportsApi.getSalesReport).mockResolvedValue([
      { period: '2026-12-10', orderCount: 1, revenue: 1062, averageOrderValue: 1062, cost: 600, profit: 300, netSales: 900, tax: 162 },
      { period: '2026-12-11', orderCount: 1, revenue: 99, averageOrderValue: 99, cost: 495, profit: -405, netSales: 90, tax: 9 },
    ]);
    renderReportsForRole('ROLE_ADMIN');

    const table = await screen.findByRole('table', { name: 'Sales report table' });
    expect(within(table).getAllByRole('columnheader').map((cell) => cell.textContent)).toEqual([
      'Period', 'Orders', 'Revenue', 'Avg Order Value', 'Tax', 'Net Sales', 'Cost', 'Profit',
    ]);
    const cells = within(within(table).getAllByRole('row')[2]).getAllByRole('cell').map((cell) => cell.textContent);
    expect(cells).toEqual(['2026-12-11', '1', '₹99.00', '₹99.00', '₹9.00', '₹90.00', '₹495.00', '-₹405.00']);
    expect(screen.getByText('Net sales: ₹990.00')).toBeInTheDocument();
    expect(screen.getByText('Tax: ₹171.00')).toBeInTheDocument();
    expect(screen.getByText('Profit: -₹105.00')).toBeInTheDocument();
    expect(screen.getByText(/profit is net sales minus cost/i)).toBeInTheDocument();
  });

  it('works with a server that does not send net sales yet, and does not explain the profit wrongly', async () => {
    renderReportsForRole('ROLE_ADMIN');

    expect(await screen.findByText('Profit: ₹220.00')).toBeInTheDocument();
    expect(screen.queryByRole('columnheader', { name: 'Net Sales' })).not.toBeInTheDocument();
    expect(screen.queryByText(/net sales/i)).not.toBeInTheDocument();
    expect(document.body).not.toHaveTextContent(/NaN|—/);
  });

  it('shows net sales of products and categories, so that each row explains its profit', async () => {
    const user = userEvent.setup();
    const [product] = await reportsApi.getTopProducts({ limit: 10 });
    const [category] = await reportsApi.getSalesByCategory({});
    vi.mocked(reportsApi.getTopProducts).mockResolvedValue([{ ...product, cost: 360, netSales: 580, profit: 220 }]);
    vi.mocked(reportsApi.getSalesByCategory).mockResolvedValue([{ ...category, cost: 250, netSales: 370, profit: 120 }]);
    renderReportsForRole('ROLE_ADMIN');
    await user.click(screen.getByRole('tab', { name: 'Top Products & Categories' }));

    const products = await screen.findByRole('table', { name: 'Top products report' });
    expect(within(products).getByRole('columnheader', { name: 'Net Sales' })).toBeInTheDocument();
    expect(within(products).getByText('₹580.00')).toBeInTheDocument();
    const categories = await screen.findByRole('table', { name: 'Category sales report' });
    expect(within(categories).getByRole('columnheader', { name: 'Net Sales' })).toBeInTheDocument();
    expect(within(categories).getByText('₹370.00')).toBeInTheDocument();
    expect(screen.getAllByText(/revenue is before discounts/i)).toHaveLength(2);
  });

  it('shows an empty state when there are no completed sales in range', async () => {
    vi.mocked(reportsApi.getSalesReport).mockResolvedValue([]);

    renderReportsForRole('ROLE_ADMIN');

    expect(await screen.findByText('No completed sales in range')).toBeInTheDocument();
  });

  it('warns about an inverted date range, disables export, and skips the request', async () => {
    renderReportsForRole('ROLE_ADMIN');
    await screen.findByRole('table', { name: 'Sales report table' });
    vi.mocked(reportsApi.getSalesReport).mockClear();

    fireEvent.change(screen.getByLabelText('From'), { target: { value: '2026-12-20' } });
    fireEvent.change(screen.getByLabelText('To'), { target: { value: '2026-12-01' } });

    expect(await screen.findByText('Start date must be on or before end date.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Export CSV' })).toBeDisabled();
    expect(reportsApi.getSalesReport).not.toHaveBeenCalledWith(
      expect.objectContaining({ from: '2026-12-20', to: '2026-12-01' }),
    );
  });

  it('warns when the date range exceeds 366 days', async () => {
    renderReportsForRole('ROLE_ADMIN');
    await screen.findByRole('table', { name: 'Sales report table' });

    fireEvent.change(screen.getByLabelText('From'), { target: { value: '2024-01-01' } });
    fireEvent.change(screen.getByLabelText('To'), { target: { value: '2026-01-01' } });

    expect(await screen.findByText('Date range cannot exceed 366 days.')).toBeInTheDocument();
  });

  it('downloads the sales CSV for the selected range and confirms with a toast', async () => {
    const user = userEvent.setup();
    vi.mocked(reportsApi.downloadSalesCsv).mockResolvedValue(undefined);

    renderReportsForRole('ROLE_ADMIN');
    await screen.findByRole('table', { name: 'Sales report table' });

    await user.click(screen.getByRole('button', { name: 'Export CSV' }));

    await waitFor(() =>
      expect(reportsApi.downloadSalesCsv).toHaveBeenCalledWith(expect.objectContaining({ groupBy: 'DAY' })),
    );
    expect(await screen.findByText('Downloaded sales-report.csv')).toBeInTheDocument();
  });

  it('surfaces a download failure as an error toast', async () => {
    const user = userEvent.setup();
    vi.mocked(reportsApi.downloadSalesCsv).mockRejectedValue(new Error('Export failed'));

    renderReportsForRole('ROLE_ADMIN');
    await screen.findByRole('table', { name: 'Sales report table' });

    await user.click(screen.getByRole('button', { name: 'Export CSV' }));

    expect(await screen.findByText('Export failed')).toBeInTheDocument();
  });

  it('switches to Top Products & Categories and loads both breakdowns', async () => {
    const user = userEvent.setup();
    renderReportsForRole('ROLE_ADMIN');
    await screen.findByRole('table', { name: 'Sales report table' });

    await user.click(screen.getByRole('tab', { name: 'Top Products & Categories' }));

    const topTable = await screen.findByRole('table', { name: 'Top products report' });
    expect(within(topTable).getByText('USB-C Dock')).toBeInTheDocument();
    expect(within(topTable).getByText('₹240.00')).toBeInTheDocument();

    const categoryTable = await screen.findByRole('table', { name: 'Category sales report' });
    expect(within(categoryTable).getByText('Accessories')).toBeInTheDocument();
    expect(within(categoryTable).getByText('8 orders')).toBeInTheDocument();

    expect(reportsApi.getTopProducts).toHaveBeenCalledWith(expect.objectContaining({ limit: 10 }));
  });

  it('shows inventory valuation with a CSV export for ROLE_ADMIN', async () => {
    const user = userEvent.setup();
    vi.mocked(reportsApi.downloadValuationCsv).mockResolvedValue(undefined);

    renderReportsForRole('ROLE_ADMIN');
    await screen.findByRole('table', { name: 'Sales report table' });

    await user.click(screen.getByRole('tab', { name: 'Inventory Valuation' }));

    expect(await screen.findByText('₹500.00')).toBeInTheDocument();
    expect(screen.getByText('₹300.00')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Export CSV' }));
    await waitFor(() => expect(reportsApi.downloadValuationCsv).toHaveBeenCalledTimes(1));
    expect(await screen.findByText('Downloaded inventory-valuation.csv')).toBeInTheDocument();
  });
});
