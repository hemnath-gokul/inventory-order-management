import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen } from '@testing-library/react';
import { Link, MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { notificationsApi } from '../api/notificationsApi';
import { NotificationsBell } from '../components/NotificationsBell';

vi.mock('../hooks/usePermissions', () => ({ usePermissions: () => ({ isReadOnly: true }) }));
vi.mock('../hooks/useToast', () => ({ useToast: () => ({ showError: vi.fn() }) }));

describe('NotificationsBell', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('refreshes the count when the page changes, never on a timer', async () => {
    vi.useFakeTimers();
    const getCount = vi.spyOn(notificationsApi, 'getUnreadCount').mockResolvedValue({ unreadCount: 3 });
    render(
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter>
          <NotificationsBell />
          <Link to="/orders">Orders</Link>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    await act(() => vi.advanceTimersByTimeAsync(60 * 60_000));
    expect(getCount).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: 'Open notifications (3 unread)' })).toBeInTheDocument();

    act(() => screen.getByRole('link', { name: 'Orders' }).click());
    await act(() => vi.advanceTimersByTimeAsync(100));
    expect(getCount).toHaveBeenCalledTimes(2);
  });
});
