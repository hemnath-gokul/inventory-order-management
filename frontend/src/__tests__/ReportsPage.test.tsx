import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { reportsApi } from '../api/reportsApi';
import type { DashboardSummaryResponse, RoleName } from '../api/types';
import { ReportsPage } from '../pages/ReportsPage';
import { renderPage } from '../test/purchaseOrderTestUtils';
import { daysAgoDateParam } from '../utils/formatters';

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

const renderReportsForRole = (role: RoleName, search = '') =>
  renderPage(<ReportsPage />, { role, path: '/reports', initialEntry: `/reports${search}` });

/** Two days with sales in the default period, which are the last 30 days. */
const day = (back: number) => daysAgoDateParam(back);

describe('ReportsPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(reportsApi.getDashboardSummary).mockResolvedValue({ totalInventoryValue: 4321 } as DashboardSummaryResponse);
    vi.mocked(reportsApi.getSalesReport).mockResolvedValue([
      { period: day(3), orderCount: 3, revenue: 300, averageOrderValue: 100, cost: 180, profit: 120 },
      { period: day(2), orderCount: 2, revenue: 250, averageOrderValue: 125, cost: 150, profit: 100 },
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

  const figure = (name: string) => screen.getByText(name, { selector: 'dt' }).nextElementSibling;

  it('shows employees only the low stock, and never requests financial data', async () => {
    renderReportsForRole('ROLE_EMPLOYEE', '?report=stock-value');

    expect(await screen.findByRole('link', { name: 'HDMI Cable' })).toBeInTheDocument();
    expect(screen.getByText('Out of stock')).toBeInTheDocument();
    expect(screen.queryByRole('navigation', { name: 'Reports' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Export CSV' })).not.toBeInTheDocument();
    expect(document.body).not.toHaveTextContent('₹');
    for (const financial of [reportsApi.getSalesReport, reportsApi.getTopProducts, reportsApi.getSalesByCategory, reportsApi.getInventoryValuation, reportsApi.getDashboardSummary]) {
      expect(financial).not.toHaveBeenCalled();
    }
  });

  it('opens with the sales of the last 30 days, with every day and the totals', async () => {
    vi.mocked(reportsApi.getSalesReport).mockResolvedValue([
      { period: day(32), orderCount: 1, revenue: 500, averageOrderValue: 500, cost: 1, profit: 499 },
      ...(await reportsApi.getSalesReport({})),
    ]);
    vi.mocked(reportsApi.getSalesReport).mockClear();
    renderReportsForRole('ROLE_ADMIN');

    const table = await screen.findByRole('table', { name: 'Sales for each period' });
    expect(within(table).getAllByRole('row')).toHaveLength(31);
    expect(within(table).getByText('₹300.00')).toBeInTheDocument();
    // The day before the period is only for the comparison.
    expect(within(table).queryByText('₹500.00')).not.toBeInTheDocument();
    expect(figure('Orders')).toHaveTextContent('5');
    expect(figure('Sales')).toHaveTextContent('₹550.00');
    expect(figure('Average order')).toHaveTextContent('₹110.00');
    expect(figure('Cost')).toHaveTextContent('₹330.00');
    expect(figure('Profit')).toHaveTextContent('₹220.00');
    expect(screen.getByText('10% more than the 30 days before')).toBeInTheDocument();
    expect(within(screen.getByRole('navigation', { name: 'Reports' })).getAllByRole('link')).toHaveLength(4);
    expect(reportsApi.getSalesReport).toHaveBeenCalledTimes(1);
    expect(reportsApi.getSalesReport).toHaveBeenCalledWith({ from: day(59), to: day(0), groupBy: 'DAY' });
  });

  it('shows net sales and tax beside the profit, and a loss as a negative amount', async () => {
    vi.mocked(reportsApi.getSalesReport).mockResolvedValue([
      { period: '2026-12-10', orderCount: 1, revenue: 1062, averageOrderValue: 1062, cost: 600, profit: 300, netSales: 900, tax: 162 },
      { period: '2026-12-11', orderCount: 1, revenue: 99, averageOrderValue: 99, cost: 495, profit: -405, netSales: 90, tax: 9 },
    ]);
    renderReportsForRole('ROLE_ADMIN', '?from=2026-12-10&to=2026-12-12');

    const table = await screen.findByRole('table', { name: 'Sales for each period' });
    expect(within(table).getAllByRole('columnheader').map((cell) => cell.textContent)).toEqual([
      'Period', 'Orders', 'Sales', 'Average order', 'Tax', 'Net sales', 'Cost', 'Profit',
    ]);
    const cells = (row: number) => within(within(table).getAllByRole('row')[row]).getAllByRole('cell').map((cell) => cell.textContent);
    expect(cells(2)).toEqual(['Fri 11 Dec', '1', '₹99.00', '₹99.00', '₹9.00', '₹90.00', '₹495.00', '-₹405.00']);
    expect(cells(3).slice(0, 4)).toEqual(['Sat 12 Dec', '0', '₹0.00', 'No orders']);
    expect(figure('Net sales')).toHaveTextContent('₹990.00');
    expect(figure('Tax')).toHaveTextContent('₹171.00');
    expect(figure('Profit')).toHaveTextContent('-₹105.00');
    expect(screen.getByText(/profit is net sales minus cost/i)).toBeInTheDocument();
    // Dates of your own have no period before them.
    expect(screen.queryByText(/before\. /)).not.toBeInTheDocument();
    expect(reportsApi.getSalesReport).toHaveBeenCalledWith({ from: '2026-12-10', to: '2026-12-12', groupBy: 'DAY' });
  });

  it('works with a server that does not send net sales yet, and does not explain the profit wrongly', async () => {
    renderReportsForRole('ROLE_ADMIN');

    await screen.findByRole('table', { name: 'Sales for each period' });
    expect(figure('Profit')).toHaveTextContent('₹220.00');
    expect(screen.queryByText(/net sales/i)).not.toBeInTheDocument();
    expect(document.body).not.toHaveTextContent(/NaN|—/);
  });

  it('shows net sales of products and categories, with the amount before discounts', async () => {
    const user = userEvent.setup();
    const [product] = await reportsApi.getTopProducts({ limit: 10 });
    const [category] = await reportsApi.getSalesByCategory({});
    vi.mocked(reportsApi.getTopProducts).mockResolvedValue([{ ...product, cost: 360, netSales: 580, profit: 220 }]);
    vi.mocked(reportsApi.getSalesByCategory).mockResolvedValue([{ ...category, cost: 250, netSales: 370, profit: 120 }]);
    renderReportsForRole('ROLE_ADMIN', '?range=7');
    await user.click(screen.getByRole('link', { name: 'Products and categories' }));

    const products = await screen.findByRole('table', { name: 'Top products' });
    expect(within(products).getByRole('columnheader', { name: 'Net sales' })).toBeInTheDocument();
    expect(within(products).getByRole('cell', { name: '₹580 ₹600 before discounts' })).toBeInTheDocument();
    expect(within(products).getByText('₹220')).toBeInTheDocument();
    const categories = await screen.findByRole('table', { name: 'Sales by category' });
    expect(within(categories).getByRole('cell', { name: '₹370 ₹400 before discounts' })).toBeInTheDocument();
    expect(within(categories).getByText('20 sold in 8 orders')).toBeInTheDocument();
    // The period of the sales report stays.
    expect(reportsApi.getTopProducts).toHaveBeenLastCalledWith({ from: day(6), to: day(0), limit: 10 });
  });

  it('says what to do when nothing was sold', async () => {
    vi.mocked(reportsApi.getSalesReport).mockResolvedValue([]);
    renderReportsForRole('ROLE_ADMIN');
    expect(await screen.findByText('No completed sales in this period')).toBeInTheDocument();
  });

  it('warns about dates in the wrong order, disables export, and skips the request', async () => {
    renderReportsForRole('ROLE_ADMIN', '?from=2026-12-01&to=2026-12-05');
    await waitFor(() => expect(reportsApi.getSalesReport).toHaveBeenCalledTimes(1));

    fireEvent.change(screen.getByLabelText('From'), { target: { value: '2026-12-20' } });

    expect(await screen.findByText('The first date is after the last date.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Export CSV' })).toBeDisabled();
    expect(reportsApi.getSalesReport).toHaveBeenCalledTimes(1);
  });

  it('allows a whole leap year, and not one day more', async () => {
    renderReportsForRole('ROLE_ADMIN', '?from=2024-01-01&to=2025-01-01');
    await waitFor(() => expect(reportsApi.getSalesReport).toHaveBeenCalledWith({ from: '2024-01-01', to: '2025-01-01', groupBy: 'MONTH' }));

    fireEvent.change(screen.getByLabelText('To'), { target: { value: '2025-01-02' } });
    expect(await screen.findByText('Choose 366 days at most.')).toBeInTheDocument();
    expect(reportsApi.getSalesReport).toHaveBeenCalledTimes(1);
  });

  it('downloads the sales of the chosen period and grouping', async () => {
    const user = userEvent.setup();
    vi.mocked(reportsApi.downloadSalesCsv).mockResolvedValue(undefined);
    renderReportsForRole('ROLE_ADMIN', '?from=2026-12-01&to=2026-12-20&group=WEEK');

    await user.click(screen.getByRole('button', { name: 'Export CSV' }));
    expect(await screen.findByText('Downloaded sales-report.csv')).toBeInTheDocument();
    expect(reportsApi.downloadSalesCsv).toHaveBeenCalledWith({ from: '2026-12-01', to: '2026-12-20', groupBy: 'WEEK' });
  });

  it('says when a download fails', async () => {
    const user = userEvent.setup();
    vi.mocked(reportsApi.downloadSalesCsv).mockRejectedValue(new Error('Export failed'));
    renderReportsForRole('ROLE_ADMIN');
    await user.click(screen.getByRole('button', { name: 'Export CSV' }));
    expect(await screen.findByText('Export failed')).toBeInTheDocument();
  });

  it('shows the stock value with its own export', async () => {
    const user = userEvent.setup();
    vi.mocked(reportsApi.downloadValuationCsv).mockResolvedValue(undefined);
    renderReportsForRole('ROLE_DEMO', '?report=stock-value');

    expect(await screen.findByText(/₹500\.00/)).toBeInTheDocument();
    expect(screen.getByText('₹300.00')).toBeInTheDocument();
    expect(figure('Value at cost')).toHaveTextContent('₹4,321.00');

    await user.click(screen.getByRole('button', { name: 'Export CSV' }));
    await waitFor(() => expect(reportsApi.downloadValuationCsv).toHaveBeenCalledTimes(1));
    expect(await screen.findByText('Downloaded inventory-valuation.csv')).toBeInTheDocument();
  });
});
