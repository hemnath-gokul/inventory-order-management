import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { UserResponse } from '../api/types';
import { usersApi } from '../api/usersApi';
import { AuthContext, type AuthContextValue } from '../context/auth-context';
import { ToastProvider } from '../context/ToastContext';
import { UsersPage } from '../pages/UsersPage';

vi.mock('../api/usersApi', () => ({
  usersApi: {
    list: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    updateStatus: vi.fn(),
    resetPassword: vi.fn(),
  },
}));

const admin: UserResponse = {
  id: 1,
  fullName: 'Alice Admin',
  email: 'alice@inventory.local',
  role: 'ROLE_ADMIN',
  enabled: true,
  createdAt: '2026-12-01T10:00:00Z',
  updatedAt: '2026-12-01T10:00:00Z',
};

const employee: UserResponse = {
  id: 2,
  fullName: 'Ben Employee',
  email: 'ben@inventory.local',
  role: 'ROLE_EMPLOYEE',
  enabled: false,
  createdAt: '2026-12-02T10:00:00Z',
  updatedAt: '2026-12-02T10:00:00Z',
};

function renderUsers(role: 'ROLE_ADMIN' | 'ROLE_DEMO' = 'ROLE_ADMIN') {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  const authValue: AuthContextValue = {
    user: { id: 1, fullName: 'Alice Admin', email: 'alice@inventory.local', role },
    token: 'mock-jwt',
    isAuthenticated: true,
    isLoading: false,
    login: vi.fn().mockResolvedValue(undefined),
    loginAsDemo: vi.fn().mockResolvedValue(undefined),
    logout: vi.fn(),
    hasRole: (roles) => roles.includes(role),
  };

  return render(
    <QueryClientProvider client={queryClient}>
      <AuthContext.Provider value={authValue}>
        <ToastProvider>
          <UsersPage />
        </ToastProvider>
      </AuthContext.Provider>
    </QueryClientProvider>,
  );
}

