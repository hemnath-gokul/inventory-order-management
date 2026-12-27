import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { customersApi } from '../api/customersApi';
import { notificationsApi } from '../api/notificationsApi';
import { ordersApi } from '../api/ordersApi';
import { productsApi } from '../api/productsApi';
import type { RoleName } from '../api/types';
import { AuthContext, type AuthContextValue } from '../context/auth-context';
import { ToastProvider } from '../context/ToastContext';
import { AppLayout } from '../layouts/AppLayout';
import { currentView, entryOf } from '../layouts/navigation';

const logout = vi.fn();
const answer = <T,>(content: T[]) => ({ content, totalElements: content.length }) as never;

function renderAt(address: string, role: RoleName = 'ROLE_ADMIN') {
  const auth = {
    user: { id: 1, fullName: 'Asha Rao', email: 'asha@example.test', role },
    logout,
    hasRole: (roles: RoleName[]) => roles.includes(role),
  } as unknown as AuthContextValue;
  return render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <AuthContext.Provider value={auth}>
        <ToastProvider>
          <MemoryRouter initialEntries={[address]}>
            <Routes>
              <Route element={<AppLayout />}>
                <Route path="/orders/:id" element={<h1>One order</h1>} />
                <Route path="*" element={<h1>A page</h1>} />
              </Route>
              <Route path="/login" element={<h1>Sign in</h1>} />
            </Routes>
          </MemoryRouter>
        </ToastProvider>
      </AuthContext.Provider>
    </QueryClientProvider>,
  );
}

const setWindow = (matches: (query: string) => boolean) =>
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: matches(query), media: query, addListener: vi.fn(), removeListener: vi.fn(),
    addEventListener: vi.fn(), removeEventListener: vi.fn(),
  }));

