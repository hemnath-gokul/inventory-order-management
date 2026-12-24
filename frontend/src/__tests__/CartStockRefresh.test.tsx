import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { categoriesApi } from '../api/categoriesApi';
import { customersApi } from '../api/customersApi';
import { ordersApi } from '../api/ordersApi';
import { productsApi, type ProductListParams } from '../api/productsApi';
import type { ProductResponse } from '../api/types';
import { ToastProvider } from '../context/ToastContext';
import { NewOrderPage } from '../pages/NewOrderPage';

vi.mock('../api/categoriesApi', () => ({ categoriesApi: { list: vi.fn() } }));
vi.mock('../api/productsApi', () => ({ productsApi: { list: vi.fn(), get: vi.fn() } }));
vi.mock('../api/customersApi', () => ({ customersApi: { list: vi.fn(), create: vi.fn() } }));
vi.mock('../api/ordersApi', () => ({ ordersApi: { create: vi.fn() } }));

/** 30 products on 3 pages. Product 1 is "Item 01". The even ones are in category 2, the others in category 1. */
let catalogue: Map<number, ProductResponse>;
const nameOf = (id: number) => `Item ${String(id).padStart(2, '0')}`;

const pageOf = <T,>(all: T[], page = 0, size = 100) => ({
  content: all.slice(page * size, (page + 1) * size),
  page,
  size,
  totalElements: all.length,
  totalPages: Math.ceil(all.length / size),
});

const listProducts = async ({ page, size, search, categoryId }: ProductListParams) =>
  pageOf(
    [...catalogue.values()]
      .filter((p) => p.active && (!search || p.name.includes(search)) && (!categoryId || p.categoryId === categoryId))
      .map((p) => ({ ...p })),
    page,
    size,
  );
const getProduct = async (id: number) => ({ ...catalogue.get(id)! });

const change = (id: number, values: Partial<ProductResponse>) => Object.assign(catalogue.get(id)!, values);
const refusal = (status: number, message = 'Refused by the server') => ({
  isAxiosError: true,
  response: { status, data: { message } },
});
const LOST_ANSWER = { isAxiosError: true, message: 'Network Error' };

const field = (id: number) => screen.getByRole<HTMLInputElement>('spinbutton', { name: `Quantity for ${nameOf(id)}` });
const placeOrder = () => screen.getByRole('button', { name: 'Place Order' });
const type = (id: number, value: string) => fireEvent.input(field(id), { target: { value } });
const orderKeys = () => vi.mocked(ordersApi.create).mock.calls.map((call) => call[1]);
const lookedUp = () => vi.mocked(productsApi.get).mock.calls.map((call) => call[0]);

async function add(user: ReturnType<typeof userEvent.setup>, id: number) {
  const card = (await screen.findByText(nameOf(id), { selector: 'h6' })).closest<HTMLElement>('.MuiPaper-root')!;
  await user.click(within(card).getByRole('button', { name: /^Add/ }));
}

async function goToPage(user: ReturnType<typeof userEvent.setup>, page: number) {
  for (let i = 1; i < page; i++) {
    await user.click(screen.getByRole('button', { name: 'Go to next page' }));
    await screen.findByText(nameOf(i * 12 + 1), { selector: 'h6' });
  }
}

function open() {
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <ToastProvider>
        <MemoryRouter>
          <NewOrderPage />
        </MemoryRouter>
      </ToastProvider>
    </QueryClientProvider>,
  );
  return userEvent.setup();
}

