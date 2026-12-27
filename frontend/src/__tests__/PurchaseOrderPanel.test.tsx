import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { purchaseOrdersApi } from '../api/purchaseOrdersApi';
import type { PurchaseOrderResponse, RoleName } from '../api/types';
import { PurchaseOrdersPage } from '../pages/PurchaseOrdersPage';
import { makePurchaseOrder, page, renderPage } from '../test/purchaseOrderTestUtils';

vi.mock('../api/purchaseOrdersApi', () => ({
  purchaseOrdersApi: { list: vi.fn(), getById: vi.fn(), submit: vi.fn(), cancel: vi.fn(), receive: vi.fn() },
}));

/** Opens the address of the order, and returns its panel. */
async function openPanel(role: RoleName, order: PurchaseOrderResponse) {
  vi.mocked(purchaseOrdersApi.getById).mockResolvedValue(order);
  renderPage(<PurchaseOrdersPage />, {
    role,
    path: '/purchase-orders',
    initialEntry: `/purchase-orders/${order.id}?status=ORDERED`,
    withDetails: true,
  });
  return within(await screen.findByRole('dialog', { name: order.poNumber }));
}

async function openDelivery(role: RoleName, order = makePurchaseOrder()) {
  const panel = await openPanel(role, order);
  await userEvent.click(panel.getByRole('button', { name: 'Receive delivery' }));
  return within(await screen.findByRole('dialog', { name: 'Receive delivery' }));
}

const draft = makePurchaseOrder({
  status: 'DRAFT',
  items: makePurchaseOrder().items.map((i) => ({ ...i, quantityReceived: 0, remainingQuantity: i.quantityOrdered })),
});

