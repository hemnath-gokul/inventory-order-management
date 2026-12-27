import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { categoriesApi } from '../api/categoriesApi';
import { customersApi } from '../api/customersApi';
import { ordersApi } from '../api/ordersApi';
import { productsApi } from '../api/productsApi';
import { ServerUnavailableError } from '../api/serverStatus';
import { AuthContext, type AuthContextValue } from '../context/auth-context';
import { ToastProvider } from '../context/ToastContext';
import { NewOrderPage } from '../pages/NewOrderPage';

vi.mock('../api/categoriesApi', () => ({ categoriesApi: { list: vi.fn() } }));
vi.mock('../api/productsApi', () => ({ productsApi: { list: vi.fn(), get: vi.fn() } }));
vi.mock('../api/customersApi', () => ({ customersApi: { list: vi.fn(), create: vi.fn() } }));
vi.mock('../api/ordersApi', () => ({ ordersApi: { create: vi.fn() } }));

const page = (content: unknown[]) => ({ content, page: 0, size: 12, totalElements: content.length, totalPages: 1 }) as never;
const product = (id: number, name: string) => ({ id, name, sku: `SKU-${id}`, unitPrice: 50, quantity: 20, active: true });
const LOST_ANSWER = { isAxiosError: true, message: 'Network Error' };
const answer = (status: number) => ({ isAxiosError: true, response: { status, data: { message: `Status ${status}` } } });
const saved = { id: 41, orderNumber: 'ORD-41' } as never;

const PRIYA = 1;
const ARUN = 2;

function open(userId = PRIYA) {
  return render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <AuthContext.Provider value={{ user: { id: userId }, hasRole: () => false } as unknown as AuthContextValue}>
        <ToastProvider>
          <MemoryRouter>
            <NewOrderPage />
          </MemoryRouter>
        </ToastProvider>
      </AuthContext.Provider>
    </QueryClientProvider>,
  );
}

const placeOrder = () => screen.getByText('Place order').closest('button')!;
const quantity = (name: string) => screen.getByLabelText<HTMLInputElement>(`Quantity for ${name}`);
const type = (name: string, value: string) => fireEvent.input(quantity(name), { target: { value } });
const note = () => screen.getByLabelText('Note for this order');
const warning = () => screen.queryByText('Your last order may have been saved');
const sent = () => vi.mocked(ordersApi.create).mock.calls.map(([payload, key]) => ({ payload, key }));
const kept = () => JSON.stringify({ ...sessionStorage, ...localStorage });

async function add(name: string) {
  const tiles = await screen.findByRole('list', { name: 'Products to choose from' });
  fireEvent.click(within(tiles).getByText(name).closest('button')!);
}

async function send(times: number) {
  fireEvent.click(placeOrder());
  await waitFor(() => expect(ordersApi.create).toHaveBeenCalledTimes(times));
  await waitFor(() => expect(screen.queryByText('Placing the order')).not.toBeInTheDocument());
}

/** 3 × Rice with a discount and a note was sent, and no answer came. */
async function loseAnAnswer() {
  open();
  await add('Rice');
  type('Rice', '3');
  fireEvent.input(screen.getByLabelText('Discount, ₹'), { target: { value: '10' } });
  fireEvent.click(screen.getByText('Add a note'));
  fireEvent.change(note(), { target: { value: 'Back door' } });
  await send(1);
  expect(await screen.findByText('Your last order may have been saved')).toBeInTheDocument();
}

