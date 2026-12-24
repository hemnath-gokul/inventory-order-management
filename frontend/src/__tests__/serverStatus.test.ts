import axios, { AxiosError, type InternalAxiosRequestConfig } from 'axios';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const answer = (config: InternalAxiosRequestConfig, status = 200) => ({
  data: { ok: true },
  status,
  statusText: '',
  headers: {},
  config,
});

const noAnswer = (config?: InternalAxiosRequestConfig) => new AxiosError('Network Error', 'ERR_NETWORK', config);

const failWith = (config: InternalAxiosRequestConfig, status: number) =>
  new AxiosError(`Status ${status}`, 'ERR_BAD_RESPONSE', config, undefined, answer(config, status));

describe('requests to a sleeping server', () => {
  const health = vi.spyOn(axios, 'get');
  const send = vi.fn();
  let client: typeof import('../api/axiosClient');
  let server: typeof import('../api/serverStatus');

  beforeEach(async () => {
    vi.useFakeTimers();
    vi.resetModules();
    health.mockReset().mockResolvedValue({ data: { status: 'UP' } });
    send.mockReset().mockImplementation(async (config) => answer(config));
    client = await import('../api/axiosClient');
    server = await import('../api/serverStatus');
    client.axiosClient.defaults.adapter = send;
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('checks once for many requests, then trusts the server', async () => {
    await Promise.all([
      client.axiosClient.get('/api/products'),
      client.axiosClient.get('/api/orders'),
      client.axiosClient.post('/api/orders', {}),
    ]);
    await client.axiosClient.get('/api/customers');

    expect(health).toHaveBeenCalledTimes(1);
    expect(send).toHaveBeenCalledTimes(4);
    expect(server.getServerStatus()).toBe('ready');
  });

  it('sends a login or an order once, and only after the server is awake', async () => {
    health.mockRejectedValueOnce(noAnswer()).mockRejectedValueOnce(noAnswer());

    const order = client.axiosClient.post('/api/orders', {});
    await vi.advanceTimersByTimeAsync(5_000);
    expect(send).not.toHaveBeenCalled();
    expect(server.getServerStatus()).toBe('waking');

    await vi.advanceTimersByTimeAsync(2_000);
    await order;
    expect(send).toHaveBeenCalledTimes(1);
    expect(server.getServerStatus()).toBe('ready');
  });

  it('never repeats a change that got no answer', async () => {
    send.mockImplementation(async (config) => {
      throw noAnswer(config);
    });

    await expect(client.axiosClient.post('/api/orders', {})).rejects.toThrow('Network Error');
    expect(send).toHaveBeenCalledTimes(1);
  });

  it('repeats a read once, and not forever', async () => {
    send.mockImplementationOnce(async (config) => {
      throw failWith(config, 502);
    });
    await expect(client.axiosClient.get('/api/products')).resolves.toMatchObject({ status: 200 });
    expect(send).toHaveBeenCalledTimes(2);

    send.mockClear().mockImplementation(async (config) => {
      throw failWith(config, 503);
    });
    await expect(client.axiosClient.get('/api/products')).rejects.toMatchObject({ response: { status: 503 } });
    expect(send).toHaveBeenCalledTimes(2);
  });

  it('does not repeat an ordinary error', async () => {
    send.mockImplementation(async (config) => {
      throw failWith(config, 500);
    });

    await expect(client.axiosClient.get('/api/products')).rejects.toMatchObject({ response: { status: 500 } });
    expect(send).toHaveBeenCalledTimes(1);
  });

  it('gives up after three minutes, drops the change, and finishes waiting reads after a retry', async () => {
    health.mockRejectedValue(noAnswer());
    const change = client.axiosClient.post('/api/orders', {}).catch((error: Error) => error.message);
    const read = client.axiosClient.get('/api/products');

    await vi.advanceTimersByTimeAsync(190_000);
    expect(server.getServerStatus()).toBe('unavailable');
    await expect(change).resolves.toContain('Nothing was sent');

    health.mockResolvedValue({ data: { status: 'UP' } });
    server.retryServer();
    await expect(read).resolves.toMatchObject({ status: 200 });
    expect(send).toHaveBeenCalledTimes(1);
    expect(server.getServerStatus()).toBe('ready');
  });

  it('sends nothing while the visitor does nothing', async () => {
    await client.axiosClient.get('/api/products');
    await vi.advanceTimersByTimeAsync(60 * 60_000);

    expect(health).toHaveBeenCalledTimes(1);
    expect(send).toHaveBeenCalledTimes(1);
  });
});
