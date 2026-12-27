import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { categoriesApi } from '../api/categoriesApi';
import { customersApi } from '../api/customersApi';
import { ordersApi } from '../api/ordersApi';
import { productsApi } from '../api/productsApi';
import type { ProductResponse } from '../api/types';
import { AuthContext, type AuthContextValue } from '../context/auth-context';
import { ToastProvider } from '../context/ToastContext';
import { NewOrderPage } from '../pages/NewOrderPage';

vi.mock('../api/categoriesApi', () => ({ categoriesApi: { list: vi.fn() } }));
vi.mock('../api/productsApi', () => ({ productsApi: { list: vi.fn() } }));
vi.mock('../api/customersApi', () => ({ customersApi: { list: vi.fn(), create: vi.fn() } }));
vi.mock('../api/ordersApi', () => ({ ordersApi: { create: vi.fn() } }));

const pageOf = <T,>(content: T[]) => ({
  content,
  page: 0,
  size: 100,
  totalElements: content.length,
  totalPages: 1,
});

const product = (id: number, name: string, quantity: number): ProductResponse => ({
  id,
  sku: `SKU-${id}`,
  name,
  description: null,
  categoryId: 1,
  categoryName: 'Accessories',
  supplierId: null,
  supplierName: null,
  unitPrice: 50,
  costPrice: 25,
  quantity,
  reorderLevel: 5,
  lowStock: false,
  active: true,
  version: 0,
  createdAt: '',
  updatedAt: '',
});

const refused = (message: string) => ({ isAxiosError: true, response: { status: 409, data: { message } } });
const field = (name = 'Dock') => screen.getByRole<HTMLInputElement>('spinbutton', { name: `Quantity for ${name}` });
const placeOrder = () => screen.getByRole('button', { name: 'Place order' });
const sentItems = (call = 0) => vi.mocked(ordersApi.create).mock.calls[call][0].items;

async function openWithDock() {
  const user = userEvent.setup();
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={queryClient}>
      <AuthContext.Provider value={{ user: { id: 1 }, hasRole: () => false } as unknown as AuthContextValue}>
        <ToastProvider>
          <MemoryRouter>
            <NewOrderPage />
          </MemoryRouter>
        </ToastProvider>
      </AuthContext.Provider>
    </QueryClientProvider>,
  );
  await user.click(await screen.findByRole('button', { name: /^Add Dock/ }));
  return { user, queryClient };
}

