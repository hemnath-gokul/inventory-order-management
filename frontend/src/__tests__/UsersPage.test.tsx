import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { UserResponse } from '../api/types';
import { usersApi } from '../api/usersApi';
import { UsersPage } from '../pages/UsersPage';
import { page, renderPage } from '../test/purchaseOrderTestUtils';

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

const demo: UserResponse = { ...employee, id: 3, fullName: 'Dana Demo', email: 'demo@inventory.local', role: 'ROLE_DEMO', enabled: true };

// The signed-in person has the id 1, like Alice.
const renderUsers = (role: 'ROLE_ADMIN' | 'ROLE_DEMO' = 'ROLE_ADMIN') =>
  renderPage(<UsersPage />, { role, path: '/users', initialEntry: '/users' });

describe('UsersPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(usersApi.list).mockResolvedValue(page([admin, employee, demo]));
  });

  it('lets the demo look, but change nothing', async () => {
    const user = userEvent.setup();
    renderUsers('ROLE_DEMO');
    for (const name of ['Edit Ben Employee', 'Set a new password for Ben Employee', 'Enable Ben Employee', 'Add user']) {
      const button = await screen.findByRole('button', { name });
      expect(button).toHaveAttribute('aria-disabled', 'true');
      await user.click(button);
    }
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('lists everybody with role and state, and what can be changed', async () => {
    renderUsers();
    expect(await screen.findByText('Alice Admin (you)')).toBeInTheDocument();
    expect(screen.getByText('ben@inventory.local')).toBeInTheDocument();
    expect(screen.getByText('Administrator')).toBeInTheDocument();
    expect(screen.getByText('Employee')).toBeInTheDocument();
    expect(screen.getByText('Disabled')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Enable Ben Employee' })).toBeInTheDocument();
    // The server refuses both, so they are not offered.
    expect(screen.queryByRole('button', { name: 'Disable Alice Admin' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Edit Dana Demo' })).not.toBeInTheDocument();
    expect(screen.getByText('Set up on the server')).toBeInTheDocument();
  });

  it('searches after a short pause', async () => {
    const user = userEvent.setup();
    renderUsers();
    await user.type(await screen.findByLabelText('Name or email'), 'ben');
    await waitFor(() => expect(usersApi.list).toHaveBeenLastCalledWith(expect.objectContaining({ search: 'ben', page: 0 })));
  });

  async function fillNewUser(password: string) {
    const user = userEvent.setup();
    renderUsers();
    await user.click(await screen.findByRole('button', { name: 'Add user' }));
    const dialog = within(await screen.findByRole('dialog', { name: 'Add user' }));
    await user.type(dialog.getByLabelText('Name'), 'Cara Clerk');
    await user.type(dialog.getByLabelText('Email'), 'cara@inventory.local');
    await user.type(dialog.getByLabelText('First password'), password);
    await user.click(dialog.getByRole('button', { name: 'Add user' }));
    return dialog;
  }

  it('refuses a weak password for a new user', async () => {
    const dialog = await fillNewUser('password');
    await waitFor(() => expect(dialog.getByLabelText('First password')).toBeInvalid());
    expect(usersApi.create).not.toHaveBeenCalled();
  });

  it('adds an employee unless another role is chosen', async () => {
    vi.mocked(usersApi.create).mockResolvedValue({ ...employee, id: 4, fullName: 'Cara Clerk' });
    await fillNewUser('Passw0rd1');
    expect(await screen.findByText('User added')).toBeInTheDocument();
    expect(usersApi.create).toHaveBeenCalledWith({
      fullName: 'Cara Clerk', email: 'cara@inventory.local', password: 'Passw0rd1', role: 'EMPLOYEE',
    });
  });

  it('keeps what was typed when the server refuses the new user', async () => {
    vi.mocked(usersApi.create).mockRejectedValue(new Error('Email already in use'));
    const dialog = await fillNewUser('Passw0rd1');
    expect(await dialog.findByText('Email already in use')).toBeInTheDocument();
    expect(dialog.getByLabelText('Name')).toHaveValue('Cara Clerk');
  });

  it('changes name and role, and leaves the account as it was', async () => {
    const user = userEvent.setup();
    vi.mocked(usersApi.update).mockResolvedValue(employee);
    renderUsers();
    await user.click(await screen.findByRole('button', { name: 'Edit Ben Employee' }));
    const dialog = within(await screen.findByRole('dialog', { name: 'Edit user' }));
    await user.click(dialog.getByRole('combobox', { name: 'Role' }));
    await user.click(await screen.findByRole('option', { name: /^Administrator/ }));
    await user.click(dialog.getByRole('button', { name: 'Save user' }));
    await waitFor(() => expect(usersApi.update).toHaveBeenCalledWith(2, { fullName: 'Ben Employee', role: 'ADMIN', enabled: false }));
    expect(await screen.findByText('User saved')).toBeInTheDocument();
  });

  it('does not offer to change the own role', async () => {
    const user = userEvent.setup();
    vi.mocked(usersApi.update).mockResolvedValue(admin);
    renderUsers();
    await user.click(await screen.findByRole('button', { name: 'Edit Alice Admin' }));
    const dialog = within(await screen.findByRole('dialog', { name: 'Edit user' }));
    expect(dialog.queryByRole('combobox')).not.toBeInTheDocument();
    expect(dialog.getByText(/You cannot change your own role/)).toBeInTheDocument();
    await user.type(dialog.getByLabelText('Name'), ' Rao');
    await user.click(dialog.getByRole('button', { name: 'Save user' }));
    await waitFor(() => expect(usersApi.update).toHaveBeenCalledWith(1, { fullName: 'Alice Admin Rao', role: 'ADMIN', enabled: true }));
  });

  it.each([
    [false, 'Enable', 'User enabled'],
    [true, 'Disable', 'User disabled'],
  ])('switches an account (enabled: %s) only after a question', async (enabled, verb, toast) => {
    const user = userEvent.setup();
    vi.mocked(usersApi.list).mockResolvedValue(page([admin, { ...employee, enabled }]));
    vi.mocked(usersApi.updateStatus).mockResolvedValue(employee);
    renderUsers();
    await user.click(await screen.findByRole('button', { name: `${verb} Ben Employee` }));
    const dialog = within(await screen.findByRole('dialog', { name: `${verb} Ben Employee?` }));
    expect(usersApi.updateStatus).not.toHaveBeenCalled();
    await user.click(dialog.getByRole('button', { name: `${verb} user` }));
    await waitFor(() => expect(usersApi.updateStatus).toHaveBeenCalledWith(2, !enabled));
    expect(await screen.findByText(toast)).toBeInTheDocument();
  });

  it('sets a new password once it is strong enough', async () => {
    const user = userEvent.setup();
    vi.mocked(usersApi.resetPassword).mockResolvedValue(undefined);
    renderUsers();
    await user.click(await screen.findByRole('button', { name: 'Set a new password for Ben Employee' }));
    const dialog = within(await screen.findByRole('dialog', { name: 'Set a new password' }));
    const field = dialog.getByLabelText('New password');
    await user.type(field, 'short1');
    await user.click(dialog.getByRole('button', { name: 'Set password' }));
    await waitFor(() => expect(field).toBeInvalid());
    expect(usersApi.resetPassword).not.toHaveBeenCalled();

    await user.clear(field);
    await user.type(field, 'NewPassw0rd');
    await user.click(dialog.getByRole('button', { name: 'Set password' }));
    await waitFor(() => expect(usersApi.resetPassword).toHaveBeenCalledWith(2, 'NewPassw0rd'));
    expect(await screen.findByText('Password set')).toBeInTheDocument();
  });

  it('asks for the current password when it is the own one', async () => {
    const user = userEvent.setup();
    renderUsers();
    await user.click(await screen.findByRole('button', { name: 'Change your password' }));
    const dialog = within(await screen.findByRole('dialog', { name: 'Change your password' }));
    expect(dialog.getByLabelText('Current password')).toBeInTheDocument();
  });
});
