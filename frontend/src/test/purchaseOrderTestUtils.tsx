/* eslint-disable react-refresh/only-export-components -- test-only helpers, never hot-reloaded */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import type { ReactElement } from 'react';
import { createMemoryRouter, RouterProvider, useLocation, type InitialEntry } from 'react-router-dom';
import { vi } from 'vitest';
import type { PageResponse, PurchaseOrderResponse, RoleName } from '../api/types';
import { AuthContext, type AuthContextValue } from '../context/auth-context';
import { ToastProvider } from '../context/ToastContext';

export function makeAuth(role: RoleName): AuthContextValue {
  return {
    user: { id: 1, fullName: 'Test User', email: 'user@inventory.local', role },
    token: 'mock-jwt',
    isAuthenticated: true,
    isLoading: false,
    login: vi.fn().mockResolvedValue(undefined),
    loginAsDemo: vi.fn().mockResolvedValue(undefined),
    logout: vi.fn(),
    hasRole: (roles) => roles.includes(role),
  };
}

export function page<T>(content: T[]): PageResponse<T> {
  return { content, page: 0, size: 100, totalElements: content.length, totalPages: 1 };
}

/** Renders the location's pathname and router state so tests can assert on navigation. */
export function LocationProbe() {
  const location = useLocation();
  return (
    <div>
      <div data-testid="location-path">{location.pathname + location.search}</div>
      <pre data-testid="location-state">{JSON.stringify(location.state ?? null)}</pre>
    </div>
  );
}

/** The address of the page under test, with its filters. */
function Address() {
  const { pathname, search } = useLocation();
  return <output aria-label="Address">{pathname + search}</output>;
}

interface RenderOptions {
  role: RoleName;
  path: string;
  initialEntry: InitialEntry;
  /** The page shows its details below its own address, for example /orders/7. */
  withDetails?: boolean;
}

export function renderPage(element: ReactElement, { role, path, initialEntry, withDetails = false }: RenderOptions) {
  // The same kind of router as in the application. Every other address shows itself.
  const router = createMemoryRouter(
    [
      { path, element: <>{element}<Address /></>, children: withDetails ? [{ path: ':id', element: null }] : undefined },
      { path: '*', element: <LocationProbe /> },
    ],
    { initialEntries: [initialEntry] },
  );
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <AuthContext.Provider value={makeAuth(role)}>
        <ToastProvider>
          <RouterProvider router={router} />
        </ToastProvider>
      </AuthContext.Provider>
    </QueryClientProvider>,
  );
}

export function makePurchaseOrder(overrides: Partial<PurchaseOrderResponse> = {}): PurchaseOrderResponse {
  return {
    id: 7,
    poNumber: 'PO-20261211-0007',
    supplierId: 3,
    supplierName: 'Acme Components',
    status: 'ORDERED',
    expectedDate: '2026-12-20',
    notes: null,
    totalCost: 1050,
    createdById: 1,
    createdByEmail: 'admin@inventory.local',
    items: [
      {
        id: 71,
        productId: 10,
        sku: 'CAB-010',
        productName: 'HDMI Cable',
        quantityOrdered: 20,
        quantityReceived: 5,
        remainingQuantity: 15,
        unitCost: 2.5,
        lineTotal: 50,
      },
      {
        id: 72,
        productId: 11,
        sku: 'MON-011',
        productName: '27in Monitor',
        quantityOrdered: 10,
        quantityReceived: 0,
        remainingQuantity: 10,
        unitCost: 100,
        lineTotal: 1000,
      },
    ],
    createdAt: '2026-12-11T09:00:00',
    updatedAt: '2026-12-11T09:30:00',
    ...overrides,
  };
}