describe('an order without an answer', () => {
  beforeEach(() => {
    sessionStorage.clear();
    vi.mocked(categoriesApi.list).mockResolvedValue(page([]));
    vi.mocked(customersApi.list).mockResolvedValue(page([]));
    vi.mocked(productsApi.list).mockResolvedValue(page([product(5, 'Rice'), product(6, 'Sugar')]));
    vi.mocked(productsApi.get).mockRejectedValue(answer(500));
    vi.mocked(ordersApi.create).mockReset().mockRejectedValueOnce(LOST_ANSWER).mockResolvedValue(saved);
  });

  afterEach(() => vi.restoreAllMocks());

  it('is sent again unchanged with its original key, and then forgotten', async () => {
    await loseAnAnswer();
    expect(screen.getByText(/saved only once/)).toBeInTheDocument();
    expect(screen.getByText('Check orders').closest('a')).toHaveAttribute('href', '/orders');

    await send(2);
    expect(await screen.findByText('Order placed')).toBeInTheDocument();
    expect(sent()[1]).toEqual(sent()[0]);
    expect(warning()).not.toBeInTheDocument();
    expect(kept()).not.toContain('Rice');
  });

  it('asks before a changed cart becomes a second order', async () => {
    await loseAnAnswer();
    type('Rice', '2');
    expect(screen.getByText(/would be a second order/)).toBeInTheDocument();

    fireEvent.click(placeOrder());
    expect(await screen.findByText('Place a second order?')).toBeInTheDocument();
    fireEvent.click(screen.getByText('Cancel'));
    await waitFor(() => expect(screen.queryByText('Place a second order?')).not.toBeInTheDocument());
    expect(ordersApi.create).toHaveBeenCalledTimes(1);

    fireEvent.click(placeOrder());
    const confirm = await screen.findByText('Place second order');
    fireEvent.click(confirm);
    fireEvent.click(confirm);
    expect(await screen.findByText('Order placed')).toBeInTheDocument();
    expect(ordersApi.create).toHaveBeenCalledTimes(2);
    expect(sent()[1].key).not.toBe(sent()[0].key);
    expect(sent()[1].payload.items).toEqual([{ productId: 5, quantity: 2 }]);
  });

  it('comes back completely with one button', async () => {
    await loseAnAnswer();
    await add('Sugar');
    type('Rice', '1');
    fireEvent.click(screen.getByLabelText('Remove Rice'));
    fireEvent.input(screen.getByLabelText('Discount, ₹'), { target: { value: '0' } });
    fireEvent.change(note(), { target: { value: '' } });

    fireEvent.click(screen.getByText('Back to the last order'));
    expect(quantity('Rice')).toHaveValue(3);
    expect(screen.queryByLabelText('Quantity for Sugar')).not.toBeInTheDocument();
    await send(2);
    expect(sent()[1]).toEqual(sent()[0]);
  });

  it('is still the same order when only its lines have another order', async () => {
    open();
    await add('Rice');
    await add('Sugar');
    await send(1);
    await screen.findByText(/saved only once/);

    fireEvent.click(screen.getByLabelText('Remove Rice'));
    expect(screen.getByText(/would be a second order/)).toBeInTheDocument();
    await add('Rice');
    expect(screen.getByText(/saved only once/)).toBeInTheDocument();
    await send(2);
    expect(sent()[1]).toEqual(sent()[0]);
  });

  it('is shown again after the page was left before any answer came', async () => {
    vi.mocked(ordersApi.create).mockReset().mockReturnValueOnce(new Promise(() => {})).mockResolvedValue(saved);
    open();
    await add('Rice');
    type('Rice', '3');
    fireEvent.click(placeOrder());
    await waitFor(() => expect(ordersApi.create).toHaveBeenCalledTimes(1));
    cleanup();

    open();
    expect(warning()).toBeInTheDocument();
    expect(quantity('Rice')).toHaveValue(3);
    await send(2);
    expect(sent()[1]).toEqual(sent()[0]);
  });

  it('leaves nothing after the user says that it was saved', async () => {
    await loseAnAnswer();
    fireEvent.click(screen.getByText('It was saved, empty the basket'));

    expect(screen.getByText('The basket is empty')).toBeInTheDocument();
    expect(warning()).not.toBeInTheDocument();
    expect(kept()).not.toContain('Rice');
    await add('Rice');
    expect(screen.getByText('Add a note')).toBeInTheDocument();
    await send(2);
    expect(sent()[1].key).not.toBe(sent()[0].key);
    expect(sent()[1].payload.notes).toBeUndefined();
  });

  it.each([
    ['a refusal with 400', answer(400), 'Status 400'],
    ['a refusal with 404', answer(404), 'Status 404'],
    ['a refusal with 409', answer(409), 'Status 409'],
    ['a request that was never sent', new ServerUnavailableError(), /Nothing was sent/],
  ])('is not suspected after %s', async (_case, error, message) => {
    vi.mocked(ordersApi.create).mockReset().mockRejectedValueOnce(error).mockResolvedValue(saved);
    open();
    await add('Rice');
    await send(1);
    expect((await screen.findAllByText(message)).length).toBeGreaterThan(0);

    expect(warning()).not.toBeInTheDocument();
    expect(kept()).not.toContain('Rice');
    type('Rice', '2');
    await send(2);
    expect(await screen.findByText('Order placed')).toBeInTheDocument();
  });

  it.each([500, 502])('is suspected after a server error %d', async (status) => {
    vi.mocked(ordersApi.create).mockReset().mockRejectedValue(answer(status));
    open();
    await add('Rice');
    await send(1);
    expect(await screen.findByText('Your last order may have been saved')).toBeInTheDocument();
  });

  it('is still suspected when its repeat is refused', async () => {
    vi.mocked(ordersApi.create).mockReset().mockRejectedValueOnce(LOST_ANSWER).mockRejectedValue(answer(409));
    await loseAnAnswer();
    await send(2);

    expect((await screen.findAllByText('Status 409')).length).toBeGreaterThan(0);
    expect(warning()).toBeInTheDocument();
    cleanup();
    open();
    expect(warning()).toBeInTheDocument();
  });

  it('is mentioned when its repeat finds out that the session has expired', async () => {
    vi.mocked(ordersApi.create).mockReset().mockRejectedValueOnce(LOST_ANSWER).mockRejectedValue(answer(401));
    await loseAnAnswer();
    await send(2);

    expect(await screen.findByText(/You were signed out. Your last order may have been saved/)).toBeInTheDocument();
  });

  it('is never shown to another user, and removed', async () => {
    await loseAnAnswer();
    cleanup();

    open(ARUN);
    expect(await screen.findByText('The basket is empty')).toBeInTheDocument();
    expect(warning()).not.toBeInTheDocument();
    expect(kept()).not.toContain('Rice');
  });

  it('is ignored when what is kept cannot be read', async () => {
    await loseAnAnswer();
    const name = Object.keys(sessionStorage)[0];
    for (const damaged of ['{', '7', 'null', `{"userId":${PRIYA}}`]) {
      cleanup();
      sessionStorage.setItem(name, damaged);
      open();
      expect(await screen.findByText('The basket is empty')).toBeInTheDocument();
    }
  });

  it('still warns when the browser refuses to keep anything', async () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    await loseAnAnswer();
    await send(2);
    expect(sent()[1]).toEqual(sent()[0]);
  });
});