describe('cart quantity', () => {
  beforeEach(() => {
    sessionStorage.clear();
    vi.mocked(categoriesApi.list).mockResolvedValue(pageOf([]));
    vi.mocked(customersApi.list).mockResolvedValue(pageOf([]));
    vi.mocked(productsApi.list).mockResolvedValue(pageOf([product(5, 'Dock', 20), product(6, 'Cable', 8)]));
    vi.mocked(ordersApi.create).mockReset();
    vi.mocked(ordersApi.create).mockRejectedValue(refused('Test ends here'));
  });

  it('stays empty after it is cleared, so typing 3 gives 3 and not 13', async () => {
    const { user } = await openWithDock();
    await user.clear(field());
    expect(field()).toHaveValue(null);
    expect(field()).toBeInvalid();
    expect(screen.getByText('Enter a quantity')).toBeInTheDocument();
    expect(placeOrder()).toBeDisabled();

    await user.type(field(), '3');
    expect(field()).toHaveValue(3);
    expect(field()).toBeValid();
    await user.click(placeOrder());
    await waitFor(() => expect(sentItems()).toEqual([{ productId: 5, quantity: 3 }]));
  });

  it.each([
    ['Backspace', '{End}{Backspace}'],
    ['Delete', '{Home}{Delete}'],
  ])('can be corrected with %s', async (_key, keys) => {
    const { user } = await openWithDock();
    await user.click(field());
    await user.keyboard(keys);
    expect(field()).toHaveValue(null);
    await user.keyboard('12');
    expect(field()).toHaveValue(12);
  });

  it('is replaced when everything is selected and typed or pasted over', async () => {
    const { user } = await openWithDock();
    await user.click(field());
    await user.keyboard('{Control>}a{/Control}7');
    expect(field()).toHaveValue(7);

    await user.keyboard('{Control>}a{/Control}');
    await user.paste('15');
    expect(field()).toHaveValue(15);
    expect(placeOrder()).toBeEnabled();
  });

  it.each([
    ['0', 'Must be at least 1'],
    ['-3', 'Must be at least 1'],
    ['1.5', 'Enter a whole number'],
    ['21', 'Only 20 in stock'],
    ['99999999999', 'Only 20 in stock'],
  ])('refuses %s and leaves it as typed', async (typed, message) => {
    await openWithDock();
    fireEvent.input(field(), { target: { value: typed } });

    expect(field()).toHaveValue(Number(typed));
    expect(field()).toBeInvalid();
    expect(field()).toHaveAccessibleDescription(message);
    expect(placeOrder()).toBeDisabled();
    fireEvent.click(placeOrder());
    expect(ordersApi.create).not.toHaveBeenCalled();
  });

  it('refuses text that the browser cannot read', async () => {
    await openWithDock();
    Object.defineProperty(field(), 'validity', { configurable: true, value: { badInput: true } });
    fireEvent.input(field(), { target: { value: '' } });
    expect(screen.getByText('Enter a whole number')).toBeInTheDocument();
    expect(placeOrder()).toBeDisabled();
  });

  it.each([
    ['1', 1],
    ['20', 20],
    ['1e1', 10],
    ['007', 7],
  ])('sends the valid quantity %s as %d', async (typed, quantity) => {
    const { user } = await openWithDock();
    fireEvent.input(field(), { target: { value: typed } });
    await user.click(placeOrder());
    await waitFor(() => expect(sentItems()).toEqual([{ productId: 5, quantity }]));
  });

  it('shows no total while a quantity is missing, and the right one afterwards', async () => {
    const { user } = await openWithDock();
    const total = () => screen.getByText('Total').parentElement;
    expect(total()).toHaveTextContent('₹55.00');
    await user.clear(field());
    expect(total()).toHaveTextContent('—');
    await user.type(field(), '2');
    expect(total()).toHaveTextContent('₹110.00');
  });

  it('keeps the discount without a false warning while a quantity is missing', async () => {
    const { user } = await openWithDock();
    const discount = screen.getByLabelText('Discount, ₹');
    fireEvent.input(discount, { target: { value: '40' } });
    await user.clear(field());
    expect(discount).toBeValid();
    expect(discount).toHaveValue(40);
    await user.type(field(), '2');
    await user.click(placeOrder());
    await waitFor(() => expect(vi.mocked(ordersApi.create).mock.calls[0][0].discount).toBe(40));
  });

  it('steps with the buttons, also from an empty or a wrong quantity', async () => {
    const { user } = await openWithDock();
    const more = screen.getByRole('button', { name: 'One more Dock' });
    const less = () => screen.queryByRole('button', { name: 'One less Dock' });
    // At one, the same place offers to remove the product.
    expect(less()).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Remove Dock' })).toBeEnabled();
    await user.click(more);
    expect(field()).toHaveValue(2);
    await user.click(less()!);
    expect(field()).toHaveValue(1);

    await user.clear(field());
    expect(less()).not.toBeInTheDocument();
    await user.click(more);
    expect(field()).toHaveValue(1);

    fireEvent.input(field(), { target: { value: '50' } });
    expect(more).toBeDisabled();
    await user.click(less()!);
    expect(field()).toHaveValue(20);
    expect(more).toBeDisabled();

    fireEvent.input(field(), { target: { value: '1.5' } });
    await user.click(more);
    expect(field()).toHaveValue(2);
  });

  it('can be used with the keyboard alone, and Enter does not place an order', async () => {
    const { user } = await openWithDock();
    await user.click(field());
    await user.keyboard('{Backspace}4{Enter}');
    expect(ordersApi.create).not.toHaveBeenCalled();
    expect(field()).toHaveValue(4);

    await user.tab();
    expect(screen.getByRole('button', { name: 'One more Dock' })).toHaveFocus();
    await user.keyboard('{Enter}');
    expect(field()).toHaveValue(5);
  });

  it('keeps every other product as it is, and one wrong quantity blocks the whole order', async () => {
    const { user } = await openWithDock();
    await user.click(screen.getByRole('button', { name: /^Add Cable/ }));
    fireEvent.input(field('Cable'), { target: { value: '6' } });
    await user.clear(field('Dock'));
    expect(field('Cable')).toHaveValue(6);
    expect(placeOrder()).toBeDisabled();

    await user.type(field('Dock'), '9');
    await user.click(placeOrder());
    await waitFor(() =>
      expect(sentItems()).toEqual([
        { productId: 5, quantity: 9 },
        { productId: 6, quantity: 6 },
      ]),
    );
  });

  it('can be removed while it is empty, and then the rest can be ordered', async () => {
    const { user } = await openWithDock();
    await user.click(screen.getByRole('button', { name: /^Add Cable/ }));
    await user.clear(field('Dock'));
    await user.click(screen.getByRole('button', { name: 'Remove Dock' }));
    await user.click(placeOrder());
    await waitFor(() => expect(sentItems()).toEqual([{ productId: 6, quantity: 1 }]));
  });

  it('keeps the typed quantity when the stock dropped meanwhile, and names the new stock', async () => {
    const { user } = await openWithDock();
    fireEvent.input(field(), { target: { value: '9' } });
    vi.mocked(ordersApi.create).mockRejectedValue(refused('Insufficient stock for products: SKU-5'));
    vi.mocked(productsApi.list).mockResolvedValue(pageOf([product(5, 'Dock', 4), product(6, 'Cable', 8)]));

    await user.click(placeOrder());
    expect(await screen.findByText('Only 4 in stock')).toBeInTheDocument();
    expect(field()).toHaveValue(9);
    expect(placeOrder()).toBeDisabled();
  });

  it('can still repeat an order whose answer was lost, although the stock looks lower by now', async () => {
    const { user, queryClient } = await openWithDock();
    fireEvent.input(field(), { target: { value: '15' } });
    vi.mocked(ordersApi.create).mockRejectedValue({ isAxiosError: true, message: 'Network Error' });
    // The server did save the order, so 15 of 20 are gone.
    vi.mocked(productsApi.list).mockResolvedValue(pageOf([product(5, 'Dock', 5)]));
    await user.click(placeOrder());
    await waitFor(() => expect(placeOrder()).toBeEnabled());
    await act(() => queryClient.refetchQueries({ queryKey: ['pos-products'] }));
    expect(await screen.findByText('0 left')).toBeInTheDocument();

    expect(field()).toBeValid();
    await user.click(placeOrder());
    await waitFor(() => expect(ordersApi.create).toHaveBeenCalledTimes(2));
    const [first, second] = vi.mocked(ordersApi.create).mock.calls;
    expect(second).toEqual(first);
  });

  it('repeats a failed order with the same key, also after the quantity was cleared and typed again', async () => {
    const { user } = await openWithDock();
    fireEvent.input(field(), { target: { value: '3' } });
    await user.click(placeOrder());
    await waitFor(() => expect(ordersApi.create).toHaveBeenCalledTimes(1));

    await user.clear(field());
    await user.type(field(), '3');
    await user.click(placeOrder());
    await waitFor(() => expect(ordersApi.create).toHaveBeenCalledTimes(2));

    await user.clear(field());
    await user.type(field(), '4');
    await user.click(placeOrder());
    await waitFor(() => expect(ordersApi.create).toHaveBeenCalledTimes(3));

    const keys = vi.mocked(ordersApi.create).mock.calls.map((call) => call[1]);
    expect(keys[1]).toBe(keys[0]);
    expect(keys[2]).not.toBe(keys[0]);
  });

  it('sends one order for a double click', async () => {
    await openWithDock();
    vi.mocked(ordersApi.create).mockReturnValue(new Promise(() => {}));
    // Both clicks arrive before the button can be drawn as disabled, as in a real browser.
    const button = placeOrder();
    fireEvent.click(button);
    fireEvent.click(button);
    await screen.findByRole('button', { name: 'Placing the order' });
    expect(ordersApi.create).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: 'Placing the order' })).toBeDisabled();
  });
});
