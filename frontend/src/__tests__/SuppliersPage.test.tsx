import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { suppliersApi } from '../api/suppliersApi';
import type { RoleName, SupplierResponse } from '../api/types';
import { AuthContext, type AuthContextValue } from '../context/auth-context';
import { ToastProvider } from '../context/ToastContext';
import { SuppliersPage } from '../pages/SuppliersPage';

vi.mock('../api/suppliersApi', () => ({
  suppliersApi: {
    list: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    remove: vi.fn(),
  },
}));

const globex: SupplierResponse = {
  id: 3,
  name: 'Globex Components',
  contactPerson: 'Hank Scorpio',
  email: 'sales@globex.example',
  phone: '555-0100',
  address: '1 Cypress Creek',
  active: true,
  createdAt: '2026-12-01T10:00:00Z',
  updatedAt: '2026-12-01T10:00:00Z',
};

function renderSuppliersForRole(role: RoleName) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  const authValue: AuthContextValue = {
    user: {
      id: 1,
      fullName: role === 'ROLE_ADMIN' ? 'Admin User' : 'Employee User',
      email: 'user@inventory.local',
      role,
    },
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
          <SuppliersPage />
        </ToastProvider>
      </AuthContext.Provider>
    </QueryClientProvider>,
  );
}

describe('SuppliersPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(suppliersApi.list).mockResolvedValue({
      content: [globex],
      page: 0,
      size: 20,
      totalElements: 1,
      totalPages: 1,
    });
  });

  it('lists suppliers with contact details and status', async () => {
    renderSuppliersForRole('ROLE_EMPLOYEE');

    expect(await screen.findByText('Globex Components')).toBeInTheDocument();
    expect(screen.getByText('Hank Scorpio')).toBeInTheDocument();
    expect(screen.getByText('sales@globex.example')).toBeInTheDocument();
    expect(screen.getByText('Active')).toBeInTheDocument();
    expect(suppliersApi.list).toHaveBeenCalledWith(
      expect.objectContaining({ page: 0, size: 20, sort: 'name,asc' }),
    );
  });

  it('hides create, edit, and delete controls for ROLE_EMPLOYEE', async () => {
    renderSuppliersForRole('ROLE_EMPLOYEE');

    expect(await screen.findByText('Globex Components')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Create Supplier' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Edit Globex Components' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Delete Globex Components' })).not.toBeInTheDocument();
  });

  it('sends the debounced search term to the API', async () => {
    const user = userEvent.setup();
    renderSuppliersForRole('ROLE_EMPLOYEE');
    await screen.findByText('Globex Components');

    await user.type(screen.getByLabelText('Search suppliers'), 'glo');

    await waitFor(() =>
      expect(suppliersApi.list).toHaveBeenCalledWith(expect.objectContaining({ search: 'glo', page: 0 })),
    );
  });

  it('validates the create form before calling the API', async () => {
    const user = userEvent.setup();
    renderSuppliersForRole('ROLE_ADMIN');
    await screen.findByText('Globex Components');

    await user.click(screen.getByRole('button', { name: 'Create Supplier' }));
    const dialog = await screen.findByRole('dialog');
    await user.type(within(dialog).getByLabelText('Email'), 'not-an-email');
    await user.click(within(dialog).getByRole('button', { name: 'Create Supplier' }));

    expect(await within(dialog).findByText('Supplier name is required')).toBeInTheDocument();
    expect(within(dialog).getByText('Enter a valid email')).toBeInTheDocument();
    expect(suppliersApi.create).not.toHaveBeenCalled();
  });

  it('creates a supplier, omitting blank optional fields', async () => {
    const user = userEvent.setup();
    vi.mocked(suppliersApi.create).mockResolvedValue({ ...globex, id: 4, name: 'Initech' });

    renderSuppliersForRole('ROLE_ADMIN');
    await screen.findByText('Globex Components');

    await user.click(screen.getByRole('button', { name: 'Create Supplier' }));
    const dialog = await screen.findByRole('dialog');
    await user.type(within(dialog).getByLabelText('Supplier Name'), 'Initech');
    await user.type(within(dialog).getByLabelText('Phone'), '555-0199');
    await user.click(within(dialog).getByRole('button', { name: 'Create Supplier' }));

    await waitFor(() =>
      expect(suppliersApi.create).toHaveBeenCalledWith({
        name: 'Initech',
        contactPerson: undefined,
        email: undefined,
        phone: '555-0199',
        address: undefined,
      }),
    );
    expect(await screen.findByText('Supplier created')).toBeInTheDocument();
  });

  it('pre-fills the edit form and saves changes', async () => {
    const user = userEvent.setup();
    vi.mocked(suppliersApi.update).mockResolvedValue({ ...globex, name: 'Globex Corp' });

    renderSuppliersForRole('ROLE_ADMIN');
    await user.click(await screen.findByRole('button', { name: 'Edit Globex Components' }));

    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Edit Supplier')).toBeInTheDocument();
    const nameInput = within(dialog).getByLabelText('Supplier Name');
    expect(nameInput).toHaveValue('Globex Components');
    expect(within(dialog).getByLabelText('Email')).toHaveValue('sales@globex.example');

    await user.clear(nameInput);
    await user.type(nameInput, 'Globex Corp');
    await user.click(within(dialog).getByRole('button', { name: 'Save Changes' }));

    await waitFor(() =>
      expect(suppliersApi.update).toHaveBeenCalledWith(3, expect.objectContaining({ name: 'Globex Corp' })),
    );
    expect(await screen.findByText('Supplier updated')).toBeInTheDocument();
  });

  it('deactivates a supplier after confirmation', async () => {
    const user = userEvent.setup();
    vi.mocked(suppliersApi.remove).mockResolvedValue(undefined);

    renderSuppliersForRole('ROLE_ADMIN');
    await user.click(await screen.findByRole('button', { name: 'Delete Globex Components' }));

    const dialog = await screen.findByRole('dialog', { name: 'Delete supplier?' });
    await user.click(within(dialog).getByRole('button', { name: 'Delete Supplier' }));

    await waitFor(() => expect(suppliersApi.remove).toHaveBeenCalled());
    expect(vi.mocked(suppliersApi.remove).mock.calls[0][0]).toBe(3);
    expect(await screen.findByText('Supplier deactivated')).toBeInTheDocument();
  });

  it('shows the API error when a supplier cannot be deleted', async () => {
    const user = userEvent.setup();
    vi.mocked(suppliersApi.remove).mockRejectedValue(new Error('Supplier has active products'));

    renderSuppliersForRole('ROLE_ADMIN');
    await user.click(await screen.findByRole('button', { name: 'Delete Globex Components' }));

    const dialog = await screen.findByRole('dialog', { name: 'Delete supplier?' });
    await user.click(within(dialog).getByRole('button', { name: 'Delete Supplier' }));

    expect(await screen.findByText('Supplier has active products')).toBeInTheDocument();
  });
});
