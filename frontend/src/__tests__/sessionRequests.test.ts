import axios, { AxiosError, type InternalAxiosRequestConfig } from 'axios';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const answer = (config: InternalAxiosRequestConfig, status = 200) => ({
  data: { ok: true },
  status,
  statusText: '',
  headers: {},
  config,
});

const failWith = (config: InternalAxiosRequestConfig, status: number) =>
  new AxiosError(`Status ${status}`, 'ERR_BAD_RESPONSE', config, undefined, answer(config, status));

const messageOf = (request: Promise<unknown>) =>
  request.then(
    () => 'answered',
    (error: Error) => error.message,
  );

describe('requests belong to the session they were made in', () => {
  const health = vi.spyOn(axios, 'get');
  const send = vi.fn();
  let client: typeof import('../api/axiosClient');
  let wakeServer: () => void;

  /** What reached the server: method, address and token. */
  const sent = () =>
    send.mock.calls.map(([config]) => `${config.method} ${config.url} ${config.headers.Authorization ?? 'no token'}`);

  beforeEach(async () => {
    vi.useFakeTimers();
    vi.resetModules();
    health.mockReset().mockReturnValue(
      new Promise((resolve) => {
        wakeServer = () => resolve({ data: { status: 'UP' } });
      }),
    );
    send.mockReset().mockImplementation(async (config) => answer(config));
    client = await import('../api/axiosClient');
    client.axiosClient.defaults.adapter = send;
    client.setInMemoryToken('token-of-anna');
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('sends nothing for a user who signed out while the server was waking', async () => {
    const order = messageOf(client.axiosClient.post('/api/orders', {}));
    const read = messageOf(client.axiosClient.get('/api/products'));
    await vi.advanceTimersByTimeAsync(1_000);

    client.setInMemoryToken(null);
    await expect(order).resolves.toContain('Nothing was sent');
    await expect(read).resolves.not.toBe('answered');

    wakeServer();
    await vi.advanceTimersByTimeAsync(1_000);
    expect(sent()).toEqual([]);
  });

  it('does not send the waiting requests of one user as the next user', async () => {
    const order = messageOf(client.axiosClient.post('/api/orders', {}));
    const read = messageOf(client.axiosClient.get('/api/products'));
    await vi.advanceTimersByTimeAsync(1_000);

    client.setInMemoryToken(null);
    client.setInMemoryToken('token-of-ben');
    const ownRead = client.axiosClient.get('/api/customers');
    wakeServer();
    await ownRead;
    await order;
    await read;

    expect(sent()).toEqual(['get /api/customers Bearer token-of-ben']);
  });

  it('drops a waiting change when the session expires', async () => {
    client.registerUnauthorizedHandler(() => client.setInMemoryToken(null));
    wakeServer();
    let expire = () => {};
    send.mockImplementationOnce(
      (config) =>
        new Promise((_, reject) => {
          expire = () => reject(failWith(config, 401));
        }),
    );
    const slowRead = messageOf(client.axiosClient.get('/api/products'));
    await vi.advanceTimersByTimeAsync(5 * 60_000);

    health.mockReturnValue(new Promise((resolve) => (wakeServer = () => resolve({ data: {} }))));
    const order = messageOf(client.axiosClient.post('/api/orders', {}));
    await vi.advanceTimersByTimeAsync(1_000);
    expire();
    await slowRead;
    await expect(order).resolves.toContain('Nothing was sent');

    wakeServer();
    await vi.advanceTimersByTimeAsync(1_000);
    expect(sent()).toEqual(['get /api/products Bearer token-of-anna']);
  });

  it('does not sign out the next user when an old request is refused late', async () => {
    const signOut = vi.fn();
    client.registerUnauthorizedHandler(signOut);
    wakeServer();
    let refuse = () => {};
    send.mockImplementationOnce(
      (config) =>
        new Promise((_, reject) => {
          refuse = () => reject(failWith(config, 401));
        }),
    );
    const oldChange = messageOf(client.axiosClient.patch('/api/orders/1/complete'));
    await vi.advanceTimersByTimeAsync(0);

    client.setInMemoryToken('token-of-ben');
    refuse();
    await oldChange;
    expect(signOut).not.toHaveBeenCalled();

    send.mockImplementationOnce(async (config) => {
      throw failWith(config, 401);
    });
    await messageOf(client.axiosClient.get('/api/products'));
    expect(signOut).toHaveBeenCalledTimes(1);
  });

  it('does not hand an answer to the next user, and says that a sent change may be saved', async () => {
    wakeServer();
    const finish: Array<() => void> = [];
    send.mockImplementation((config) => new Promise((resolve) => finish.push(() => resolve(answer(config)))));
    const read = messageOf(client.axiosClient.get('/api/reports/sales'));
    const order = messageOf(client.axiosClient.post('/api/orders', {}));
    await vi.advanceTimersByTimeAsync(0);
    expect(finish).toHaveLength(2);

    client.setInMemoryToken('token-of-ben');
    finish.forEach((done) => done());
    await expect(read).resolves.not.toBe('answered');
    await expect(order).resolves.toContain('may or may not have been saved');
    expect(send).toHaveBeenCalledTimes(2);
  });

  it('does not repeat a failed read as the next user', async () => {
    wakeServer();
    send.mockImplementationOnce(async (config) => {
      health.mockReturnValue(new Promise((resolve) => (wakeServer = () => resolve({ data: {} }))));
      throw failWith(config, 503);
    });
    const read = messageOf(client.axiosClient.get('/api/products'));
    await vi.advanceTimersByTimeAsync(1_000);

    client.setInMemoryToken('token-of-ben');
    wakeServer();
    await expect(read).resolves.not.toBe('answered');
    await vi.advanceTimersByTimeAsync(1_000);
    expect(sent()).toEqual(['get /api/products Bearer token-of-anna']);
  });

  it('repeats each failed read once, with the same user and one shared check', async () => {
    wakeServer();
    send.mockImplementation(async (config) => {
      throw failWith(config, 502);
    });
    await Promise.all([
      messageOf(client.axiosClient.get('/api/products')),
      messageOf(client.axiosClient.get('/api/customers')),
    ]);
    await vi.advanceTimersByTimeAsync(10_000);

    expect(sent().sort()).toEqual([
      'get /api/customers Bearer token-of-anna',
      'get /api/customers Bearer token-of-anna',
      'get /api/products Bearer token-of-anna',
      'get /api/products Bearer token-of-anna',
    ]);
    // One before the first request, one before the repeats, one that watches for the server to return.
    expect(health).toHaveBeenCalledTimes(3);
  });

  it('keeps the requests of a user whose token is set again unchanged', async () => {
    const order = messageOf(client.axiosClient.post('/api/orders', {}));
    client.setInMemoryToken('token-of-anna');
    wakeServer();
    await expect(order).resolves.toBe('answered');
    expect(sent()).toEqual(['post /api/orders Bearer token-of-anna']);
  });
});
