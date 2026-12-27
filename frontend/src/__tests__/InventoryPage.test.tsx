import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { categoriesApi } from '../api/categoriesApi';
import { inventoryApi } from '../api/inventoryApi';
import type { RoleName } from '../api/types';
import { AuthContext, type AuthContextValue } from '../context/auth-context';
import { ToastProvider } from '../context/ToastContext';
import { InventoryPage } from '../pages/InventoryPage';

vi.mock('../api/inventoryApi', () => ({
  inventoryApi: {
    list: vi.fn(),
    receive: vi.fn(),
    adjust: vi.fn(),
    listMovements: vi.fn(),
  },
}));

vi.mock('../api/categoriesApi', () => ({
  categoriesApi: {
    list: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    remove: vi.fn(),
  },
}));

function renderInventoryForRole(role: RoleName) {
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
            <InventoryPage />
          </MemoryRouter>
        </ToastProvider>
      </AuthContext.Provider>
    </QueryClientProvider>,
  );
}

describe('InventoryPage', () => {
  beforeEach(() => {
    vi.mocked(categoriesApi.list).mockResolvedValue({
      content: [{ id: 1, name: 'Electronics', description: '', active: true, createdAt: '', updatedAt: '' }],
      page: 0,
      size: 100,
      totalElements: 1,
      totalPages: 1,
    });
    vi.mocked(inventoryApi.list).mockResolvedValue({
      content: [
        {
          productId: 10,
          sku: 'MON-001',
          name: '27-inch 4K Monitor',
          categoryId: 1,
          categoryName: 'Electronics',
          quantity: 12,
          reorderLevel: 5,
          status: 'IN_STOCK',
          version: 0,
        },
        {
          productId: 11,
          sku: 'CAB-002',
          name: 'HDMI Cable',
          categoryId: 1,
          categoryName: 'Electronics',
          quantity: 3,
          reorderLevel: 5,
          status: 'LOW',
          version: 3,
        },
      ],
      page: 0,
      size: 20,
      totalElements: 2,
      totalPages: 1,
    });
  });

  it('renders status chips and hides Adjust action for ROLE_EMPLOYEE', async () => {
    renderInventoryForRole('ROLE_EMPLOYEE');

    expect(await screen.findByText('27-inch 4K Monitor')).toBeInTheDocument();
    expect(screen.getByText('In stock', { selector: 'span' })).toBeInTheDocument();
    expect(screen.getByText('Low', { selector: 'span' })).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /^Receive (27|HDMI)/ })).toHaveLength(2);
    expect(screen.queryByRole('button', { name: /^Adjust/ })).not.toBeInTheDocument();
  });

  it('renders Adjust action for ROLE_ADMIN', async () => {
    renderInventoryForRole('ROLE_ADMIN');

    expect(await screen.findByText('27-inch 4K Monitor')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /^Adjust/ })).toHaveLength(2);
  });

  it('shows the demo account stock levels and history, with Receive and Adjust switched off', async () => {
    renderInventoryForRole('ROLE_DEMO');

    expect(await screen.findByText('27-inch 4K Monitor')).toBeInTheDocument();
    for (const button of screen.getAllByRole('button', { name: /^(Receive|Adjust)/ })) {
      expect(button).toHaveAttribute('aria-disabled', 'true');
      fireEvent.click(button);
    }
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Movements of 27-inch 4K Monitor' })).toHaveAttribute('href', '/inventory/movements?product=10');
  });
});
