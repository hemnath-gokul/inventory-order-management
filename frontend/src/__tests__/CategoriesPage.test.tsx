import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { categoriesApi } from '../api/categoriesApi';
import type { RoleName } from '../api/types';
import { AuthContext, type AuthContextValue } from '../context/auth-context';
import { ToastProvider } from '../context/ToastContext';
import { CategoriesPage } from '../pages/CategoriesPage';

vi.mock('../api/categoriesApi', () => ({
  categoriesApi: {
    list: vi.fn(),
    getById: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    remove: vi.fn(),
  },
}));

function renderCategoriesForRole(role: RoleName) {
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
          <MemoryRouter>
            <CategoriesPage />
          </MemoryRouter>
        </ToastProvider>
      </AuthContext.Provider>
    </QueryClientProvider>,
  );
}

describe('CategoriesPage role-gated controls', () => {
  beforeEach(() => {
    vi.mocked(categoriesApi.list).mockResolvedValue({
      content: [
        {
          id: 1,
          name: 'Electronics',
          description: 'Gadgets and accessories',
          active: true,
          createdAt: '2026-12-01T10:00:00Z',
          updatedAt: '2026-12-01T10:00:00Z',
        },
      ],
      page: 0,
      size: 20,
      totalElements: 1,
      totalPages: 1,
    });
  });

  it('hides create, edit, and delete controls for ROLE_EMPLOYEE', async () => {
    renderCategoriesForRole('ROLE_EMPLOYEE');

    expect(await screen.findByText('Electronics')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Add category' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Edit Electronics' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Remove Electronics' })).not.toBeInTheDocument();
  });

  it('renders create, edit, and delete controls for ROLE_ADMIN', async () => {
    renderCategoriesForRole('ROLE_ADMIN');

    expect(await screen.findByText('Electronics')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Add category' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Edit Electronics' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Remove Electronics' })).toBeInTheDocument();
  });
});
