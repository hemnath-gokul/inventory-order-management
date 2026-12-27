import { createContext } from 'react';
import type { LoginRequest, RoleName, UserSummary } from '../api/types';

export interface AuthContextValue {
  user: UserSummary | null;
  token: string | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (credentials: LoginRequest) => Promise<void>;
  /** Signs in as the read-only demo account (no password needed). */
  loginAsDemo: () => Promise<void>;
  logout: () => void;
  /** Why the last session ended. Shown on the sign-in page. */
  notice?: string | null;
  hasRole: (roles: RoleName[]) => boolean;
}

export const AuthContext = createContext<AuthContextValue | undefined>(undefined);
