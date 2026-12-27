import axios, { AxiosError, type InternalAxiosRequestConfig } from 'axios';
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { loadAllPages } from '../test/loadAllPages';

/**
 * The whole app on one address with the API, against a small pretend server that keeps the rules of the real one:
 * one cookie, one session, a CSRF token that changes with every sign-in and sign-out.
 */
const people = {
  anna: { id: 1, fullName: 'Anna Admin', email: 'anna@example.test', role: 'ROLE_ADMIN' },
  ben: { id: 2, fullName: 'Ben Employee', email: 'ben@example.test', role: 'ROLE_EMPLOYEE' },
  demo: { id: 3, fullName: 'Demo Visitor', email: 'demo@example.test', role: 'ROLE_DEMO' },
};
type Person = keyof typeof people;
const product = {
  id: 5, sku: 'HUB-005', name: 'USB-C Dock', unitPrice: 50, costPrice: 25, quantity: 9, reorderLevel: 1, active: true,
};
const page = (content: unknown[]) => ({ content, page: 0, size: 20, totalElements: content.length, totalPages: 1 });
const MARKER = 'stockledger_session';
const PENDING = 'stockledger_sign_out_pending';
const QUARTER = 15 * 60_000;

const server = {
  on: true,
  session: null as { person: Person; id: number } | null,
  lastId: 80,
  issued: 0,
  csrf: 'csrf-1',
  valid: new Set<string>(),
};
const send = vi.fn<(config: InternalAxiosRequestConfig) => Promise<unknown>>();

const tokenFor = (person: Person, id: number | undefined) =>
  `h.${btoa(JSON.stringify({ sub: person, sid: id, n: ++server.issued }))}.s`;

function reply(config: InternalAxiosRequestConfig, status: number, data: unknown = {}, headers = {}) {
  const response = { data, status, statusText: '', headers, config };
  if (status >= 400) throw new AxiosError(`Status ${status}`, 'ERR', config, undefined, response);
  return response;
}

function signedIn(person: Person, id?: number) {
  const accessToken = tokenFor(person, id);
  server.valid.add(accessToken);
  return { accessToken, tokenType: 'Bearer', expiresIn: QUARTER, user: people[person] };
}

async function serve(config: InternalAxiosRequestConfig): Promise<unknown> {
  const url = config.url ?? '';
  const token = String(config.headers.Authorization ?? '').replace('Bearer ', '');
  if (url === '/api/auth/demo') {
    return reply(config, 200, config.method === 'get' ? { enabled: true } : signedIn('demo'));
  }
  if (url === '/api/auth/login') return reply(config, 200, signedIn('anna'));
  if (['csrf', 'session', 'refresh', 'logout'].includes(url.split('/').pop()!)) {
    if (!server.on) return reply(config, 404);
    if (url.endsWith('/csrf')) return reply(config, 200, { headerName: 'X-XSRF-TOKEN', token: server.csrf });
    if (config.headers['X-XSRF-TOKEN'] !== server.csrf) return reply(config, 403, { code: 'CSRF_TOKEN' });
    if (url.endsWith('/refresh')) {
      return server.session ? reply(config, 200, signedIn(server.session.person, server.session.id)) : reply(config, 401);
    }
    server.valid.clear();
    server.csrf = `csrf-${++server.issued}`;
    const headers = { 'x-xsrf-token': server.csrf };
    if (url.endsWith('/logout')) {
      server.session = null;
      return reply(config, 204, '', headers);
    }
    server.session = { person: JSON.parse(config.data).email.split('@')[0], id: ++server.lastId };
    return reply(config, 200, signedIn(server.session.person, server.session.id), headers);
  }
  if (!server.valid.has(token)) return reply(config, 401);
  if (url === '/api/auth/change-password') {
    if (JSON.parse(config.data).currentPassword !== 'Password123') return reply(config, 400, { message: 'Current password is incorrect' });
    server.session = null;
    server.valid.clear();
    return reply(config, 200);
  }
  if (url === '/api/products') return reply(config, 200, page([product]));
  if (url === '/api/orders' && config.method === 'post') return reply(config, 201, { id: 9, orderNumber: 'ORD-9', items: [] });
  if (url === '/api/categories' && config.method === 'post') return reply(config, 201, { id: 1 });
  if (url.includes('unread-count')) return reply(config, 200, { unreadCount: 0 });
  if (url === '/api/auth/me') return reply(config, 200, people[JSON.parse(atob(token.split('.')[1])).sub as Person]);
  return reply(config, 200, page([]));
}

