import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { suppliersApi } from '../api/suppliersApi';
import { ReorderSuggestionsPage } from '../pages/ReorderSuggestionsPage';
import { page, renderPage } from '../test/purchaseOrderTestUtils';

vi.mock('../api/suppliersApi', () => ({ suppliersApi: { list: vi.fn(), getReorderSuggestions: vi.fn() } }));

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

const renderSuggestions = (role: 'ROLE_ADMIN' | 'ROLE_EMPLOYEE', initialEntry = '/reorder-suggestions?supplierId=3') =>
  renderPage(<ReorderSuggestionsPage />, { role, path: '/reorder-suggestions', initialEntry });

describe('ReorderSuggestionsPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(suppliersApi.list).mockResolvedValue(
      page([
        {
          id: 3,
          name: 'Acme Components',
          contactPerson: null,
          email: null,
          phone: null,
          address: null,
          active: true,
          createdAt: '',
          updatedAt: '',
        },
      ]),
    );
    vi.mocked(suppliersApi.getReorderSuggestions).mockResolvedValue([
      suggestion(10, 'HDMI Cable', 19),
      suggestion(11, 'USB Hub', 5),
    ]);
  });

  it('asks for a supplier before loading suggestions', async () => {
    renderSuggestions('ROLE_ADMIN', '/reorder-suggestions');
    expect(await screen.findByText('Choose a supplier')).toBeInTheDocument();
    expect(suppliersApi.getReorderSuggestions).not.toHaveBeenCalled();
  });

  it('creates a purchase order prefilled with the selected suggestions', async () => {
    const user = userEvent.setup();
    renderSuggestions('ROLE_ADMIN');

    expect(await screen.findByText('HDMI Cable')).toBeInTheDocument();
    expect(suppliersApi.getReorderSuggestions).toHaveBeenCalledWith(3);
    // The page selects every row in an effect that runs after the rows appear, so wait for the total.
    expect(await screen.findByText('2 selected · est. ₹48.00')).toBeInTheDocument();

    await user.click(screen.getByRole('checkbox', { name: 'Select USB Hub' }));
    expect(await screen.findByText('1 selected · est. ₹38.00')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Create Purchase Order' }));

    expect(screen.getByTestId('location-path')).toHaveTextContent('/purchase-orders/new');
    expect(JSON.parse(screen.getByTestId('location-state').textContent ?? 'null')).toEqual({
      prefill: {
        supplierId: 3,
        items: [{ productId: 10, sku: 'SKU-10', name: 'HDMI Cable', quantityOrdered: 19, unitCost: 2 }],
      },
    });
  });

  it('shows suggestions read-only to employees', async () => {
    renderSuggestions('ROLE_EMPLOYEE');
    expect(await screen.findByText('HDMI Cable')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Create Purchase Order' })).not.toBeInTheDocument();
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
  });
});
