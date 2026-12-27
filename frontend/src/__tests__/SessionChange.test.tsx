import axios, { type InternalAxiosRequestConfig } from 'axios';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../App';
import { axiosClient, getInMemoryToken, setInMemoryToken } from '../api/axiosClient';
import { markServerUnreachable } from '../api/serverStatus';
import { AuthProvider } from '../context/AuthContext';
import { useAuth } from '../hooks/useAuth';
import { loadAllPages } from '../test/loadAllPages';

/** The whole application with a pretend server. Only the network is replaced. */
const users = {
  anna: { id: 1, fullName: 'Anna Admin', email: 'anna@example.test', role: 'ROLE_ADMIN' },
  ben: { id: 2, fullName: 'Ben Employee', email: 'ben@example.test', role: 'ROLE_EMPLOYEE' },
};
const product = {
  id: 5, sku: 'HUB-005', name: 'USB-C Dock', unitPrice: 50, costPrice: 25, quantity: 9, reorderLevel: 1, active: true,
};
const page = (content: unknown[]) => ({ content, page: 0, size: 20, totalElements: content.length, totalPages: 1 });

const health = vi.spyOn(axios, 'get');
const send = vi.fn();
let wakeServer: () => void;

function letServerSleep() {
  health.mockReturnValue(new Promise((resolve) => (wakeServer = () => resolve({ data: { status: 'UP' } }))));
  markServerUnreachable();
}

function reply(config: InternalAxiosRequestConfig) {
  const url = config.url ?? '';
  const who = String(config.headers.Authorization ?? '').includes('ben') ? users.ben : users.anna;
  if (url === '/api/auth/login') {
    const name = JSON.parse(config.data).email.split('@')[0] as keyof typeof users;
    return { accessToken: `token-of-${name}`, tokenType: 'Bearer', expiresIn: 1, user: users[name] };
  }
  if (url === '/api/auth/demo') return { enabled: false };
  if (url === '/api/auth/me') return who;
  if (url === '/api/products') return page([product]);
  if (url === '/api/orders' && config.method === 'post') return { id: 9, orderNumber: 'ORD-9', items: [] };
  if (url.includes('unread-count')) return { unreadCount: 0 };
  return page([]);
}

const orders = () => send.mock.calls.map(([config]) => config).filter((c) => c.method === 'post' && c.url === '/api/orders');

async function signIn(user: ReturnType<typeof userEvent.setup>, name: string) {
  await user.type(await screen.findByLabelText(/email/i), `${name}@example.test`);
  await user.type(screen.getByLabelText(/^password/i), 'Password123');
  await user.click(screen.getByRole('button', { name: /^sign in$/i }));
}

async function fillCart(user: ReturnType<typeof userEvent.setup>) {
  await user.click(await screen.findByRole('button', { name: 'Add' }));
  return screen.findByRole('button', { name: 'Place Order' });
}

beforeAll(loadAllPages, 60_000);