const calls = (path: string) => send.mock.calls.map(([config]) => config).filter((c) => c.url === path);
const orders = () => calls('/api/orders').filter((c) => c.method === 'post');
const noAnswer = async (config: InternalAxiosRequestConfig) => {
  throw new AxiosError('Network Error', 'ERR_NETWORK', config);
};

let client: typeof import('../api/axiosClient');

/** Every call is a page that was just opened: fresh memory, the same browser storage and cookie. */
async function openPage(path = '/orders/new') {
  cleanup();
  vi.resetModules();
  window.history.pushState({}, '', path);
  client = await import('../api/axiosClient');
  client.axiosClient.defaults.adapter = send as never;
  const { App } = await import('../App');
  return render(<App />);
}

async function signIn(name: Person) {
  await userEvent.type(await screen.findByLabelText(/email/i), `${name}@example.test`);
  await userEvent.type(screen.getByLabelText(/^password/i), 'Password123');
  await userEvent.click(screen.getByRole('button', { name: /^sign in$/i }));
}

/** What the browser does in this tab when another tab changes the storage. */
function otherTab(marker: { userId: number; sessionId: number } | null) {
  if (marker) localStorage.setItem(MARKER, JSON.stringify(marker));
  else localStorage.removeItem(MARKER);
  act(() => {
    window.dispatchEvent(new StorageEvent('storage', { key: MARKER }));
  });
}

const pass = (ms: number) => vi.setSystemTime(Date.now() + ms);

