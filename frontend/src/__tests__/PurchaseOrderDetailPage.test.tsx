import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { purchaseOrdersApi } from '../api/purchaseOrdersApi';
import type { PurchaseOrderResponse, RoleName } from '../api/types';
import { PurchaseOrderDetailPage } from '../pages/PurchaseOrderDetailPage';
import { makePurchaseOrder, renderPage } from '../test/purchaseOrderTestUtils';

vi.mock('../api/purchaseOrdersApi', () => ({
  purchaseOrdersApi: { getById: vi.fn(), submit: vi.fn(), cancel: vi.fn(), receive: vi.fn() },
}));

function renderDetail(role: RoleName, po: PurchaseOrderResponse) {
  vi.mocked(purchaseOrdersApi.getById).mockResolvedValue(po);
  return renderPage(<PurchaseOrderDetailPage />, {
    role,
    path: '/purchase-orders/:id',
    initialEntry: `/purchase-orders/${po.id}`,
  });
}

describe('PurchaseOrderDetailPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('lets an admin mark a draft as ordered or cancel it, but not receive', async () => {
    const user = userEvent.setup();
    const draft = makePurchaseOrder({
      status: 'DRAFT',
      items: makePurchaseOrder().items.map((i) => ({ ...i, quantityReceived: 0, remainingQuantity: i.quantityOrdered })),
    });
    vi.mocked(purchaseOrdersApi.submit).mockResolvedValue({ ...draft, status: 'ORDERED' });
    renderDetail('ROLE_ADMIN', draft);

    expect(await screen.findByText('Acme Components')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Cancel PO' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Receive Stock' })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Mark as Ordered' }));
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Mark as Ordered' }));

    await waitFor(() => expect(purchaseOrdersApi.submit).toHaveBeenCalledWith(7));
  });

  it('shows receive but no admin actions to employees on an ordered PO', async () => {
    renderDetail('ROLE_EMPLOYEE', makePurchaseOrder());

    expect(await screen.findByRole('button', { name: 'Receive Stock' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Cancel PO' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Mark as Ordered' })).not.toBeInTheDocument();
    expect(screen.getByText('5 of 30 units (17%)')).toBeInTheDocument();
  });

  it('shows employees the lines and quantities without amounts', async () => {
    const po = makePurchaseOrder();
    renderDetail('ROLE_EMPLOYEE', {
      ...po,
      totalCost: null,
      items: po.items.map((item) => ({ ...item, unitCost: null, lineTotal: null })),
    });

    expect(await screen.findByText('HDMI Cable')).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: 'Remaining' })).toBeInTheDocument();
    expect(screen.queryByRole('columnheader', { name: /cost|total/i })).not.toBeInTheDocument();
    expect(screen.queryByText('Total Cost')).not.toBeInTheDocument();
    expect(document.body).not.toHaveTextContent('₹');
  });

  it('keeps every amount for the demo account', async () => {
    renderDetail('ROLE_DEMO', makePurchaseOrder());
    expect(await screen.findByText('₹1,050.00')).toBeInTheDocument();
    expect(screen.getByText('₹2.50')).toBeInTheDocument();
    expect(screen.getByText('₹50.00')).toBeInTheDocument();
  });

  it('hides cancel once items have been received', async () => {
    renderDetail('ROLE_ADMIN', makePurchaseOrder());
    expect(await screen.findByRole('button', { name: 'Receive Stock' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Cancel PO' })).not.toBeInTheDocument();
  });

  it('receives a partial delivery and skips lines left at zero', async () => {
    const user = userEvent.setup();
    const po = makePurchaseOrder();
    vi.mocked(purchaseOrdersApi.receive).mockResolvedValue(po);
    renderDetail('ROLE_EMPLOYEE', po);

    await user.click(await screen.findByRole('button', { name: 'Receive Stock' }));
    const dialog = await screen.findByRole('dialog');

    const cableQty = within(dialog).getByRole('spinbutton', { name: 'Quantity to receive for HDMI Cable' });
    const monitorQty = within(dialog).getByRole('spinbutton', { name: 'Quantity to receive for 27in Monitor' });
    // Defaults to the remaining quantity on each line.
    expect(cableQty).toHaveValue(15);
    expect(monitorQty).toHaveValue(10);

    await user.clear(cableQty);
    await user.type(cableQty, '16');
    expect(within(dialog).getByText('Max 15')).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: /^Receive \d+ units?$/ })).toBeDisabled();

    await user.clear(cableQty);
    await user.type(cableQty, '6');
    await user.clear(monitorQty);
    await user.type(monitorQty, '0');
    await user.click(within(dialog).getByRole('button', { name: 'Receive 6 units' }));

    await waitFor(() =>
      expect(purchaseOrdersApi.receive).toHaveBeenCalledWith(7, { items: [{ productId: 10, quantity: 6 }] }),
    );
  });

  it('refuses text the browser cannot read instead of skipping the line', async () => {
    const user = userEvent.setup();
    renderDetail('ROLE_EMPLOYEE', makePurchaseOrder());
    await user.click(await screen.findByRole('button', { name: 'Receive Stock' }));
    const dialog = await screen.findByRole('dialog');
    const cableQty = within(dialog).getByRole('spinbutton', { name: 'Quantity to receive for HDMI Cable' });

    // Browsers give '' for text such as "2e", although it is still visible in the field.
    Object.defineProperty(cableQty, 'validity', { value: { badInput: true } });
    fireEvent.input(cableQty, { target: { value: '' } });

    expect(within(dialog).getByText('Whole number, 0 or more')).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: /^Receive \d+ units?$/ })).toBeDisabled();
  });

  it('keeps the receive dialog open and shows the server error', async () => {
    const user = userEvent.setup();
    vi.mocked(purchaseOrdersApi.receive).mockRejectedValue({
      isAxiosError: true,
      response: { data: { message: 'Only ORDERED purchase orders can be received. Current status: CANCELLED' } },
    });
    renderDetail('ROLE_ADMIN', makePurchaseOrder());

    await user.click(await screen.findByRole('button', { name: 'Receive Stock' }));
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Receive 25 units' }));

    expect(
      await within(dialog).findByText('Only ORDERED purchase orders can be received. Current status: CANCELLED'),
    ).toBeInTheDocument();
  });
});