describe('changing the user while the server is waking', () => {
  beforeEach(() => {
    sessionStorage.clear();
    setInMemoryToken(null);
    sessionStorage.setItem('stockledger_access_token', 'token-of-anna');
    sessionStorage.setItem('stockledger_user', JSON.stringify(users.anna));
    window.history.pushState({}, '', '/orders/new');
    health.mockReset().mockResolvedValue({ data: { status: 'UP' } });
    send.mockReset().mockImplementation(async (config) => ({
      data: reply(config), status: 200, statusText: '', headers: {}, config,
    }));
    axiosClient.defaults.adapter = send;
  });

  it('sends one order for a double click', async () => {
    const user = userEvent.setup();
    render(<App />);
    const submit = await fillCart(user);
    letServerSleep();
    await user.dblClick(submit);
    expect(orders()).toHaveLength(0);

    wakeServer();
    await waitFor(() => expect(orders()).toHaveLength(1));
    expect(orders()[0].headers['Idempotency-Key']).toBeTruthy();
    await screen.findByText(/order ord-9 created/i);
    expect(orders()).toHaveLength(1);
  });

  it("never sends Anna's order as Ben, and shows Ben no data of Anna", async () => {
    const user = userEvent.setup();
    render(<App />);
    const submit = await fillCart(user);
    letServerSleep();
    await user.click(submit);

    await user.click(screen.getByRole('button', { name: /^Your account/ }));
    await user.click(screen.getByRole('menuitem', { name: 'Sign out' }));
    expect(await screen.findByText(/nothing was sent/i)).toBeInTheDocument();
    await signIn(user, 'ben');
    const before = send.mock.calls.length;
    // Ben's own list never arrives, so any product on his screen would be left over from Anna.
    send.mockImplementation(async (config) =>
      config.url === '/api/products'
        ? new Promise(() => {})
        : { data: reply(config), status: 200, statusText: '', headers: {}, config },
    );
    wakeServer();

    expect(await screen.findByRole('button', { name: 'Your account: Ben Employee' })).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: 'Place Order' })).toBeDisabled();
    expect(screen.queryByText('USB-C Dock')).not.toBeInTheDocument();
    await waitFor(() => expect(send.mock.calls.length).toBeGreaterThan(before + 2));
    expect(orders()).toHaveLength(0);
    const afterLogin = send.mock.calls.slice(before).map(([c]) => c).filter((c) => !c.url.startsWith('/api/auth/'));
    expect(afterLogin.every((c) => c.headers.Authorization === 'Bearer token-of-ben')).toBe(true);
  });

  it.each([
    ['already failed', false],
    ['still running, and fails later', true],
  ])("keeps nothing of Anna's unanswered order for Ben when it has %s", async (_case, late) => {
    const user = userEvent.setup();
    let loseAnswer = () => {};
    const answerNormally = send.getMockImplementation()!;
    send.mockImplementation((config) =>
      config.url === '/api/orders' && config.method === 'post'
        ? new Promise((_, reject) => {
            loseAnswer = () => reject(new axios.AxiosError('Network Error', 'ERR_NETWORK', config));
          })
        : answerNormally(config),
    );
    render(<App />);
    await user.click(await fillCart(user));
    await waitFor(() => expect(orders()).toHaveLength(1));
    expect(JSON.stringify({ ...sessionStorage })).toContain('USB-C Dock');
    if (!late) {
      loseAnswer();
      expect(await screen.findByText('Your last order may have been saved')).toBeInTheDocument();
    }

    await user.click(screen.getByRole('button', { name: /^Your account/ }));
    await user.click(screen.getByRole('menuitem', { name: 'Sign out' }));
    expect(JSON.stringify({ ...sessionStorage, ...localStorage })).not.toContain('USB-C Dock');
    await signIn(user, 'ben');
    expect(await screen.findByText('Cart is empty')).toBeInTheDocument();
    if (late) {
      loseAnswer();
      expect(await screen.findByText(/may or may not have been saved/)).toBeInTheDocument();
    }
    expect(screen.queryByText('Your last order may have been saved')).not.toBeInTheDocument();
    expect(JSON.stringify({ ...sessionStorage, ...localStorage })).not.toContain('USB-C Dock');
    expect(orders()).toHaveLength(1);
  });

  it('leaves nothing an administrator loaded for the employee who signs in next', async () => {
    const user = userEvent.setup();
    const amounts = { id: 7, poNumber: 'PO-7', supplierName: 'Acme', status: 'ORDERED', itemCount: 2, createdAt: '' };
    window.history.pushState({}, '', '/purchase-orders');
    send.mockImplementation(async (config) => ({
      data: config.url === '/api/purchase-orders' ? page([{ ...amounts, totalCost: 4321 }]) : reply(config),
      status: 200, statusText: '', headers: {}, config,
    }));
    render(<App />);
    expect(await screen.findByText('₹4,321.00')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /^Your account/ }));
    await user.click(screen.getByRole('menuitem', { name: 'Sign out' }));
    send.mockImplementation(async (config) =>
      config.url === '/api/purchase-orders'
        ? new Promise(() => {})
        : { data: reply(config), status: 200, statusText: '', headers: {}, config },
    );
    await signIn(user, 'ben');

    expect(await screen.findByRole('button', { name: 'Your account: Ben Employee' })).toBeInTheDocument();
    await user.click(screen.getAllByRole('link', { name: 'Purchase orders' })[0]);
    expect(await screen.findByRole('heading', { name: 'Purchase Orders' })).toBeInTheDocument();
    expect(document.body).not.toHaveTextContent('4,321');
    expect(JSON.stringify({ ...sessionStorage, ...localStorage })).not.toContain('4321');
  });

  it('does not end the current session when an earlier session check is cancelled', async () => {
    function WhoAmI() {
      return <div>{useAuth().user?.fullName ?? 'nobody'}</div>;
    }
    send.mockImplementation(
      (config) =>
        new Promise((_, reject) => {
          config.signal.addEventListener('abort', () => reject(new axios.CanceledError('', config)));
        }),
    );
    render(
      <AuthProvider>
        <WhoAmI />
      </AuthProvider>,
    );
    await waitFor(() => expect(send).toHaveBeenCalledTimes(1));

    // The next session starts, and the cancelled check reports back before React has shown anything new.
    setInMemoryToken('token-of-ben');
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(getInMemoryToken()).toBe('token-of-ben');
    expect(sessionStorage.getItem('stockledger_access_token')).not.toBeNull();
  });
});
