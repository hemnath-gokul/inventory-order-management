import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { purchaseOrdersApi } from '../api/purchaseOrdersApi';
import { suppliersApi } from '../api/suppliersApi';
import type { RoleName, SupplierResponse } from '../api/types';
import { SuppliersPage } from '../pages/SuppliersPage';
import { makePurchaseOrder, page, renderPage } from '../test/purchaseOrderTestUtils';

vi.mock('../api/suppliersApi', () => ({
  suppliersApi: {
    list: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    remove: vi.fn(),
    getById: vi.fn(),
    getReorderSuggestions: vi.fn(),
  },
}));
vi.mock('../api/purchaseOrdersApi', () => ({ purchaseOrdersApi: { list: vi.fn() } }));

const globex: SupplierResponse = {
  id: 3,
  name: 'Globex Components',
  contactPerson: 'Hank Scorpio',
  email: 'sales@globex.example',
  phone: '555-0100',
  address: '1 Cypress Creek',
  active: true,
  createdAt: '2026-12-01T10:00:00Z',
  updatedAt: '2026-12-01T10:00:00Z',
};

const renderSuppliersForRole = (role: RoleName) => renderPage(<SuppliersPage />, { role, path: '/suppliers', initialEntry: '/suppliers' });

describe('SuppliersPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(suppliersApi.list).mockResolvedValue({
      content: [globex],
      page: 0,
      size: 20,
      totalElements: 1,
      totalPages: 1,
    });
  });

  it('lists suppliers with contact details and status', async () => {
    renderSuppliersForRole('ROLE_EMPLOYEE');

    expect(await screen.findByText('Globex Components')).toBeInTheDocument();
    expect(screen.getByText('Hank Scorpio')).toBeInTheDocument();
    expect(screen.getByText('sales@globex.example')).toBeInTheDocument();
    expect(screen.getByText('Active')).toBeInTheDocument();
    expect(suppliersApi.list).toHaveBeenCalledWith(
      expect.objectContaining({ page: 0, size: 20, sort: 'name,asc' }),
    );
  });

  it('hides create, edit, and delete controls for ROLE_EMPLOYEE', async () => {
    renderSuppliersForRole('ROLE_EMPLOYEE');

    expect(await screen.findByText('Globex Components')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Add supplier' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Edit Globex Components' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Remove Globex Components' })).not.toBeInTheDocument();
  });

  it('sends the debounced search term to the API', async () => {
    const user = userEvent.setup();
    renderSuppliersForRole('ROLE_EMPLOYEE');
    await screen.findByText('Globex Components');

    await user.type(screen.getByLabelText('Supplier name'), 'glo');

    await waitFor(() =>
      expect(suppliersApi.list).toHaveBeenCalledWith(expect.objectContaining({ search: 'glo', page: 0 })),
    );
  });

  it('validates the create form before calling the API', async () => {
    const user = userEvent.setup();
    renderSuppliersForRole('ROLE_ADMIN');
    await screen.findByText('Globex Components');

    await user.click(screen.getByRole('button', { name: 'Add supplier' }));
    const dialog = await screen.findByRole('dialog');
    await user.type(within(dialog).getByLabelText('Email (optional)'), 'not-an-email');
    await user.click(within(dialog).getByRole('button', { name: 'Add supplier' }));

    expect(await within(dialog).findByText('Enter a name')).toBeInTheDocument();
    expect(within(dialog).getByText('This is not a complete email address')).toBeInTheDocument();
    expect(suppliersApi.create).not.toHaveBeenCalled();
  });

  it('creates a supplier, omitting blank optional fields', async () => {
    const user = userEvent.setup();
    vi.mocked(suppliersApi.create).mockResolvedValue({ ...globex, id: 4, name: 'Initech' });

    renderSuppliersForRole('ROLE_ADMIN');
    await screen.findByText('Globex Components');

    await user.click(screen.getByRole('button', { name: 'Add supplier' }));
    const dialog = await screen.findByRole('dialog');
    await user.type(within(dialog).getByLabelText('Name'), 'Initech');
    await user.type(within(dialog).getByLabelText('Phone (optional)'), '555-0199');
    await user.click(within(dialog).getByRole('button', { name: 'Add supplier' }));

    await waitFor(() =>
      expect(suppliersApi.create).toHaveBeenCalledWith({
        name: 'Initech',
        contactPerson: undefined,
        email: undefined,
        phone: '555-0199',
        address: undefined,
      }),
    );
    expect(await screen.findByText('Supplier added')).toBeInTheDocument();
  });

  it('pre-fills the edit form and saves changes', async () => {
    const user = userEvent.setup();
    vi.mocked(suppliersApi.update).mockResolvedValue({ ...globex, name: 'Globex Corp' });

    renderSuppliersForRole('ROLE_ADMIN');
    await user.click(await screen.findByRole('button', { name: 'Edit Globex Components' }));

    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Edit supplier')).toBeInTheDocument();
    const nameInput = within(dialog).getByLabelText('Name');
    expect(nameInput).toHaveValue('Globex Components');
    expect(within(dialog).getByLabelText('Email (optional)')).toHaveValue('sales@globex.example');

    await user.clear(nameInput);
    await user.type(nameInput, 'Globex Corp');
    await user.click(within(dialog).getByRole('button', { name: 'Save supplier' }));

    await waitFor(() =>
      expect(suppliersApi.update).toHaveBeenCalledWith(3, expect.objectContaining({ name: 'Globex Corp' })),
    );
    expect(await screen.findByText('Supplier saved')).toBeInTheDocument();
  });

  it('deactivates a supplier after confirmation', async () => {
    const user = userEvent.setup();
    vi.mocked(suppliersApi.remove).mockResolvedValue(undefined);

    renderSuppliersForRole('ROLE_ADMIN');
    await user.click(await screen.findByRole('button', { name: 'Remove Globex Components' }));

    const dialog = await screen.findByRole('dialog', { name: 'Remove Globex Components?' });
    await user.click(within(dialog).getByRole('button', { name: 'Remove supplier' }));

    await waitFor(() => expect(suppliersApi.remove).toHaveBeenCalled());
    expect(vi.mocked(suppliersApi.remove).mock.calls[0][0]).toBe(3);
    expect(await screen.findByText('Supplier removed')).toBeInTheDocument();
  });

  it('shows the API error when a supplier cannot be deleted', async () => {
    const user = userEvent.setup();
    vi.mocked(suppliersApi.remove).mockRejectedValue(new Error('Supplier has active products'));

    renderSuppliersForRole('ROLE_ADMIN');
    await user.click(await screen.findByRole('button', { name: 'Remove Globex Components' }));

    const dialog = await screen.findByRole('dialog', { name: 'Remove Globex Components?' });
    await user.click(within(dialog).getByRole('button', { name: 'Remove supplier' }));

    expect(await screen.findByText('Supplier has active products')).toBeInTheDocument();
  });

  it('opens a supplier with what is short and what was ordered, without amounts for employees', async () => {
    const user = userEvent.setup();
    vi.mocked(suppliersApi.getById).mockResolvedValue(globex);
    vi.mocked(suppliersApi.getReorderSuggestions).mockResolvedValue([
      { productId: 10, sku: 'CAB-010', name: 'HDMI Cable', categoryId: 1, categoryName: 'Accessories', currentQuantity: 2, reorderLevel: 10, suggestedOrderQuantity: 18, costPrice: null },
    ]);
    vi.mocked(purchaseOrdersApi.list).mockResolvedValue(page([{ ...makePurchaseOrder(), itemCount: 2, totalCost: null }]));
    renderSuppliersForRole('ROLE_EMPLOYEE');
    await user.click(await screen.findByRole('button', { name: 'Globex Components' }));

    const panel = within(await screen.findByRole('dialog', { name: 'Globex Components' }));
    expect(screen.getByLabelText('Address')).toHaveTextContent('/suppliers?supplier=3');
    expect(await panel.findByText('1 product needs stock')).toBeInTheDocument();
    expect(panel.getByText('1 Cypress Creek')).toBeInTheDocument();
    expect(await panel.findByRole('link', { name: 'PO-20261211-0007' })).toHaveAttribute('href', '/purchase-orders/7?supplier=3');
    expect(panel.getByRole('link', { name: 'Reorder' })).toHaveAttribute('href', '/reorder-suggestions?supplierId=3');
    expect(panel.queryByRole('button', { name: 'Edit' })).not.toBeInTheDocument();
    expect(document.body).not.toHaveTextContent(/₹|—/);
  });
});