describe('a purchase order', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(purchaseOrdersApi.list).mockResolvedValue(page([]));
  });

  it('can be marked as ordered or cancelled by an administrator while it is a draft, but not received', async () => {
    const user = userEvent.setup();
    vi.mocked(purchaseOrdersApi.submit).mockResolvedValue({ ...draft, status: 'ORDERED' });
    const panel = await openPanel('ROLE_ADMIN', draft);
    expect(panel.getByText('Draft')).toHaveAttribute('aria-current', 'step');
    expect(panel.getByRole('button', { name: 'Cancel purchase order' })).toBeInTheDocument();
    expect(panel.queryByRole('button', { name: 'Receive delivery' })).not.toBeInTheDocument();

    await user.click(panel.getByRole('button', { name: 'Mark as ordered' }));
    const question = within(await screen.findByRole('dialog', { name: 'Mark as ordered?' }));
    expect(question.getByText(/after Acme Components has the order/)).toBeInTheDocument();
    await user.click(question.getByRole('button', { name: 'Mark as ordered' }));
    await waitFor(() => expect(purchaseOrdersApi.submit).toHaveBeenCalledWith(7));
    expect(await screen.findByText(/now waits for the delivery/)).toBeInTheDocument();
  });

  it('is cancelled only after a question', async () => {
    const user = userEvent.setup();
    vi.mocked(purchaseOrdersApi.cancel).mockResolvedValue({ ...draft, status: 'CANCELLED' });
    const panel = await openPanel('ROLE_ADMIN', draft);
    await user.click(panel.getByRole('button', { name: 'Cancel purchase order' }));
    await user.click(await screen.findByRole('button', { name: 'Keep it' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Cancel this purchase order?' })).not.toBeInTheDocument());
    expect(purchaseOrdersApi.cancel).not.toHaveBeenCalled();

    await user.click(panel.getByRole('button', { name: 'Cancel purchase order' }));
    const question = within(await screen.findByRole('dialog', { name: 'Cancel this purchase order?' }));
    await user.click(question.getByRole('button', { name: 'Cancel purchase order' }));
    await waitFor(() => expect(purchaseOrdersApi.cancel).toHaveBeenCalledWith(7));
  });

  it('can be received by an employee, who has no other action', async () => {
    const panel = await openPanel('ROLE_EMPLOYEE', makePurchaseOrder());
    expect(panel.getByRole('button', { name: 'Receive delivery' })).toBeInTheDocument();
    expect(panel.queryByRole('button', { name: 'Cancel purchase order' })).not.toBeInTheDocument();
    expect(panel.queryByRole('button', { name: 'Mark as ordered' })).not.toBeInTheDocument();
    expect(panel.getByText('5 of 30 units')).toBeInTheDocument();
  });

  it('offers an employee nothing while it is a draft', async () => {
    const panel = await openPanel('ROLE_EMPLOYEE', draft);
    expect(panel.getAllByRole('button').map((button) => button.getAttribute('aria-label'))).toEqual(['Close']);
  });

  it('shows employees the quantities without any amount', async () => {
    const order = makePurchaseOrder();
    const panel = await openPanel('ROLE_EMPLOYEE', {
      ...order,
      totalCost: null,
      items: order.items.map((item) => ({ ...item, unitCost: null, lineTotal: null })),
    });
    expect(panel.getByText('HDMI Cable')).toBeInTheDocument();
    expect(panel.getByRole('columnheader', { name: 'Got / ordered' })).toBeInTheDocument();
    expect(panel.queryByRole('columnheader', { name: /cost/i })).not.toBeInTheDocument();
    expect(panel.queryByText('Total cost')).not.toBeInTheDocument();
    expect(document.body).not.toHaveTextContent('₹');
  });

  it('shows the demo every amount, but lets it change nothing', async () => {
    const user = userEvent.setup();
    const panel = await openPanel('ROLE_DEMO', makePurchaseOrder());
    expect(panel.getByText('₹1,050.00')).toBeInTheDocument();
    expect(panel.getByText('CAB-010, ₹2.50 each')).toBeInTheDocument();
    expect(panel.getByText('₹50.00')).toBeInTheDocument();
    const receive = panel.getByRole('button', { name: 'Receive delivery' });
    expect(receive).toHaveAttribute('aria-disabled', 'true');
    await user.click(receive);
    expect(screen.queryByRole('dialog', { name: 'Receive delivery' })).not.toBeInTheDocument();
  });

  it('cannot be cancelled once something has arrived', async () => {
    const panel = await openPanel('ROLE_ADMIN', makePurchaseOrder());
    expect(panel.getByRole('button', { name: 'Receive delivery' })).toBeInTheDocument();
    expect(panel.queryByRole('button', { name: 'Cancel purchase order' })).not.toBeInTheDocument();
  });

  it('closes to the same list, and an address without a number asks for nothing', async () => {
    const user = userEvent.setup();
    const panel = await openPanel('ROLE_ADMIN', makePurchaseOrder());
    await user.click(panel.getByRole('button', { name: 'Close' }));
    expect(screen.getByLabelText('Address')).toHaveTextContent(/^\/purchase-orders\?status=ORDERED$/);

    vi.mocked(purchaseOrdersApi.getById).mockClear();
    renderPage(<PurchaseOrdersPage />, { role: 'ROLE_ADMIN', path: '/purchase-orders', initialEntry: '/purchase-orders/abc', withDetails: true });
    expect(await screen.findByText('There is no purchase order with this address.')).toBeInTheDocument();
    expect(purchaseOrdersApi.getById).not.toHaveBeenCalled();
  });
});

describe('a delivery', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(purchaseOrdersApi.list).mockResolvedValue(page([]));
  });

  it('may be a part of the order, and skips products left at zero', async () => {
    const user = userEvent.setup();
    vi.mocked(purchaseOrdersApi.receive).mockResolvedValue(makePurchaseOrder());
    const dialog = await openDelivery('ROLE_EMPLOYEE');
    const cable = dialog.getByRole('spinbutton', { name: 'Arrived now, HDMI Cable' });
    const monitor = dialog.getByRole('spinbutton', { name: 'Arrived now, 27in Monitor' });
    // Each line starts with what is still open.
    expect(cable).toHaveValue(15);
    expect(monitor).toHaveValue(10);

    await user.clear(cable);
    await user.type(cable, '16');
    expect(dialog.getByText('Only 15 open')).toBeInTheDocument();
    await user.click(dialog.getByRole('button', { name: 'Receive delivery' }));
    expect(cable).toHaveFocus();
    expect(purchaseOrdersApi.receive).not.toHaveBeenCalled();

    await user.clear(cable);
    await user.type(cable, '6');
    await user.clear(monitor);
    await user.type(monitor, '0');
    await user.click(dialog.getByRole('button', { name: 'Receive delivery' }));
    await waitFor(() => expect(purchaseOrdersApi.receive).toHaveBeenCalledWith(7, { items: [{ productId: 10, quantity: 6 }] }));
    expect(await screen.findByText(/The rest of PO-20261211-0007 stays open/)).toBeInTheDocument();
  });

  it('refuses text the browser cannot read instead of skipping the line', async () => {
    const user = userEvent.setup();
    const dialog = await openDelivery('ROLE_EMPLOYEE');
    const cable = dialog.getByRole('spinbutton', { name: 'Arrived now, HDMI Cable' });

    // Browsers give '' for text such as "2e", although it is still visible in the field.
    Object.defineProperty(cable, 'validity', { value: { badInput: true } });
    fireEvent.input(cable, { target: { value: '' } });
    expect(dialog.getByText('Whole number, 0 or more')).toBeInTheDocument();
    await user.click(dialog.getByRole('button', { name: 'Receive delivery' }));
    expect(purchaseOrdersApi.receive).not.toHaveBeenCalled();
  });

  it('needs at least one product', async () => {
    const user = userEvent.setup();
    const dialog = await openDelivery('ROLE_EMPLOYEE');
    for (const field of dialog.getAllByRole('spinbutton')) await user.clear(field);
    await user.click(dialog.getByRole('button', { name: 'Receive delivery' }));
    expect(dialog.getByText('Enter at least one product that arrived.')).toBeInTheDocument();
    expect(purchaseOrdersApi.receive).not.toHaveBeenCalled();
  });

  it('stays open with the reason when the server refuses it, and shows what is open now', async () => {
    const user = userEvent.setup();
    const message = 'Only ORDERED purchase orders can be received. Current status: CANCELLED';
    vi.mocked(purchaseOrdersApi.receive).mockRejectedValue({ isAxiosError: true, response: { data: { message } } });
    const dialog = await openDelivery('ROLE_ADMIN');
    const order = makePurchaseOrder();
    vi.mocked(purchaseOrdersApi.getById).mockResolvedValue({
      ...order,
      items: [{ ...order.items[0], quantityReceived: 20, remainingQuantity: 0 }, order.items[1]],
    });
    await user.click(dialog.getByRole('button', { name: 'Receive delivery' }));

    expect(await dialog.findByText(message)).toBeInTheDocument();
    // Somebody else has received the cables meanwhile.
    await waitFor(() => expect(dialog.queryByRole('spinbutton', { name: 'Arrived now, HDMI Cable' })).not.toBeInTheDocument());
  });
});
