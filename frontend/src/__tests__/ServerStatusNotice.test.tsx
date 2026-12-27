import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AxiosError } from 'axios';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { authApi } from '../api/authApi';
import * as serverStatus from '../api/serverStatus';
import { ServerStatusNotice } from '../components/ServerStatusNotice';
import { AuthProvider } from '../context/AuthContext';
import { useAuth } from '../hooks/useAuth';
import { useServerStatus } from '../hooks/useServerStatus';
import { extractErrorMessage } from '../utils/errorUtils';

vi.mock('../hooks/useServerStatus', () => ({ useServerStatus: vi.fn() }));

describe('ServerStatusNotice', () => {
  it('shows nothing while the server is ready', () => {
    vi.mocked(useServerStatus).mockReturnValue('ready');
    const { container } = render(<ServerStatusNotice />);
    expect(container).toBeEmptyDOMElement();
  });

  it('explains the wait and shows progress while the server wakes up', () => {
    vi.mocked(useServerStatus).mockReturnValue('waking');
    render(<ServerStatusNotice />);
    expect(screen.getByRole('status')).toHaveTextContent('Waking up the demo server');
    expect(screen.getByRole('progressbar', { name: 'Waiting for the server' })).toBeInTheDocument();
  });

  it('offers a retry when the server does not answer', async () => {
    const retry = vi.spyOn(serverStatus, 'retryServer').mockImplementation(() => undefined);
    vi.mocked(useServerStatus).mockReturnValue('unavailable');
    render(<ServerStatusNotice />);
    await userEvent.setup().click(screen.getByRole('button', { name: 'Try again' }));
    expect(retry).toHaveBeenCalledTimes(1);
  });
});

describe('session check while the server is unreachable', () => {
  const me = vi.spyOn(authApi, 'me');
  const user = { id: 1, fullName: 'Asha Admin', email: 'asha@inventory.local', role: 'ROLE_ADMIN' };

  function WhoAmI() {
    const auth = useAuth();
    return <div>{auth.isLoading ? 'checking' : auth.isAuthenticated ? auth.user?.fullName : 'signed out'}</div>;
  }

  beforeEach(() => {
    sessionStorage.setItem('stockledger_access_token', 'token');
    sessionStorage.setItem('stockledger_user', JSON.stringify(user));
  });

  afterEach(() => {
    sessionStorage.clear();
  });

  it('keeps the visitor signed in', async () => {
    me.mockRejectedValue(new AxiosError('Network Error', 'ERR_NETWORK'));
    render(
      <AuthProvider>
        <WhoAmI />
      </AuthProvider>,
    );
    expect(await screen.findByText('Asha Admin')).toBeInTheDocument();
  });

  it('still signs out when the server refuses the session', async () => {
    me.mockRejectedValue({ isAxiosError: true, response: { status: 401 } });
    render(
      <AuthProvider>
        <WhoAmI />
      </AuthProvider>,
    );
    expect(await screen.findByText('signed out')).toBeInTheDocument();
  });
});

describe('message for a request without an answer', () => {
  const failed = (method: string, url: string) =>
    new AxiosError('Network Error', 'ERR_NETWORK', { method, url } as never);

  it('warns that a change may have been saved', () => {
    expect(extractErrorMessage(failed('post', '/api/purchase-orders'))).toContain('may or may not have been saved');
    expect(extractErrorMessage(failed('get', '/api/products'))).toBe('The server did not answer. Please try again.');
    expect(extractErrorMessage(failed('post', '/api/auth/login'))).toBe('The server did not answer. Please try again.');
  });

  it('names the reference of an unexpected failure, but not of a refusal', () => {
    const answer = (status: number) =>
      new AxiosError('x', 'ERR', undefined, undefined, { status, statusText: '', data: { message: 'Not possible.' }, headers: { 'x-request-id': '7f3a-21c9' }, config: {} as never });
    expect(extractErrorMessage(answer(500))).toBe('Not possible. If it happens again, give your administrator this reference: 7f3a-21c9');
    expect(extractErrorMessage(answer(409))).toBe('Not possible.');
  });
});
