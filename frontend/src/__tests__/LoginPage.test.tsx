import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { authApi } from '../api/authApi';
import { AuthContext, type AuthContextValue } from '../context/auth-context';
import { LoginPage } from '../pages/LoginPage';

vi.mock('../api/authApi', () => ({
  authApi: {
    demoStatus: vi.fn(),
  },
}));

function createAuthValue(overrides: Partial<AuthContextValue> = {}): AuthContextValue {
  return {
    user: null,
    token: null,
    isAuthenticated: false,
    isLoading: false,
    login: vi.fn().mockResolvedValue(undefined),
    loginAsDemo: vi.fn().mockResolvedValue(undefined),
    logout: vi.fn(),
    hasRole: () => false,
    ...overrides,
  };
}

function renderLoginPage(authValue: AuthContextValue) {
  return render(
    <AuthContext.Provider value={authValue}>
      <MemoryRouter initialEntries={['/login']}>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/" element={<div>Dashboard Home</div>} />
        </Routes>
      </MemoryRouter>
    </AuthContext.Provider>,
  );
}

describe('LoginPage', () => {
  beforeEach(() => {
    vi.mocked(authApi.demoStatus).mockResolvedValue({ enabled: false });
  });

  it('hides the demo button when the server has the demo switched off', async () => {
    renderLoginPage(createAuthValue());

    await waitFor(() => expect(authApi.demoStatus).toHaveBeenCalled());
    expect(screen.queryByRole('button', { name: /try the demo/i })).not.toBeInTheDocument();
  });

  it('signs in as the read-only demo user from the Try the demo button', async () => {
    vi.mocked(authApi.demoStatus).mockResolvedValue({ enabled: true });
    const user = userEvent.setup();
    const loginAsDemo = vi.fn().mockResolvedValue(undefined);
    renderLoginPage(createAuthValue({ loginAsDemo }));

    await user.click(await screen.findByRole('button', { name: /try the demo/i }));

    expect(loginAsDemo).toHaveBeenCalledTimes(1);
    expect(await screen.findByText('Dashboard Home')).toBeInTheDocument();
  });

  it('sends one demo login while the first is still waiting', async () => {
    vi.mocked(authApi.demoStatus).mockResolvedValue({ enabled: true });
    const user = userEvent.setup();
    const loginAsDemo = vi.fn(() => new Promise<void>(() => undefined));
    renderLoginPage(createAuthValue({ loginAsDemo }));

    await user.dblClick(await screen.findByRole('button', { name: /try the demo/i }));

    expect(loginAsDemo).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: 'Sign In' })).toBeDisabled();
  });

  it('shows validation errors when submitting empty fields', async () => {
    const user = userEvent.setup();
    const authValue = createAuthValue();
    renderLoginPage(authValue);

    await user.click(screen.getByRole('button', { name: 'Sign In' }));

    expect(await screen.findByText('Email is required')).toBeInTheDocument();
    expect(screen.getByText('Password is required')).toBeInTheDocument();
    expect(authValue.login).not.toHaveBeenCalled();
  });

  it('shows validation error for invalid email format', async () => {
    const user = userEvent.setup();
    const authValue = createAuthValue();
    renderLoginPage(authValue);

    await user.type(screen.getByLabelText('Email'), 'not-an-email');
    await user.type(screen.getByLabelText('Password'), 'Admin1234');
    await user.click(screen.getByRole('button', { name: 'Sign In' }));

    expect(await screen.findByText('Enter a valid email address')).toBeInTheDocument();
    expect(authValue.login).not.toHaveBeenCalled();
  });

  it('submits credentials and navigates on success', async () => {
    const user = userEvent.setup();
    const login = vi.fn().mockResolvedValue(undefined);
    renderLoginPage(createAuthValue({ login }));

    await user.type(screen.getByLabelText('Email'), 'admin@inventory.local');
    await user.type(screen.getByLabelText('Password'), 'Admin1234');
    await user.click(screen.getByRole('button', { name: 'Sign In' }));

    await waitFor(() => {
      expect(login).toHaveBeenCalledWith({
        email: 'admin@inventory.local',
        password: 'Admin1234',
      });
    });
    expect(await screen.findByText('Dashboard Home')).toBeInTheDocument();
  });

  it('displays backend error message when authentication fails', async () => {
    const user = userEvent.setup();
    const login = vi.fn().mockRejectedValue({
      isAxiosError: true,
      response: { data: { message: 'Invalid email or password' } },
    });
    renderLoginPage(createAuthValue({ login }));

    await user.type(screen.getByLabelText('Email'), 'admin@inventory.local');
    await user.type(screen.getByLabelText('Password'), 'wrongpass');
    await user.click(screen.getByRole('button', { name: 'Sign In' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Invalid email or password');
  });
});