describe('UsersPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(usersApi.list).mockResolvedValue({
      content: [admin, employee],
      page: 0,
      size: 20,
      totalElements: 2,
      totalPages: 1,
    });
  });

  it('shows the user list to the demo account without any edit controls', async () => {
    renderUsers('ROLE_DEMO');

    expect(await screen.findByText('Ben Employee')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /create user/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /edit alice admin/i })).not.toBeInTheDocument();
  });

  it('lists users with role and status chips', async () => {
    renderUsers();

    expect(await screen.findByText('Alice Admin')).toBeInTheDocument();
    expect(screen.getByText('ben@inventory.local')).toBeInTheDocument();
    expect(screen.getByText('ADMIN')).toBeInTheDocument();
    expect(screen.getByText('EMPLOYEE')).toBeInTheDocument();
    expect(screen.getByText('Active')).toBeInTheDocument();
    expect(screen.getByText('Disabled')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Disable Alice Admin' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Enable Ben Employee' })).toBeInTheDocument();
  });

  it('sends the debounced search term to the API', async () => {
    const user = userEvent.setup();
    renderUsers();
    await screen.findByText('Alice Admin');

    await user.type(screen.getByLabelText('Search users'), 'ben');

    await waitFor(() =>
      expect(usersApi.list).toHaveBeenCalledWith(expect.objectContaining({ search: 'ben', page: 0 })),
    );
  });

  it('rejects a weak password when creating a user', async () => {
    const user = userEvent.setup();
    renderUsers();
    await screen.findByText('Alice Admin');

    await user.click(screen.getByRole('button', { name: 'Create User' }));
    const dialog = await screen.findByRole('dialog');
    await user.type(within(dialog).getByLabelText('Full Name'), 'Cara Clerk');
    await user.type(within(dialog).getByLabelText('Email'), 'cara@inventory.local');
    await user.type(within(dialog).getByLabelText('Password'), 'password');
    await user.click(within(dialog).getByRole('button', { name: 'Create User' }));

    expect(
      await within(dialog).findByText('At least 8 characters with 1 letter and 1 digit'),
    ).toBeInTheDocument();
    expect(usersApi.create).not.toHaveBeenCalled();
  });

  it('creates an employee by default with a valid form', async () => {
    const user = userEvent.setup();
    vi.mocked(usersApi.create).mockResolvedValue({ ...employee, id: 3, fullName: 'Cara Clerk' });

    renderUsers();
    await screen.findByText('Alice Admin');

    await user.click(screen.getByRole('button', { name: 'Create User' }));
    const dialog = await screen.findByRole('dialog');
    await user.type(within(dialog).getByLabelText('Full Name'), 'Cara Clerk');
    await user.type(within(dialog).getByLabelText('Email'), 'cara@inventory.local');
    await user.type(within(dialog).getByLabelText('Password'), 'Passw0rd1');
    await user.click(within(dialog).getByRole('button', { name: 'Create User' }));

    await waitFor(() => expect(usersApi.create).toHaveBeenCalled());
    expect(vi.mocked(usersApi.create).mock.calls[0][0]).toEqual({
      fullName: 'Cara Clerk',
      email: 'cara@inventory.local',
      password: 'Passw0rd1',
      role: 'EMPLOYEE',
    });
    expect(await screen.findByText('User created')).toBeInTheDocument();
  });

  it('pre-fills the edit form with the mapped role and saves changes', async () => {
    const user = userEvent.setup();
    vi.mocked(usersApi.update).mockResolvedValue({ ...admin, fullName: 'Alice A. Admin' });

    renderUsers();
    await user.click(await screen.findByRole('button', { name: 'Edit Alice Admin' }));

    const dialog = await screen.findByRole('dialog');
    const nameInput = within(dialog).getByLabelText('Full Name');
    expect(nameInput).toHaveValue('Alice Admin');
    expect(within(dialog).getByRole('combobox')).toHaveTextContent('Admin');
    expect(within(dialog).getByLabelText('Account enabled')).toBeChecked();

    await user.clear(nameInput);
    await user.type(nameInput, 'Alice A. Admin');
    await user.click(within(dialog).getByRole('button', { name: 'Save Changes' }));

    await waitFor(() =>
      expect(usersApi.update).toHaveBeenCalledWith(1, {
        fullName: 'Alice A. Admin',
        role: 'ADMIN',
        enabled: true,
      }),
    );
    expect(await screen.findByText('User updated')).toBeInTheDocument();
  });

  it('disables an active user after confirmation', async () => {
    const user = userEvent.setup();
    vi.mocked(usersApi.updateStatus).mockResolvedValue({ ...admin, enabled: false });

    renderUsers();
    await user.click(await screen.findByRole('button', { name: 'Disable Alice Admin' }));

    const dialog = await screen.findByRole('dialog', { name: 'Disable user?' });
    expect(within(dialog).getByText(/They will no longer be able to sign in/)).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Disable' }));

    await waitFor(() => expect(usersApi.updateStatus).toHaveBeenCalledWith(1, false));
    expect(await screen.findByText('User disabled')).toBeInTheDocument();
  });

  it('re-enables a disabled user after confirmation', async () => {
    const user = userEvent.setup();
    vi.mocked(usersApi.updateStatus).mockResolvedValue({ ...employee, enabled: true });

    renderUsers();
    await user.click(await screen.findByRole('button', { name: 'Enable Ben Employee' }));

    const dialog = await screen.findByRole('dialog', { name: 'Enable user?' });
    await user.click(within(dialog).getByRole('button', { name: 'Enable' }));

    await waitFor(() => expect(usersApi.updateStatus).toHaveBeenCalledWith(2, true));
    expect(await screen.findByText('User enabled')).toBeInTheDocument();
  });

  it('resets a password once it meets the policy', async () => {
    const user = userEvent.setup();
    vi.mocked(usersApi.resetPassword).mockResolvedValue(undefined);

    renderUsers();
    await user.click(await screen.findByRole('button', { name: 'Reset password for Ben Employee' }));

    const dialog = await screen.findByRole('dialog');
    const passwordInput = within(dialog).getByLabelText('New Password');

    await user.type(passwordInput, 'short1');
    await user.click(within(dialog).getByRole('button', { name: 'Reset Password' }));
    expect(
      await within(dialog).findByText('At least 8 characters with 1 letter and 1 digit'),
    ).toBeInTheDocument();
    expect(usersApi.resetPassword).not.toHaveBeenCalled();

    await user.clear(passwordInput);
    await user.type(passwordInput, 'NewPassw0rd');
    await user.click(within(dialog).getByRole('button', { name: 'Reset Password' }));

    await waitFor(() => expect(usersApi.resetPassword).toHaveBeenCalledWith(2, 'NewPassw0rd'));
    expect(await screen.findByText('Password reset')).toBeInTheDocument();
  });

  it('shows the API error when creating a user fails', async () => {
    const user = userEvent.setup();
    vi.mocked(usersApi.create).mockRejectedValue(new Error('Email already in use'));

    renderUsers();
    await screen.findByText('Alice Admin');

    await user.click(screen.getByRole('button', { name: 'Create User' }));
    const dialog = await screen.findByRole('dialog');
    await user.type(within(dialog).getByLabelText('Full Name'), 'Dup User');
    await user.type(within(dialog).getByLabelText('Email'), 'alice@inventory.local');
    await user.type(within(dialog).getByLabelText('Password'), 'Passw0rd1');
    await user.click(within(dialog).getByRole('button', { name: 'Create User' }));

    expect(await screen.findByText('Email already in use')).toBeInTheDocument();
  });
});
