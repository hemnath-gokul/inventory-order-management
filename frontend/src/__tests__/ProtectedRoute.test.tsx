import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { AuthContext, type AuthContextValue } from '../context/auth-context';
import { ProtectedRoute } from '../routes/ProtectedRoute';
import { RoleRoute } from '../routes/RoleRoute';

function makeAuthValue(overrides: Partial<AuthContextValue> = {}): AuthContextValue {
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

function renderRoutes(authValue: AuthContextValue, initialPath: string) {
  return render(
    <AuthContext.Provider value={authValue}>
      <MemoryRouter initialEntries={[initialPath]}>
        <Routes>
          <Route path="/login" element={<div>Login Screen</div>} />
          <Route element={<ProtectedRoute />}>
            <Route path="/" element={<div>Protected Overview</div>} />
            <Route element={<RoleRoute allowedRoles={['ROLE_ADMIN']} />}>
              <Route path="/users" element={<div>Admin Users Page</div>} />
            </Route>
          </Route>
        </Routes>
      </MemoryRouter>
    </AuthContext.Provider>,
  );
}

describe('ProtectedRoute and RoleRoute', () => {
  it('redirects unauthenticated users to /login', () => {
    renderRoutes(makeAuthValue({ isAuthenticated: false }), '/');
    expect(screen.getByText('Login Screen')).toBeInTheDocument();
  });

  it('renders protected content when authenticated', () => {
    renderRoutes(
      makeAuthValue({
        isAuthenticated: true,
        user: {
          id: 2,
          fullName: 'Staff User',
          email: 'staff@inventory.local',
          role: 'ROLE_EMPLOYEE',
        },
        hasRole: (roles) => roles.includes('ROLE_EMPLOYEE'),
      }),
      '/',
    );

    expect(screen.getByText('Protected Overview')).toBeInTheDocument();
  });

  it('blocks non-admin employee from ADMIN-only route', () => {
    renderRoutes(
      makeAuthValue({
        isAuthenticated: true,
        user: {
          id: 2,
          fullName: 'Staff User',
          email: 'staff@inventory.local',
          role: 'ROLE_EMPLOYEE',
        },
        hasRole: (roles) => roles.includes('ROLE_EMPLOYEE'),
      }),
      '/users',
    );

    expect(screen.getByRole('heading', { name: 'You cannot open this page' })).toBeInTheDocument();
    expect(screen.queryByText('Admin Users Page')).not.toBeInTheDocument();
  });

  it('allows ADMIN user onto ADMIN-only route', () => {
    renderRoutes(
      makeAuthValue({
        isAuthenticated: true,
        user: {
          id: 1,
          fullName: 'System Admin',
          email: 'admin@inventory.local',
          role: 'ROLE_ADMIN',
        },
        hasRole: (roles) => roles.includes('ROLE_ADMIN'),
      }),
      '/users',
    );

    expect(screen.getByText('Admin Users Page')).toBeInTheDocument();
  });
});
