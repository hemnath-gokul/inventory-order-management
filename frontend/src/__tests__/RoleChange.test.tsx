import axios, { AxiosError, type InternalAxiosRequestConfig } from 'axios';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../App';
import { axiosClient, setInMemoryToken } from '../api/axiosClient';
import type { RoleName } from '../api/types';
import { loadAllPages } from '../test/loadAllPages';

/** The whole application with a pretend server that answers each role the way the real one does. */
const account = (role: RoleName) => ({ id: 1, fullName: 'Asha Rao', email: 'asha@example.test', role });
const page = (content: unknown[]) => ({ content, page: 0, size: 20, totalElements: content.length, totalPages: 1 });
const send = vi.fn();
let role: RoleName;

function reply(config: InternalAxiosRequestConfig) {
  const url = config.url ?? '';
  const isEmployee = role === 'ROLE_EMPLOYEE';
  if (url === '/api/auth/me') return account(role);
  if (url.includes('unread-count')) return { unreadCount: 0 };
  if (url.startsWith('/api/reports/') && url !== '/api/reports/low-stock') {
    if (isEmployee) {
      const refused = { data: { message: 'Access denied' }, status: 403, statusText: '', headers: {}, config };
      throw new AxiosError('Status 403', 'ERR_BAD_REQUEST', config, undefined, refused);
    }
    return url === '/api/reports/inventory-valuation' ? page([]) : [];
  }
  if (url === '/api/purchase-orders') {
    return page([
      {
        id: 7, poNumber: 'PO-7', supplierId: 3, supplierName: 'Acme', status: 'ORDERED', expectedDate: '2026-12-20',
        itemCount: 2, totalCost: isEmployee ? null : 4321, createdByEmail: 'x@example.test', createdAt: '2026-12-11T09:00:00',
      },
    ]);
  }
  return page([]);
}

const profileChecks = () => send.mock.calls.filter(([config]) => config.url === '/api/auth/me').length;

beforeAll(loadAllPages, 60_000);

describe('an administrator becomes an employee while the app is open', () => {
  beforeEach(() => {
    role = 'ROLE_ADMIN';
    sessionStorage.clear();
    setInMemoryToken(null);
    sessionStorage.setItem('stockledger_access_token', 'token-of-asha');
    sessionStorage.setItem('stockledger_user', JSON.stringify(account('ROLE_ADMIN')));
    window.history.pushState({}, '', '/purchase-orders');
    vi.spyOn(axios, 'get').mockResolvedValue({ data: { status: 'UP' } });
    send.mockReset().mockImplementation(async (config) => ({
      data: reply(config), status: 200, statusText: '', headers: {}, config,
    }));
    axiosClient.defaults.adapter = send;
  });

  it('removes what was loaded before as soon as the server refuses a page', async () => {
    const user = userEvent.setup();
    render(<App />);
    expect(await screen.findByText('₹4,321.00')).toBeInTheDocument();

    role = 'ROLE_EMPLOYEE';
    await user.click(screen.getAllByRole('link', { name: 'Reports' })[0]);
    await screen.findByRole('heading', { name: /Reports/ });
    await waitFor(() => expect(screen.queryByRole('tab', { name: 'Inventory Valuation' })).not.toBeInTheDocument());

    // The next answer never arrives, so an amount on the screen could only come from before.
    send.mockImplementation(() => new Promise(() => {}));
    await user.click(screen.getAllByRole('link', { name: 'Purchase orders' })[0]);
    expect(await screen.findByRole('heading', { name: 'Purchase orders' })).toBeInTheDocument();
    expect(document.body).not.toHaveTextContent('4,321');
    expect(screen.queryByText('PO-7')).not.toBeInTheDocument();
    expect(JSON.parse(sessionStorage.getItem('stockledger_user') ?? '{}').role).toBe('ROLE_EMPLOYEE');
  });

  it('asks for the profile once when several answers are refused together, and not again', async () => {
    const user = userEvent.setup();
    render(<App />);
    await screen.findByText('₹4,321.00');
    const before = profileChecks();

    role = 'ROLE_EMPLOYEE';
    await user.click(screen.getAllByRole('link', { name: 'Dashboard' })[0]);
    await waitFor(() => expect(screen.queryByText('Inventory Value')).not.toBeInTheDocument());
    await waitFor(() => expect(profileChecks()).toBe(before + 1));
    await user.click(screen.getAllByRole('link', { name: 'Purchase orders' })[0]);
    expect(await screen.findByText('PO-7')).toBeInTheDocument();
    expect(profileChecks()).toBe(before + 1);
  });
});