describe('a browser with a cookie session', () => {
  // The first load of the whole app is slow on a busy machine. It is not part of what is tested.
  beforeAll(async () => {
    await import('../App');
    await loadAllPages();
  }, 60_000);

  beforeEach(() => {
    vi.stubEnv('VITE_API_BASE_URL', '');
    vi.useFakeTimers({ toFake: ['Date'] });
    localStorage.clear();
    sessionStorage.clear();
    Object.assign(server, { on: true, session: null, csrf: 'csrf-1' });
    server.valid.clear();
    vi.spyOn(axios, 'get').mockResolvedValue({ data: { status: 'UP' } });
    send.mockReset().mockImplementation(serve);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
  });

  async function openSignedIn(person: Person = 'anna') {
    await openPage();
    await signIn(person);
    await screen.findByRole('button', { name: /^Add / });
  }

  it('keeps no token in the storage, and a reload brings the person back', async () => {
    await openSignedIn();
    const stored = JSON.stringify({ ...localStorage }) + JSON.stringify({ ...sessionStorage });
    expect(stored).toContain('"sessionId');
    server.valid.forEach((token) => expect(stored).not.toContain(token));
    expect(sessionStorage).toHaveLength(0);

    await openPage();
    expect(await screen.findByRole('button', { name: /^Add / })).toBeInTheDocument();
    expect(calls('/api/auth/refresh')).toHaveLength(1);
    expect(calls('/api/auth/login')).toHaveLength(0);
  });

  it('signs in as before when the server has it switched off', async () => {
    server.on = false;
    await openSignedIn();

    expect(calls('/api/auth/login')).toHaveLength(1);
    expect(localStorage.getItem(MARKER)).toBeNull();
    expect(sessionStorage.getItem('stockledger_access_token')).toBeTruthy();
    pass(QUARTER);
    await client.axiosClient.get('/api/products');
    expect(calls('/api/auth/refresh')).toHaveLength(0);
  });

  it('renews once before several requests, and only when somebody does something', async () => {
    await openSignedIn();
    pass(QUARTER - 31_000);
    await client.axiosClient.get('/api/products');
    expect(calls('/api/auth/refresh')).toHaveLength(0);

    server.valid.clear();
    pass(2_000);
    await Promise.all([
      client.axiosClient.get('/api/products'),
      client.axiosClient.get('/api/customers'),
      client.axiosClient.post('/api/categories', {}),
    ]);
    expect(calls('/api/auth/refresh')).toHaveLength(1);
    expect(calls('/api/categories').filter((c) => c.method === 'post')).toHaveLength(1);
  });

  it('keeps the cart through a renewal and places one order', async () => {
    await openSignedIn();
    await userEvent.click(screen.getByRole('button', { name: /^Add / }));
    server.valid.clear();
    pass(QUARTER);

    await userEvent.click(await screen.findByRole('button', { name: 'Place order' }));

    await screen.findByText(/^ord-9, /i);
    expect(orders()).toHaveLength(1);
  });

  it('after an unexpected refusal repeats a read and an order once, with the same key, but no other change', async () => {
    await openSignedIn();
    server.valid.clear();
    await client.axiosClient.get('/api/products');
    expect(calls('/api/auth/refresh')).toHaveLength(1);

    server.valid.clear();
    await client.axiosClient.post('/api/orders', { items: [1] }, { headers: { 'Idempotency-Key': 'key-1' } });
    expect(orders().map((c) => [c.headers['Idempotency-Key'], c.data])).toEqual([
      ['key-1', '{"items":[1]}'],
      ['key-1', '{"items":[1]}'],
    ]);

    server.valid.clear();
    await expect(client.axiosClient.post('/api/categories', {})).rejects.toThrow('This was not saved');
    expect(calls('/api/categories').filter((c) => c.method === 'post')).toHaveLength(1);
  });

  it('repeats a renewal without an answer once, and sends nothing when that fails too', async () => {
    await openSignedIn();
    pass(QUARTER);
    send.mockImplementation((config) => (config.url === '/api/auth/refresh' ? noAnswer(config) : serve(config)));

    await expect(client.axiosClient.post('/api/orders', {})).rejects.toThrow('Nothing was sent');
    expect(calls('/api/auth/refresh').map((c) => c.timeout)).toEqual([5_000, 0]);
    expect(orders()).toHaveLength(0);
    // No answer is no sign-out.
    expect(screen.getByRole('button', { name: /^Add / })).toBeInTheDocument();

    send.mockImplementation(serve);
    await client.axiosClient.get('/api/products');
    expect(localStorage.getItem(MARKER)).toBeTruthy();
  });

  it('goes to the sign-in once and says why when the server ended the session', async () => {
    await openSignedIn();
    server.session = null;
    server.valid.clear();
    pass(QUARTER);
    await act(async () => {
      await Promise.allSettled([client.axiosClient.get('/api/products'), client.axiosClient.get('/api/customers')]);
    });

    expect(await screen.findByText(/your session has ended/i)).toBeInTheDocument();
    expect(calls('/api/auth/refresh')).toHaveLength(1);
    expect(localStorage.getItem(MARKER)).toBeNull();
  });

  it('warns about an unclear order when the session is over after a reload', async () => {
    await openSignedIn();
    sessionStorage.setItem('stockledger_open_order', JSON.stringify({ key: 'k', userId: 1 }));
    server.session = null;

    await openPage();

    expect(await screen.findByText(/last order may have been saved/i)).toBeInTheDocument();
    expect(sessionStorage.getItem('stockledger_open_order')).toBeNull();
  });

  it('signs out here, on the server and in the other tabs', async () => {
    await openSignedIn();
    await userEvent.click(screen.getByRole('button', { name: /^Your account/ }));
    await userEvent.click(screen.getByRole('menuitem', { name: 'Sign out' }));

    await screen.findByLabelText(/email/i);
    await waitFor(() => expect(server.session).toBeNull());
    await waitFor(() => expect(localStorage).toHaveLength(0));

    await signIn('anna');
    await screen.findByRole('button', { name: /^Add / });
    sessionStorage.setItem('stockledger_open_order', '{}');
    otherTab(null);
    expect(await screen.findByLabelText(/email/i)).toBeInTheDocument();
    expect(sessionStorage.getItem('stockledger_open_order')).toBeNull();
  });

  it('after a password change asks for the new password, because the server ended every session', async () => {
    await openSignedIn();
    await userEvent.click(screen.getByRole('button', { name: /^Your account/ }));
    await userEvent.click(screen.getByRole('menuitem', { name: 'Profile and password' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Change password' }));
    const current = await screen.findByLabelText('Current password');
    await userEvent.type(current, 'Wrong1234');
    await userEvent.type(screen.getByLabelText('New password'), 'Better456');
    await userEvent.click(screen.getByRole('button', { name: 'Change password' }));
    expect(await screen.findByText('Current password is incorrect')).toBeInTheDocument();
    expect(server.session).not.toBeNull();

    await userEvent.clear(current);
    await userEvent.type(current, 'Password123');
    await userEvent.click(screen.getByRole('button', { name: 'Change password' }));
    expect(await screen.findByText('Password changed. Sign in with the new one.')).toBeInTheDocument();
    expect(screen.getByLabelText(/email/i)).toBeInTheDocument();
    await waitFor(() => expect(localStorage).toHaveLength(0));
    expect(JSON.stringify(sessionStorage)).not.toContain('Better456');
  });

  it('finishes a sign-out without an answer at the next visit, and renews nothing before', async () => {
    await openSignedIn();
    send.mockImplementation((config) => (config.url === '/api/auth/logout' ? noAnswer(config) : serve(config)));
    await userEvent.click(screen.getByRole('button', { name: /^Your account/ }));
    await userEvent.click(screen.getByRole('menuitem', { name: 'Sign out' }));
    expect(await screen.findByText(/the server did not answer/i)).toBeInTheDocument();
    expect(localStorage.getItem(PENDING)).toBe('1');
    expect(server.session).not.toBeNull();

    send.mockImplementation(serve);
    await openPage();
    await screen.findByLabelText(/email/i);
    await waitFor(() => expect(server.session).toBeNull());
    await waitFor(() => expect(localStorage).toHaveLength(0));
    expect(calls('/api/auth/refresh')).toHaveLength(0);
  });

  it('shows the person who signed in in another tab, and nothing of the person before', async () => {
    await openSignedIn();
    let finish = () => {};
    send.mockImplementationOnce(
      (config) => new Promise((resolve) => (finish = () => resolve(reply(config, 201, { id: 1 })))),
    );
    const late = client.axiosClient.post('/api/categories', {}).catch((error: Error) => error.message);
    await waitFor(() => expect(calls('/api/categories').filter((c) => c.method === 'post')).toHaveLength(1));
    server.session = { person: 'ben', id: 200 };
    server.csrf = 'csrf-of-the-other-tab';
    otherTab({ userId: 2, sessionId: 200 });

    expect(await screen.findByRole('button', { name: 'Your account: Ben Employee' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Your account: Anna Admin' })).not.toBeInTheDocument();
    finish();
    await expect(late).resolves.toContain('may or may not have been saved');
  });

  it('repeats nothing when a renewal returns another person', async () => {
    await openSignedIn();
    server.session = { person: 'ben', id: 200 };
    pass(QUARTER);
    await act(async () => {
      await expect(client.axiosClient.post('/api/orders', {})).rejects.toThrow('Nothing was sent');
    });

    expect(orders()).toHaveLength(0);
    expect(await screen.findByRole('button', { name: 'Your account: Ben Employee' })).toBeInTheDocument();
  });

  it('ends the session before the demo starts, and does not start it without an answer', async () => {
    await openSignedIn();
    const { signOut } = await import('../api/browserSession');
    send.mockImplementation((config) => (config.url === '/api/auth/logout' ? noAnswer(config) : serve(config)));
    await expect(signOut()).rejects.toThrow();
    expect(server.session).not.toBeNull();

    await openPage('/login');
    await userEvent.click(await screen.findByRole('button', { name: /try the demo/i }));
    expect(await screen.findByText(/please try again/i)).toBeInTheDocument();
    expect(calls('/api/auth/demo').filter((c) => c.method === 'post')).toHaveLength(0);

    send.mockImplementation(serve);
    await userEvent.click(screen.getByRole('button', { name: /try the demo/i }));
    expect(await screen.findByRole('button', { name: 'Your account: Demo Visitor' })).toBeInTheDocument();
    expect(server.session).toBeNull();
    pass(QUARTER);
    await client.axiosClient.get('/api/products');
    expect(calls('/api/auth/refresh')).toHaveLength(0);
  });

  it('uses one queue for the whole browser', async () => {
    const request = vi.fn((_name: string, work: () => Promise<unknown>) => work());
    vi.stubGlobal('navigator', Object.assign(Object.create(navigator), { locks: { request } }));
    try {
      await openSignedIn();
      pass(QUARTER);
      await client.axiosClient.get('/api/products');
      expect(request.mock.calls.map(([name]) => name)).toEqual(['stockledger-session', 'stockledger-session']);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
