import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { productsApi } from '../api/productsApi';
import { reportsApi } from '../api/reportsApi';
import { suppliersApi } from '../api/suppliersApi';
import type { ProductResponse, RoleName, SupplierResponse } from '../api/types';
import { ReorderSuggestionsPage } from '../pages/ReorderSuggestionsPage';
import { page, renderPage } from '../test/purchaseOrderTestUtils';

vi.mock('../api/suppliersApi', () => ({ suppliersApi: { list: vi.fn(), getById: vi.fn(), getReorderSuggestions: vi.fn() } }));
vi.mock('../api/productsApi', () => ({ productsApi: { get: vi.fn() } }));
vi.mock('../api/reportsApi', () => ({ reportsApi: { getLowStock: vi.fn() } }));

const acme: SupplierResponse = {
  id: 3, name: 'Acme Components', contactPerson: null, email: null, phone: null, address: null, active: true, createdAt: '', updatedAt: '',
};
const globex: SupplierResponse = { ...acme, id: 4, name: 'Globex' };

const suggestion = (productId: number, name: string, suggestedOrderQuantity: number) => ({
  productId,
  sku: `SKU-${productId}`,
  name,
  categoryId: 1,
  categoryName: 'Accessories',
  currentQuantity: 1,
  reorderLevel: 10,
  suggestedOrderQuantity,
  costPrice: 2,
});

const renderSuggestions = (role: RoleName, initialEntry = '/reorder-suggestions?supplierId=3') =>
  renderPage(<ReorderSuggestionsPage />, { role, path: '/reorder-suggestions', initialEntry });

describe('ReorderSuggestionsPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(suppliersApi.list).mockResolvedValue(page([acme, globex]));
    vi.mocked(suppliersApi.getById).mockImplementation(async (id) => (id === 3 ? acme : globex));
    vi.mocked(reportsApi.getLowStock).mockResolvedValue(page([]));
    vi.mocked(suppliersApi.getReorderSuggestions).mockResolvedValue([
      suggestion(10, 'HDMI Cable', 19),
      suggestion(11, 'USB Hub', 5),
    ]);
  });

  const showReport = (...names: (string | null)[]) =>
    vi.mocked(reportsApi.getLowStock).mockResolvedValue(page(names.map((supplierName, i) => ({
      productId: i, sku: `S${i}`, name: `Product ${i}`, categoryName: 'Accessories', supplierName, quantity: 1, reorderLevel: 10, status: 'LOW' as const,
    }))));

  it('opens with the supplier who has the most shortages, and changes with one touch', async () => {
    const user = userEvent.setup();
    showReport('Globex', 'Acme Components', 'Acme Components', null);
    renderSuggestions('ROLE_ADMIN', '/reorder-suggestions');
    expect(await screen.findByText('2 products from Acme Components')).toBeInTheDocument();
    expect(suppliersApi.getReorderSuggestions).toHaveBeenCalledWith(3);
    const short = within(screen.getByRole('group', { name: 'Suppliers with shortages' }));
    expect(short.getByRole('button', { name: 'Acme Components 2' })).toHaveAttribute('aria-pressed', 'true');
    expect(short.getByText('and 1 without a supplier')).toBeInTheDocument();

    await user.click(short.getByRole('button', { name: 'Globex 1' }));
    await waitFor(() => expect(suppliersApi.getReorderSuggestions).toHaveBeenCalledWith(4));
    expect(screen.getByLabelText('Address')).toHaveTextContent('/reorder-suggestions?supplier=Globex');
  });

  it('says that everything is in stock when nothing is short', async () => {
    renderSuggestions('ROLE_ADMIN', '/reorder-suggestions');
    expect(await screen.findByText('Everything is in stock')).toBeInTheDocument();
    expect(suppliersApi.getReorderSuggestions).not.toHaveBeenCalled();
  });

  it('opens the supplier of one product, or says that it has none', async () => {
    const product = { id: 10, name: 'HDMI Cable', supplierId: 3 } as ProductResponse;
    showReport('Globex');
    vi.mocked(productsApi.get).mockResolvedValue(product);
    const { unmount } = renderSuggestions('ROLE_ADMIN', '/reorder-suggestions?product=10');
    expect(await screen.findByText('2 products from Acme Components')).toBeInTheDocument();
    expect(suppliersApi.getReorderSuggestions).not.toHaveBeenCalledWith(4);
    unmount();

    vi.mocked(productsApi.get).mockResolvedValue({ ...product, supplierId: null });
    renderSuggestions('ROLE_ADMIN', '/reorder-suggestions?product=10');
    expect(await screen.findByText('HDMI Cable has no supplier yet')).toBeInTheDocument();
  });

  it('creates a purchase order prefilled with the chosen suggestions', async () => {
    const user = userEvent.setup();
    renderSuggestions('ROLE_ADMIN');

    expect(await screen.findByText('HDMI Cable')).toBeInTheDocument();
    expect(suppliersApi.getReorderSuggestions).toHaveBeenCalledWith(3);
    expect(screen.getByText(/2 chosen/)).toHaveTextContent('2 chosen, ₹48.00');

    await user.click(screen.getByRole('checkbox', { name: 'Order USB Hub' }));
    expect(screen.getByText(/1 chosen/)).toHaveTextContent('1 chosen, ₹38.00');

    await user.click(screen.getByRole('button', { name: 'Create purchase order' }));

    expect(await screen.findByTestId('location-path')).toHaveTextContent('/purchase-orders/new');
    expect(JSON.parse(screen.getByTestId('location-state').textContent ?? 'null')).toEqual({
      prefill: {
        supplierId: 3,
        items: [{ productId: 10, sku: 'SKU-10', name: 'HDMI Cable', quantityOrdered: 19, unitCost: 2 }],
      },
    });
  });

  it('shows suggestions read-only to employees, without amounts', async () => {
    vi.mocked(suppliersApi.getReorderSuggestions).mockResolvedValue([{ ...suggestion(10, 'HDMI Cable', 19), costPrice: null }]);
    renderSuggestions('ROLE_EMPLOYEE');
    expect(await screen.findByRole('cell', { name: '19' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Create purchase order' })).not.toBeInTheDocument();
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
    expect(screen.queryByRole('columnheader', { name: /cost/i })).not.toBeInTheDocument();
    expect(document.body).not.toHaveTextContent(/₹|—|known/);
  });

  it('keeps the amounts for the demo account, which cannot order', async () => {
    renderSuggestions('ROLE_DEMO');
    expect(await screen.findByRole('cell', { name: '₹38.00' })).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: 'Unit cost' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Create purchase order' })).toHaveAttribute('aria-disabled', 'true');
  });
});
