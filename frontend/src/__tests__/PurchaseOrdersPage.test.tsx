import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { purchaseOrdersApi } from '../api/purchaseOrdersApi';
import { suppliersApi } from '../api/suppliersApi';
import { PurchaseOrdersPage } from '../pages/PurchaseOrdersPage';
import { page, renderPage } from '../test/purchaseOrderTestUtils';

vi.mock('../api/purchaseOrdersApi', () => ({ purchaseOrdersApi: { list: vi.fn() } }));
vi.mock('../api/suppliersApi', () => ({ suppliersApi: { list: vi.fn() } }));

const renderList = (role: 'ROLE_ADMIN' | 'ROLE_EMPLOYEE') =>
  renderPage(<PurchaseOrdersPage />, { role, path: '/purchase-orders', initialEntry: '/purchase-orders' });

describe('PurchaseOrdersPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(suppliersApi.list).mockResolvedValue(page([]));
    vi.mocked(purchaseOrdersApi.list).mockResolvedValue(
      page([
        {
          id: 7,
          poNumber: 'PO-20261211-0007',
          supplierId: 3,
          supplierName: 'Acme Components',
          status: 'DRAFT' as const,
          expectedDate: '2026-12-20',
          itemCount: 2,
          totalCost: 1050,
          createdByEmail: 'admin@inventory.local',
          createdAt: '2026-12-11T09:00:00',
        },
      ]),
    );
  });

  it('lists purchase orders and opens the detail page on row click', async () => {
    const user = userEvent.setup();
    renderList('ROLE_ADMIN');

    expect(await screen.findByText('PO-20261211-0007')).toBeInTheDocument();
    expect(screen.getByText('Acme Components')).toBeInTheDocument();
    expect(screen.getByText('Draft')).toBeInTheDocument();
    expect(screen.getByText('$1,050.00')).toBeInTheDocument();
    expect(screen.getByText('Dec 20, 2026')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'New Purchase Order' })).toHaveAttribute('href', '/purchase-orders/new');

    await user.click(screen.getByText('Acme Components'));
    expect(screen.getByTestId('location-path')).toHaveTextContent('/purchase-orders/7');
  });

  it('hides the create button for employees', async () => {
    renderList('ROLE_EMPLOYEE');
    expect(await screen.findByText('PO-20261211-0007')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'New Purchase Order' })).not.toBeInTheDocument();
  });

  it('sends the status filter to the API', async () => {
    const user = userEvent.setup();
    renderList('ROLE_ADMIN');
    await screen.findByText('PO-20261211-0007');

    await user.click(screen.getByRole('combobox', { name: 'Status' }));
    await user.click(await screen.findByRole('option', { name: 'Ordered' }));

    expect(vi.mocked(purchaseOrdersApi.list).mock.lastCall?.[0]).toMatchObject({
      status: 'ORDERED',
      page: 0,
      sort: 'createdAt,desc',
    });
  });
});