describe('stock limits in the cart after a refused order', () => {
  beforeEach(() => {
    catalogue = new Map(
      Array.from({ length: 30 }, (_, i) => i + 1).map((id) => [
        id,
        {
          id,
          sku: `SKU-${id}`,
          name: nameOf(id),
          description: null,
          categoryId: id % 2 === 0 ? 2 : 1,
          categoryName: id % 2 === 0 ? 'Even' : 'Odd',
          supplierId: null,
          supplierName: null,
          unitPrice: 50,
          costPrice: 25,
          quantity: 20,
          reorderLevel: 5,
          lowStock: false,
          active: true,
          version: 0,
          createdAt: '',
          updatedAt: '',
        },
      ]),
    );
    const category = (id: number, name: string) => ({ id, name }) as never;
    vi.mocked(categoriesApi.list).mockResolvedValue(pageOf([category(1, 'Odd'), category(2, 'Even')]));
    vi.mocked(customersApi.list).mockResolvedValue(pageOf([]));
    vi.mocked(productsApi.list).mockReset().mockImplementation(listProducts);
    vi.mocked(productsApi.get).mockReset().mockImplementation(getProduct);
    vi.mocked(ordersApi.create).mockReset().mockRejectedValue(refusal(409));
  });

  it('are new for a product from page 1 when the order is placed from page 3', async () => {
    const user = open();
    await add(user, 1);
    type(1, '9');
    await goToPage(user, 3);
    change(1, { quantity: 4 });
    await user.click(placeOrder());

    expect(await screen.findByText('Only 4 in stock')).toBeInTheDocument();
    expect(field(1)).toHaveValue(9);
    expect(placeOrder()).toBeDisabled();
  });

  it('are new for a product that a later search hides', async () => {
    const user = open();
    await add(user, 1);
    type(1, '9');
    await user.type(screen.getByLabelText('Search products'), 'Item 30');
    await waitFor(() => expect(screen.queryByText(nameOf(1), { selector: 'h6' })).not.toBeInTheDocument());
    change(1, { quantity: 4 });
    await user.click(placeOrder());

    expect(await screen.findByText('Only 4 in stock')).toBeInTheDocument();
    expect(field(1)).toHaveValue(9);
  });

  it('are new for a product that a later category hides', async () => {
    const user = open();
    await add(user, 1);
    type(1, '9');
    await user.click(screen.getByRole('combobox', { name: 'Category' }));
    await user.click(await screen.findByRole('option', { name: 'Even' }));
    await waitFor(() => expect(screen.queryByText(nameOf(1), { selector: 'h6' })).not.toBeInTheDocument());
    change(1, { quantity: 4 });
    await user.click(placeOrder());

    expect(await screen.findByText('Only 4 in stock')).toBeInTheDocument();
  });

  it('are new for several products from several pages, with one request for each hidden one', async () => {
    const user = open();
    await add(user, 1);
    await add(user, 2);
    await goToPage(user, 3);
    await add(user, 25);
    [1, 2, 25].forEach((id) => type(id, '9'));
    change(1, { quantity: 4 });
    change(2, { quantity: 0 });
    change(25, { quantity: 7 });
    vi.mocked(productsApi.list).mockClear();
    await user.click(placeOrder());

    expect(await screen.findByText('Only 4 in stock')).toBeInTheDocument();
    expect(screen.getByText('Out of stock', { selector: 'p' })).toBeInTheDocument();
    expect(screen.getByText('Only 7 in stock')).toBeInTheDocument();
    [1, 2, 25].forEach((id) => expect(field(id)).toHaveValue(9));
    // Product 25 came with the page that is shown anyway.
    expect(lookedUp()).toEqual([1, 2]);
    expect(productsApi.list).toHaveBeenCalledTimes(1);
  });

  it('need no extra request when every product is on the shown page', async () => {
    const user = open();
    await add(user, 1);
    type(1, '9');
    change(1, { quantity: 4 });
    await user.click(placeOrder());

    expect(await screen.findByText('Only 4 in stock')).toBeInTheDocument();
    expect(productsApi.get).not.toHaveBeenCalled();
  });

  it('asks for at most 5 hidden products at the same time', async () => {
    const user = open();
    for (let id = 1; id <= 12; id++) await add(user, id);
    await goToPage(user, 3);
    let running = 0;
    let most = 0;
    vi.mocked(productsApi.get).mockImplementation(async (id) => {
      most = Math.max(most, ++running);
      await new Promise((resolve) => setTimeout(resolve, 5));
      running--;
      return getProduct(id);
    });
    type(12, '9');
    change(12, { quantity: 4 });
    await user.click(placeOrder());

    expect(await screen.findByText('Only 4 in stock')).toBeInTheDocument();
    expect(lookedUp()).toHaveLength(12);
    expect(most).toBe(5);
  });

  it.each([
    [409, 'another product is short'],
    [400, 'the product itself is the reason'],
  ])('name a product that is no longer sold, after a %d because %s', async (status) => {
    vi.mocked(ordersApi.create).mockRejectedValue(refusal(status));
    const user = open();
    await add(user, 1);
    type(1, '3');
    change(1, { active: false });
    await user.click(placeOrder());

    expect(await screen.findByText('No longer for sale')).toBeInTheDocument();
    expect(field(1)).toHaveValue(3);
    expect(placeOrder()).toBeDisabled();
    await user.click(screen.getByRole('button', { name: `Remove ${nameOf(1)}` }));
    expect(screen.getByText('Cart is empty')).toBeInTheDocument();
  });

  it('respect what was changed in the cart while they were loading', async () => {
    const user = open();
    await add(user, 1);
    await add(user, 2);
    await goToPage(user, 3);
    [1, 2].forEach((id) => type(id, '9'));
    const waiting: (() => void)[] = [];
    vi.mocked(productsApi.get).mockImplementation(
      (id) => new Promise((resolve) => waiting.push(() => resolve(catalogue.get(id)!))),
    );
    change(1, { quantity: 4 });
    change(2, { quantity: 4 });
    await user.click(placeOrder());
    await waitFor(() => expect(waiting).toHaveLength(2));

    type(1, '3');
    await user.click(screen.getByRole('button', { name: `Remove ${nameOf(2)}` }));
    await add(user, 25);
    waiting.forEach((answer) => answer());

    expect(await screen.findByText(/Max 4$/)).toBeInTheDocument();
    expect(field(1)).toHaveValue(3);
    expect(field(1)).toBeValid();
    expect(field(25)).toHaveValue(1);
    expect(screen.queryByRole('spinbutton', { name: `Quantity for ${nameOf(2)}` })).not.toBeInTheDocument();
    expect(placeOrder()).toBeEnabled();
  });

  it('stay as they were when they cannot be loaded, and the others are still new', async () => {
    const user = open();
    await add(user, 1);
    await add(user, 2);
    await goToPage(user, 3);
    [1, 2].forEach((id) => type(id, '9'));
    change(1, { quantity: 4 });
    change(2, { quantity: 4 });
    vi.mocked(productsApi.list).mockRejectedValue(refusal(500));
    vi.mocked(productsApi.get).mockImplementation((id) => (id === 1 ? Promise.reject(refusal(500)) : getProduct(id)));
    await user.click(placeOrder());

    expect(await screen.findByText('Only 4 in stock')).toBeInTheDocument();
    expect(field(2)).toBeInvalid();
    expect(field(1)).toBeValid();
    expect(field(1)).toHaveValue(9);
    expect(screen.getAllByText('Refused by the server').length).toBeGreaterThan(0);
  });

  it('do not block an order that is repeated because its answer was lost', async () => {
    const user = open();
    await add(user, 1);
    type(1, '15');
    await goToPage(user, 3);
    // The first request is saved late. The repeat overtakes the saving, and is refused although the order exists.
    vi.mocked(ordersApi.create).mockRejectedValueOnce(LOST_ANSWER);
    await user.click(placeOrder());
    await waitFor(() => expect(placeOrder()).toBeEnabled());
    change(1, { quantity: 5 });
    await user.click(placeOrder());
    await waitFor(() => expect(ordersApi.create).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(placeOrder()).toBeEnabled());

    await user.click(placeOrder());
    await waitFor(() => expect(ordersApi.create).toHaveBeenCalledTimes(3));
    expect(field(1)).toBeValid();
    expect(new Set(orderKeys()).size).toBe(1);
  });

  it('are used again for a changed cart after a lost answer', async () => {
    const user = open();
    await add(user, 1);
    type(1, '15');
    await goToPage(user, 3);
    vi.mocked(ordersApi.create).mockRejectedValueOnce(LOST_ANSWER);
    await user.click(placeOrder());
    await waitFor(() => expect(placeOrder()).toBeEnabled());
    type(1, '14');
    change(1, { quantity: 5 });
    await user.click(placeOrder());

    expect(await screen.findByText('Only 5 in stock')).toBeInTheDocument();
    expect(new Set(orderKeys()).size).toBe(2);
  });

  it('are ignored when they arrive after the next order was sent', async () => {
    const user = open();
    await add(user, 1);
    type(1, '15');
    await goToPage(user, 3);
    let answer = () => {};
    vi.mocked(productsApi.get).mockImplementation(
      (id) => new Promise((resolve) => (answer = () => resolve({ ...catalogue.get(id)!, quantity: 5 }))),
    );
    await user.click(placeOrder());
    await waitFor(() => expect(productsApi.get).toHaveBeenCalled());

    // The second order takes the stock, but its answer is lost. The late limit already misses its pieces.
    vi.mocked(ordersApi.create).mockRejectedValueOnce(LOST_ANSWER);
    await user.click(placeOrder());
    await waitFor(() => expect(ordersApi.create).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(placeOrder()).toBeEnabled());
    answer();
    await new Promise((resolve) => setTimeout(resolve, 20));

    expect(field(1)).toBeValid();
    expect(placeOrder()).toBeEnabled();
  });
});
