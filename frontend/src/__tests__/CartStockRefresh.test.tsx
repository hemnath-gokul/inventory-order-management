import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { categoriesApi } from '../api/categoriesApi';
import { customersApi } from '../api/customersApi';
import { ordersApi } from '../api/ordersApi';
import { productsApi, type ProductListParams } from '../api/productsApi';
import type { ProductResponse } from '../api/types';
import { AuthContext, type AuthContextValue } from '../context/auth-context';
import { ToastProvider } from '../context/ToastContext';
import { NewOrderPage } from '../pages/NewOrderPage';

vi.mock('../api/categoriesApi', () => ({ categoriesApi: { list: vi.fn() } }));
vi.mock('../api/productsApi', () => ({ productsApi: { list: vi.fn(), get: vi.fn() } }));
vi.mock('../api/customersApi', () => ({ customersApi: { list: vi.fn(), create: vi.fn() } }));
vi.mock('../api/ordersApi', () => ({ ordersApi: { create: vi.fn() } }));

/** 54 products on 3 pages. Product 1 is "Item 01". The even ones are in category 2, the others in category 1. */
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

// Lookups by label and text, and plain clicks: a search by role takes long on this page with many controls.
const field = (id: number) => screen.getByLabelText<HTMLInputElement>(`Quantity for ${nameOf(id)}`);
const placeOrder = () => screen.getByText('Place order').closest('button')!;
const type = (id: number, value: string) => fireEvent.input(field(id), { target: { value } });
const orderKeys = () => vi.mocked(ordersApi.create).mock.calls.map((call) => call[1]);
const lookedUp = () => vi.mocked(productsApi.get).mock.calls.map((call) => call[0]);

const tiles = () => screen.getByRole('list', { name: 'Products to choose from' });
const tileOf = (id: number) => within(tiles()).queryByText(nameOf(id))?.closest('button');
const findTile = async (id: number) => {
  await waitFor(() => expect(tileOf(id)).toBeTruthy());
  return tileOf(id)!;
};

async function add(id: number) {
  fireEvent.click(await findTile(id));
}

async function goToPage(page: number) {
  for (let i = 1; i < page; i++) {
    fireEvent.click(screen.getByLabelText('Go to next page'));
    await findTile(i * 24 + 1);
  }
}

function open() {
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <AuthContext.Provider value={{ user: { id: 1 }, hasRole: () => false } as unknown as AuthContextValue}>
        <ToastProvider>
          <MemoryRouter>
            <NewOrderPage />
          </MemoryRouter>
        </ToastProvider>
      </AuthContext.Provider>
    </QueryClientProvider>,
  );
}

