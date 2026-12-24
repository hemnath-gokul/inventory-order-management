import { fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { productsApi } from '../api/productsApi';
import { purchaseOrdersApi } from '../api/purchaseOrdersApi';
import { suppliersApi } from '../api/suppliersApi';
import type { ProductResponse, SupplierResponse } from '../api/types';
import { NewPurchaseOrderPage, type NewPurchaseOrderPrefill } from '../pages/NewPurchaseOrderPage';
import { makePurchaseOrder, page, renderPage } from '../test/purchaseOrderTestUtils';

vi.mock('../api/productsApi', () => ({ productsApi: { list: vi.fn() } }));
vi.mock('../api/suppliersApi', () => ({ suppliersApi: { list: vi.fn() } }));
vi.mock('../api/purchaseOrdersApi', () => ({ purchaseOrdersApi: { create: vi.fn() } }));

const supplier: SupplierResponse = {
  id: 3,
  name: 'Acme Components',
  contactPerson: null,
  email: null,
  phone: null,
  address: null,
  active: true,
  createdAt: '',
  updatedAt: '',
};

const product: ProductResponse = {
  id: 10,
  sku: 'CAB-010',
  name: 'HDMI Cable',
  description: null,
  categoryId: 1,
  categoryName: 'Accessories',
  supplierId: 3,
  supplierName: 'Acme Components',
  unitPrice: 9.99,
  costPrice: 2.5,
  quantity: 1,
  reorderLevel: 10,
  lowStock: true,
  active: true,
  version: 0,
  createdAt: '',
  updatedAt: '',
};

function renderNew(prefill?: NewPurchaseOrderPrefill) {
  return renderPage(<NewPurchaseOrderPage />, {
    role: 'ROLE_ADMIN',
    path: '/purchase-orders/new',
    initialEntry: { pathname: '/purchase-orders/new', state: prefill ? { prefill } : null },
  });
}

describe('NewPurchaseOrderPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(suppliersApi.list).mockResolvedValue(page([supplier]));
    vi.mocked(productsApi.list).mockResolvedValue(page([product]));
    vi.mocked(purchaseOrdersApi.create).mockResolvedValue(makePurchaseOrder({ id: 42, status: 'DRAFT' }));
  });

  it('shows validation errors and does not submit an empty form', async () => {
    const user = userEvent.setup();
    renderNew();

    await user.click(await screen.findByRole('button', { name: 'Create Draft' }));

    expect(await screen.findByText('Select a supplier')).toBeInTheDocument();
    expect(screen.getByText('Select a product')).toBeInTheDocument();
    expect(screen.getByText('Required')).toBeInTheDocument();
    expect(purchaseOrdersApi.create).not.toHaveBeenCalled();
  });

  it('fills unit cost from the product and creates a draft', async () => {
    const user = userEvent.setup();
    renderNew();

    await user.click(await screen.findByRole('combobox', { name: /Supplier/ }));
    await user.click(await screen.findByRole('option', { name: 'Acme Components' }));

    await user.click(screen.getByRole('combobox', { name: 'Product 1' }));
    await user.click(await screen.findByRole('option', { name: 'CAB-010 · HDMI Cable' }));
    expect(screen.getByRole('spinbutton', { name: 'Unit cost for line 1' })).toHaveValue(2.5);

    const qty = screen.getByRole('spinbutton', { name: 'Quantity for line 1' });
    await user.clear(qty);
    await user.type(qty, '12');
    expect(screen.getByText('Estimated total: ₹30.00')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Create Draft' }));

    await waitFor(() =>
      expect(purchaseOrdersApi.create).toHaveBeenCalledWith({
        supplierId: 3,
        expectedDate: null,
        notes: undefined,
        items: [{ productId: 10, quantityOrdered: 12, unitCost: 2.5 }],
      }),
    );
    expect(await screen.findByTestId('location-path')).toHaveTextContent('/purchase-orders/42');
  });

  it('prefills supplier and lines from reorder suggestions and flags duplicates', async () => {
    const user = userEvent.setup();
    renderNew({
      supplierId: 3,
      items: [{ productId: 10, sku: 'CAB-010', name: 'HDMI Cable', quantityOrdered: 9, unitCost: 2.5 }],
    });

    expect(await screen.findByRole('combobox', { name: 'Product 1' })).toHaveValue('CAB-010 · HDMI Cable');
    expect(screen.getByRole('spinbutton', { name: 'Quantity for line 1' })).toHaveValue(9);

    await user.click(screen.getByRole('button', { name: 'Add line' }));
    await user.click(screen.getByRole('combobox', { name: 'Product 2' }));
    await user.click(await screen.findByRole('option', { name: 'CAB-010 · HDMI Cable' }));
    await user.click(screen.getByRole('button', { name: 'Create Draft' }));

    expect(await screen.findByText('Product already added on another line')).toBeInTheDocument();
    expect(purchaseOrdersApi.create).not.toHaveBeenCalled();
  });

  it.each([
    ['Quantity for line 1', '', 'Required'],
    ['Quantity for line 1', '0', 'Whole number ≥ 1'],
    ['Quantity for line 1', '-4', 'Whole number ≥ 1'],
    ['Quantity for line 1', '1.5', 'Whole number ≥ 1'],
    ['Unit cost for line 1', '', 'Required'],
    ['Unit cost for line 1', '-1', 'Amount ≥ 0, max 2 decimals'],
    ['Unit cost for line 1', '1.234', 'Amount ≥ 0, max 2 decimals'],
    ['Quantity for line 1', '2147483648', 'Must not be more than 2147483647'],
    ['Unit cost for line 1', '10000000000', 'Must not be more than 9999999999.99'],
  ])('refuses %s "%s"', async (label, value, message) => {
    renderNew({
      supplierId: 3,
      items: [{ productId: 10, sku: 'CAB-010', name: 'HDMI Cable', quantityOrdered: 9, unitCost: 2.5 }],
    });
    const field = await screen.findByRole('spinbutton', { name: label });

    fireEvent.change(field, { target: { value } });
    fireEvent.click(screen.getByRole('button', { name: 'Create Draft' }));

    expect(await screen.findByText(message)).toBeInTheDocument();
    expect(field).toBeInvalid();
    expect(purchaseOrdersApi.create).not.toHaveBeenCalled();
  });

  it('accepts the largest quantity and unit cost', async () => {
    renderNew({
      supplierId: 3,
      items: [{ productId: 10, sku: 'CAB-010', name: 'HDMI Cable', quantityOrdered: 2147483647, unitCost: 9999999999.99 }],
    });
    fireEvent.click(await screen.findByRole('button', { name: 'Create Draft' }));

    await waitFor(() => expect(purchaseOrdersApi.create).toHaveBeenCalledWith(expect.objectContaining({
      items: [{ productId: 10, quantityOrdered: 2147483647, unitCost: 9999999999.99 }],
    })));
  });

  it('refuses notes that are too long', async () => {
    renderNew();

    fireEvent.change(await screen.findByLabelText(/Notes/), { target: { value: 'x'.repeat(501) } });
    fireEvent.click(screen.getByRole('button', { name: 'Create Draft' }));

    expect(await screen.findByText('Max 500 characters')).toBeInTheDocument();
  });
});
