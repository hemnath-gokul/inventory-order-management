import { act, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Link } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { notificationsApi } from '../api/notificationsApi';
import { productsApi } from '../api/productsApi';
import type { NotificationResponse, ProductResponse, RoleName } from '../api/types';
import { NotificationsBell } from '../components/NotificationsBell';
import { page, renderPage } from '../test/purchaseOrderTestUtils';

const cable: NotificationResponse = {
  id: 8, type: 'LOW_STOCK', productId: 10, sku: 'CAB-010', productName: 'HDMI Cable', read: false, createdAt: '2026-12-01T10:00:00',
  message: 'Low stock alert for HDMI Cable (CAB-010): 2 remaining (reorder level: 10)',
};

describe('NotificationsBell', () => {
  let getCount: ReturnType<typeof vi.spyOn>;
  beforeEach(() => {
    getCount = vi.spyOn(notificationsApi, 'getUnreadCount').mockResolvedValue({ unreadCount: 3 });
    vi.spyOn(notificationsApi, 'list').mockResolvedValue(page([cable]));
    vi.spyOn(notificationsApi, 'markAsRead').mockResolvedValue(cable);
    vi.spyOn(notificationsApi, 'markAllAsRead').mockResolvedValue(undefined as never);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('refreshes the count when the page changes, never on a timer', async () => {
    vi.useFakeTimers();
    renderPage(<><NotificationsBell /><Link to="/start/two">Next</Link></>, { role: 'ROLE_ADMIN', path: '/start/*', initialEntry: '/start' });
    await act(() => vi.advanceTimersByTimeAsync(60 * 60_000));
    expect(getCount).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: 'Open notifications (3 unread)' })).toBeInTheDocument();

    act(() => screen.getByRole('link', { name: 'Next' }).click());
    await act(() => vi.advanceTimersByTimeAsync(100));
    expect(getCount).toHaveBeenCalledTimes(2);
  });

  async function openList(role: RoleName) {
    renderPage(<NotificationsBell />, { role, path: '/start', initialEntry: '/start' });
    await userEvent.click(await screen.findByRole('button', { name: 'Open notifications (3 unread)' }));
    const list = within(await screen.findByRole('dialog', { name: 'Notifications' }));
    await list.findByText('2 left, reorder at 10');
    return list;
  }

  it('leads an administrator to the reorder page, and marks the message as read', async () => {
    const list = await openList('ROLE_ADMIN');
    await userEvent.click(list.getByRole('button', { name: 'Reorder HDMI Cable' }));
    expect(await screen.findByTestId('location-path')).toHaveTextContent('/reorder-suggestions?product=10');
    expect(notificationsApi.markAsRead).toHaveBeenCalledWith(8, expect.anything());
  });

  it('lets an employee receive the product at once', async () => {
    vi.spyOn(productsApi, 'get').mockResolvedValue({ id: 10, name: 'HDMI Cable', quantity: 2, reorderLevel: 10 } as ProductResponse);
    const list = await openList('ROLE_EMPLOYEE');
    expect(list.queryByRole('button', { name: /Reorder/ })).not.toBeInTheDocument();
    await userEvent.click(list.getByRole('button', { name: 'Receive HDMI Cable' }));
    expect(within(await screen.findByRole('dialog', { name: 'Receive stock' })).getByText('HDMI Cable')).toBeInTheDocument();
  });

  it('marks one or all as read, and shows only the unread ones', async () => {
    const list = await openList('ROLE_ADMIN');
    await userEvent.click(list.getByRole('button', { name: 'Mark HDMI Cable as read' }));
    expect(notificationsApi.markAsRead).toHaveBeenCalledTimes(1);
    await userEvent.click(list.getByRole('button', { name: 'Mark all as read' }));
    expect(notificationsApi.markAllAsRead).toHaveBeenCalledTimes(1);
    vi.mocked(notificationsApi.list).mockResolvedValue(page([]));
    await userEvent.click(list.getByRole('button', { name: 'Unread' }));
    expect(await list.findByText('You have read everything')).toBeInTheDocument();
    expect(notificationsApi.list).toHaveBeenLastCalledWith(expect.objectContaining({ unreadOnly: true }));
  });

  it('changes nothing for the demo', async () => {
    const list = await openList('ROLE_DEMO');
    expect(list.queryByRole('button', { name: /^Mark HDMI/ })).not.toBeInTheDocument();
    await userEvent.click(list.getByRole('button', { name: 'Mark all as read' }));
    await userEvent.click(list.getByRole('button', { name: 'HDMI Cable' }));
    expect(await screen.findByTestId('location-path')).toHaveTextContent('/products?product=10');
    expect(notificationsApi.markAsRead).not.toHaveBeenCalled();
    expect(notificationsApi.markAllAsRead).not.toHaveBeenCalled();
  });
});