describe('stock limits in the cart after a refused order', () => {
  beforeEach(() => {
    sessionStorage.clear();
    catalogue = new Map(
      Array.from({ length: 54 }, (_, i) => i + 1).map((id) => [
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
    open();
    await add(1);
    type(1, '9');
    await goToPage(3);
    change(1, { quantity: 4 });
    fireEvent.click(placeOrder());

    expect(await screen.findByText('Only 4 in stock')).toBeInTheDocument();
    expect(field(1)).toHaveValue(9);
    expect(placeOrder()).toBeDisabled();
  });

  it('are new for a product that a later search hides', async () => {
    open();
    await add(1);
    type(1, '9');
    fireEvent.change(screen.getByLabelText('Name or product code'), { target: { value: 'Item 30' } });
    await waitFor(() => expect(tileOf(1)).toBeFalsy());
    change(1, { quantity: 4 });
    fireEvent.click(placeOrder());

    expect(await screen.findByText('Only 4 in stock')).toBeInTheDocument();
    expect(field(1)).toHaveValue(9);
  });

  it('are new for a product that a later category hides', async () => {
    open();
    await add(1);
    type(1, '9');
    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Category' }));
    fireEvent.click(await screen.findByText('Even', { selector: 'li' }));
    await waitFor(() => expect(tileOf(1)).toBeFalsy());
    change(1, { quantity: 4 });
    fireEvent.click(placeOrder());

    expect(await screen.findByText('Only 4 in stock')).toBeInTheDocument();
  });

  it('are new for several products from several pages, with one request for each hidden one', async () => {
    open();
    await add(1);
    await add(2);
    await goToPage(3);
    await add(49);
    [1, 2, 49].forEach((id) => type(id, '9'));
    change(1, { quantity: 4 });
    change(2, { quantity: 0 });
    change(49, { quantity: 7 });
    vi.mocked(productsApi.list).mockClear();
    fireEvent.click(placeOrder());

    expect(await screen.findByText('Only 4 in stock')).toBeInTheDocument();
    expect(screen.getByText('Out of stock', { selector: 'p' })).toBeInTheDocument();
    expect(screen.getByText('Only 7 in stock')).toBeInTheDocument();
    [1, 2, 49].forEach((id) => expect(field(id)).toHaveValue(9));
    // Product 49 came with the page that is shown anyway.
    expect(lookedUp()).toEqual([1, 2]);
    expect(productsApi.list).toHaveBeenCalledTimes(1);
  });

  it('need no extra request when every product is on the shown page', async () => {
    open();
    await add(1);
    type(1, '9');
    change(1, { quantity: 4 });
    fireEvent.click(placeOrder());

    expect(await screen.findByText('Only 4 in stock')).toBeInTheDocument();
    expect(productsApi.get).not.toHaveBeenCalled();
  });

  it('asks for at most 5 hidden products at the same time', async () => {
    open();
    for (let id = 1; id <= 12; id++) await add(id);
    await goToPage(3);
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
    fireEvent.click(placeOrder());

    expect(await screen.findByText('Only 4 in stock')).toBeInTheDocument();
    expect(lookedUp()).toHaveLength(12);
    expect(most).toBe(5);
  });

  it.each([
    [409, 'another product is short'],
    [400, 'the product itself is the reason'],
  ])('name a product that is no longer sold, after a %d because %s', async (status) => {
    vi.mocked(ordersApi.create).mockRejectedValue(refusal(status));
    open();
    await add(1);
    type(1, '3');
    change(1, { active: false });
    fireEvent.click(placeOrder());

    expect(await screen.findByText('No longer for sale')).toBeInTheDocument();
    expect(field(1)).toHaveValue(3);
    expect(placeOrder()).toBeDisabled();
    fireEvent.click(screen.getByLabelText(`Remove ${nameOf(1)}`));
    expect(screen.getByText('The basket is empty')).toBeInTheDocument();
  });

  it('respect what was changed in the cart while they were loading', async () => {
    open();
    await add(1);
    await add(2);
    await goToPage(3);
    [1, 2].forEach((id) => type(id, '9'));
    const waiting: (() => void)[] = [];
    vi.mocked(productsApi.get).mockImplementation(
      (id) => new Promise((resolve) => waiting.push(() => resolve(catalogue.get(id)!))),
    );
    change(1, { quantity: 4 });
    change(2, { quantity: 4 });
    fireEvent.click(placeOrder());
    await waitFor(() => expect(waiting).toHaveLength(2));

    type(1, '3');
    type(2, '1');
    fireEvent.click(screen.getByLabelText(`Remove ${nameOf(2)}`));
    await add(49);
    waiting.forEach((answer) => answer());

    expect(await screen.findByText('1 left after this order')).toBeInTheDocument();
    expect(field(1)).toHaveValue(3);
    expect(field(1)).toBeValid();
    expect(field(49)).toHaveValue(1);
    expect(screen.queryByLabelText(`Quantity for ${nameOf(2)}`)).not.toBeInTheDocument();
    expect(placeOrder()).toBeEnabled();
  });

  it('stay as they were when they cannot be loaded, and the others are still new', async () => {
    open();
    await add(1);
    await add(2);
    await goToPage(3);
    [1, 2].forEach((id) => type(id, '9'));
    change(1, { quantity: 4 });
    change(2, { quantity: 4 });
    vi.mocked(productsApi.list).mockRejectedValue(refusal(500));
    vi.mocked(productsApi.get).mockImplementation((id) => (id === 1 ? Promise.reject(refusal(500)) : getProduct(id)));
    fireEvent.click(placeOrder());

    expect(await screen.findByText('Only 4 in stock')).toBeInTheDocument();
    expect(field(2)).toBeInvalid();
    expect(field(1)).toBeValid();
    expect(field(1)).toHaveValue(9);
    expect(screen.getAllByText('Refused by the server').length).toBeGreaterThan(0);
  });

  it('do not block an order that is repeated because its answer was lost', async () => {
    open();
    await add(1);
    type(1, '15');
    await goToPage(3);
    // The first request is saved late. The repeat overtakes the saving, and is refused although the order exists.
    vi.mocked(ordersApi.create).mockRejectedValueOnce(LOST_ANSWER);
    fireEvent.click(placeOrder());
    await waitFor(() => expect(placeOrder()).toBeEnabled());
    change(1, { quantity: 5 });
    fireEvent.click(placeOrder());
    await waitFor(() => expect(ordersApi.create).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(placeOrder()).toBeEnabled());

    fireEvent.click(placeOrder());
    await waitFor(() => expect(ordersApi.create).toHaveBeenCalledTimes(3));
    expect(field(1)).toBeValid();
    expect(new Set(orderKeys()).size).toBe(1);
  });

  it('are used again for a changed cart after a lost answer', async () => {
    open();
    await add(1);
    type(1, '15');
    await goToPage(3);
    vi.mocked(ordersApi.create).mockRejectedValueOnce(LOST_ANSWER);
    fireEvent.click(placeOrder());
    await waitFor(() => expect(placeOrder()).toBeEnabled());
    type(1, '14');
    change(1, { quantity: 5 });
    fireEvent.click(placeOrder());
    fireEvent.click(await screen.findByText('Place second order'));

    expect(await screen.findByText('Only 5 in stock')).toBeInTheDocument();
    expect(new Set(orderKeys()).size).toBe(2);
  });

  it('are ignored when they arrive after the next order was sent', async () => {
    open();
    await add(1);
    type(1, '15');
    await goToPage(3);
    let answer = () => {};
    vi.mocked(productsApi.get).mockImplementation(
      (id) => new Promise((resolve) => (answer = () => resolve({ ...catalogue.get(id)!, quantity: 5 }))),
    );
    fireEvent.click(placeOrder());
    await waitFor(() => expect(productsApi.get).toHaveBeenCalled());

    // The second order takes the stock, but its answer is lost. The late limit already misses its pieces.
    vi.mocked(ordersApi.create).mockRejectedValueOnce(LOST_ANSWER);
    fireEvent.click(placeOrder());
    await waitFor(() => expect(ordersApi.create).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(placeOrder()).toBeEnabled());
    answer();
    await new Promise((resolve) => setTimeout(resolve, 20));

    expect(field(1)).toBeValid();
    expect(placeOrder()).toBeEnabled();
  });
});