beforeEach(() => {
  localStorage.clear();
  logout.mockClear();
  vi.spyOn(notificationsApi, 'getUnreadCount').mockResolvedValue({ unreadCount: 0 });
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('navigation', () => {
  it.each([
    ['/', 'Dashboard'], ['/orders', 'Orders'], ['/orders/17', 'Orders'], ['/orders/new', 'New order'],
    ['/inventory', 'Products and stock'], ['/categories', 'Products and stock'], ['/products', 'Products and stock'],
    ['/purchase-orders/3', 'Purchase orders'], ['/purchase-orders/new', 'Purchase orders'], ['/nowhere', undefined],
  ])('%s belongs to %s', (address, label) => expect(entryOf(address)?.label).toBe(label));

  it('names what is open below an entry', () => {
    expect(currentView('/inventory')).toBe('Stock levels');
    expect(currentView('/purchase-orders/new')).toBe('New purchase order');
    expect(currentView('/purchase-orders/3')).toBeUndefined();
    expect(currentView('/orders')).toBeUndefined();
  });
});

describe('AppLayout', () => {
  it('marks the current page in the menu and shows the way to it', () => {
    renderAt('/inventory');
    const menu = screen.getByRole('navigation', { name: 'Main' });
    expect(within(menu).getByRole('link', { current: 'page' })).toHaveTextContent('Products and stock');
    expect(screen.getByRole('navigation', { name: 'You are here' })).toHaveTextContent('InventoryProducts and stockStock levels');
    expect(screen.getByRole('link', { name: 'Skip to content' })).toHaveAttribute('href', '#main');
    expect(screen.getByRole('main')).toHaveAttribute('id', 'main');
  });

  it.each([
    ['ROLE_ADMIN', true, true, false],
    ['ROLE_EMPLOYEE', true, false, false],
    ['ROLE_DEMO', true, true, true],
  ] as const)('shows %s only its own entries', (role, order, users, demo) => {
    renderAt('/', role);
    const menu = within(screen.getByRole('navigation', { name: 'Main' }));
    expect(Boolean(menu.queryByRole('link', { name: 'New order' }))).toBe(order);
    expect(Boolean(menu.queryByRole('link', { name: 'Users' }))).toBe(users);
    expect(Boolean(screen.queryByText('Read-only demo.'))).toBe(demo);
  });

  it('remembers the narrow menu, and every entry keeps its name', async () => {
    const { unmount } = renderAt('/');
    await userEvent.click(screen.getByRole('button', { name: 'Narrow the menu' }));
    unmount();
    renderAt('/');
    expect(screen.getByRole('button', { name: 'Widen the menu' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Suppliers' })).toBeInTheDocument();
  });

  it('on a phone has a bar below and the whole menu behind More', async () => {
    setWindow((query) => query.includes('max-width'));
    renderAt('/orders/17');
    const bar = screen.getByRole('navigation', { name: 'Main, phone' });
    expect(within(bar).getByRole('link', { current: 'page' })).toHaveTextContent('Orders');
    expect(screen.queryByRole('navigation', { name: 'Main' })).not.toBeInTheDocument();
    await userEvent.click(within(bar).getByRole('button', { name: 'More' }));
    const menu = screen.getByRole('dialog', { name: 'Menu' });
    await userEvent.click(within(menu).getByRole('link', { name: 'Suppliers' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Menu' })).not.toBeInTheDocument());
  });

  it('signs out from the account menu', async () => {
    renderAt('/');
    await userEvent.click(screen.getByRole('button', { name: 'Your account: Asha Rao' }));
    expect(screen.getByText('asha@example.test')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('menuitem', { name: 'Sign out' }));
    expect(logout).toHaveBeenCalledOnce();
    expect(screen.getByRole('heading', { name: 'Sign in' })).toBeInTheDocument();
  });

  it.each([
    ['ROLE_EMPLOYEE', 'The ones you created', false],
    ['ROLE_DEMO', 'All orders', true],
  ] as const)('shows %s the profile', async (role, orders, shared) => {
    renderAt('/', role);
    await userEvent.click(screen.getByRole('button', { name: 'Your account: Asha Rao' }));
    await userEvent.click(screen.getByRole('menuitem', { name: 'Profile and password' }));
    const dialog = within(await screen.findByRole('dialog', { name: 'Profile and password' }));
    expect(dialog.getByText(orders)).toBeInTheDocument();
    const button = dialog.getByRole('button', { name: 'Change password' });
    expect(button.getAttribute('aria-disabled') === 'true').toBe(shared);
    await userEvent.click(button);
    // The next window is loaded when it opens, so it may take a moment. For the shared account the first one stays.
    expect(await screen.findByRole('dialog', { name: shared ? 'Profile and password' : 'Change your password' })).toBeInTheDocument();
    expect(screen.queryAllByRole('dialog', { name: 'Change your password' })).toHaveLength(shared ? 0 : 1);
  });
});

describe('GlobalSearch', () => {
  beforeEach(() => {
    vi.spyOn(productsApi, 'list').mockResolvedValue(answer([{ id: 1, name: 'Basmati rice', sku: 'RICE-1', quantity: 9 }]));
    vi.spyOn(customersApi, 'list').mockResolvedValue(answer([]));
    vi.spyOn(ordersApi, 'list').mockResolvedValue(answer([{ id: 17, orderNumber: 'ORD-17', customerName: 'Ravi', total: 120 }]));
  });

  it('opens with Ctrl+K, asks once for the finished text, and opens a result with the keyboard', async () => {
    const user = userEvent.setup();
    renderAt('/');
    await user.keyboard('{Control>}k{/Control}');
    await user.type(screen.getByRole('combobox'), 'ri');
    expect(await screen.findByRole('option', { name: /Basmati rice/ })).toHaveTextContent('RICE-1, 9 left');
    expect(productsApi.list).toHaveBeenCalledTimes(1);
    expect(vi.mocked(productsApi.list).mock.calls[0][0]).toMatchObject({ search: 'ri', size: 5 });
    await user.keyboard('{ArrowUp}');
    expect(screen.getByRole('option', { selected: true })).toHaveTextContent('ORD-17');
    await user.keyboard('{Enter}');
    expect(await screen.findByRole('heading', { name: 'One order' })).toBeInTheDocument();
  });

  it('finds pages without the server, but none that the role may not open', async () => {
    const user = userEvent.setup();
    renderAt('/', 'ROLE_EMPLOYEE');
    await user.click(screen.getByRole('button', { name: 'Search' }));
    expect(screen.getByRole('option', { name: /Reports/ })).toBeInTheDocument();
    expect(screen.queryByRole('option', { name: /Users/ })).not.toBeInTheDocument();
    expect(productsApi.list).not.toHaveBeenCalled();
  });

  it('says so when the server does not answer', async () => {
    vi.mocked(ordersApi.list).mockRejectedValue(new Error('down'));
    const user = userEvent.setup();
    renderAt('/');
    await user.click(screen.getByRole('button', { name: 'Search' }));
    await user.type(screen.getByRole('combobox'), 'xyz');
    expect(await screen.findByText(/did not get an answer/)).toBeInTheDocument();
  });
});
