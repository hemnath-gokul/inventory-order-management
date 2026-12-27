import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { customersApi } from '../api/customersApi';
import { ordersApi } from '../api/ordersApi';
import type { CustomerResponse, OrderSummaryResponse, RoleName } from '../api/types';
import { CustomersPage } from '../pages/CustomersPage';
import { page, renderPage } from '../test/purchaseOrderTestUtils';

vi.mock('../api/customersApi', () => ({ customersApi: { list: vi.fn(), getById: vi.fn(), update: vi.fn(), remove: vi.fn() } }));
vi.mock('../api/ordersApi', () => ({ ordersApi: { list: vi.fn() } }));

const asha: CustomerResponse = {
  id: 5, name: 'Asha Rao', email: 'asha@example.com', phone: null, address: null, active: true, createdAt: '', updatedAt: '',
};
const order = { id: 17, orderNumber: 'ORD-17', customerName: 'Asha Rao', status: 'PENDING', total: 55, createdAt: '2026-12-01T10:00:00' } as OrderSummaryResponse;

const show = (role: RoleName, initialEntry = '/customers') => renderPage(<CustomersPage />, { role, path: '/customers', initialEntry });

describe('CustomersPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(customersApi.list).mockResolvedValue(page([asha]));
    vi.mocked(customersApi.getById).mockResolvedValue(asha);
    vi.mocked(ordersApi.list).mockResolvedValue({ ...page([order]), totalElements: 7 });
  });

  it('lets an employee add and edit, but not remove', async () => {
    show('ROLE_EMPLOYEE');
    expect(await screen.findByRole('button', { name: 'Edit Asha Rao' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Add customer' })).toBeEnabled();
    expect(screen.queryByRole('button', { name: 'Remove Asha Rao' })).not.toBeInTheDocument();
  });

  it('removes a customer only after a question', async () => {
    const user = userEvent.setup();
    vi.mocked(customersApi.remove).mockResolvedValue(undefined);
    show('ROLE_ADMIN');
    await user.click(await screen.findByRole('button', { name: 'Remove Asha Rao' }));
    const question = within(await screen.findByRole('dialog', { name: 'Remove Asha Rao?' }));
    expect(customersApi.remove).not.toHaveBeenCalled();
    await user.click(question.getByRole('button', { name: 'Remove customer' }));
    await waitFor(() => expect(vi.mocked(customersApi.remove).mock.calls[0][0]).toBe(5));
    expect(await screen.findByText('Customer removed')).toBeInTheDocument();
  });

  it('lets the demo look, but change nothing', async () => {
    const user = userEvent.setup();
    show('ROLE_DEMO');
    for (const name of ['Edit Asha Rao', 'Remove Asha Rao', 'Add customer']) {
      const button = await screen.findByRole('button', { name });
      expect(button).toHaveAttribute('aria-disabled', 'true');
      await user.click(button);
    }
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('opens a customer with the latest orders, and can edit it there', async () => {
    const user = userEvent.setup();
    vi.mocked(customersApi.update).mockResolvedValue({ ...asha, phone: '98765' });
    show('ROLE_EMPLOYEE', '/customers?search=asha');
    await user.click(await screen.findByRole('button', { name: 'Asha Rao' }));
    expect(screen.getByLabelText('Address')).toHaveTextContent('/customers?search=asha&customer=5');
    const panel = within(await screen.findByRole('dialog', { name: 'Asha Rao' }));
    expect(panel.getByRole('heading', { name: 'Orders you created' })).toBeInTheDocument();
    expect(await panel.findByRole('link', { name: 'ORD-17' })).toHaveAttribute('href', '/orders/17?customer=5');
    expect(panel.getByRole('link', { name: 'All 7 orders' })).toHaveAttribute('href', '/orders?customer=5');

    await user.click(panel.getByRole('button', { name: 'Edit' }));
    const form = within(await screen.findByRole('dialog', { name: 'Edit customer' }));
    await user.type(form.getByLabelText('Phone (optional)'), '98765');
    await user.click(form.getByRole('button', { name: 'Save customer' }));
    await waitFor(() => expect(customersApi.update).toHaveBeenCalledWith(5, expect.objectContaining({ name: 'Asha Rao', phone: '98765' })));
  });
});
