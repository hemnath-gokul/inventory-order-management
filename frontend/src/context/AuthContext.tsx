import { Fragment, useCallback, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { authApi } from '../api/authApi';
import {
  forgetLoadedData,
  registerForbiddenHandler,
  registerUnauthorizedHandler,
  SessionEndedError,
  setInMemoryToken,
} from '../api/axiosClient';
import { isServerUnreachable } from '../api/serverStatus';
import type { LoginRequest, LoginResponse, RoleName, UserResponse, UserSummary } from '../api/types';
import { AuthContext, type AuthContextValue } from './auth-context';

/**
 * Auth storage tradeoff:
 * We hold the JWT in module/React memory and mirror it to sessionStorage so that
 * page reloads within the same browser tab preserve the session while closing
 * the tab clears it (safer than localStorage). Unlike HttpOnly cookies, tokens in
 * sessionStorage remain accessible to JS if XSS occurs, so strict CSP/sanitization
 * and avoiding dangerouslySetInnerHTML are essential.
 */
const TOKEN_STORAGE_KEY = 'stockledger_access_token';
const USER_STORAGE_KEY = 'stockledger_user';

function readStoredToken(): string | null {
  try {
    return sessionStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

function readStoredUser(): UserSummary | null {
  try {
    const raw = sessionStorage.getItem(USER_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as UserSummary) : null;
  } catch {
    return null;
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [token, setToken] = useState<string | null>(() => {
    const initial = readStoredToken();
    setInMemoryToken(initial);
    return initial;
  });
  const [user, setUser] = useState<UserSummary | null>(() => readStoredUser());
  const [isLoading, setIsLoading] = useState<boolean>(() => Boolean(readStoredToken()));

  const [roleChanges, setRoleChanges] = useState(0);
  const role = user?.role;

  const saveProfile = useCallback((profile: UserResponse) => {
    const summary: UserSummary = {
      id: profile.id,
      fullName: profile.fullName,
      email: profile.email,
      role: profile.role,
    };
    setUser(summary);
    try {
      sessionStorage.setItem(USER_STORAGE_KEY, JSON.stringify(summary));
    } catch {
      // Ignore storage errors.
    }
  }, []);

  const clearSession = useCallback(() => {
    setInMemoryToken(null);
    setToken(null);
    setUser(null);
    try {
      sessionStorage.removeItem(TOKEN_STORAGE_KEY);
      sessionStorage.removeItem(USER_STORAGE_KEY);
    } catch {
      // Ignore storage errors in restricted environments.
    }
  }, []);

  useEffect(() => {
    registerUnauthorizedHandler(() => {
      clearSession();
    });
    return () => registerUnauthorizedHandler(null);
  }, [clearSession]);

  useEffect(() => {
    let checking = false;
    registerForbiddenHandler(() => {
      if (checking || !role) return;
      checking = true;
      authApi
        .me()
        .then((profile) => {
          if (profile.role !== role) {
            // The screens start again as well, because forms and dialogs keep copies of what was loaded.
            forgetLoadedData();
            saveProfile(profile);
            setRoleChanges((count) => count + 1);
          }
        })
        .catch(() => {
          // The page already shows that it was refused. A session that ended is handled on its own.
        })
        .finally(() => {
          checking = false;
        });
    });
    return () => registerForbiddenHandler(null);
  }, [role, saveProfile]);

  useEffect(() => {
    if (!token) {
      setIsLoading(false);
      return;
    }

    let cancelled = false;
    authApi
      .me()
      .then((profile) => {
        if (cancelled) return;
        saveProfile(profile);
      })
      .catch((error) => {
        // A server that does not answer says nothing about the session, so keep it.
        // A check that was cancelled belongs to an earlier session, not to the current one.
        if (!cancelled && !isServerUnreachable(error) && !(error instanceof SessionEndedError)) {
          clearSession();
        }
      })
      .finally(() => {
        if (!cancelled) {
          setIsLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [token, clearSession, saveProfile]);

  const startSession = useCallback((response: LoginResponse) => {
    setInMemoryToken(response.accessToken);
    setToken(response.accessToken);
    setUser(response.user);
    try {
      sessionStorage.setItem(TOKEN_STORAGE_KEY, response.accessToken);
      sessionStorage.setItem(USER_STORAGE_KEY, JSON.stringify(response.user));
    } catch {
      // Ignore storage errors.
    }
  }, []);

  const login = useCallback(
    async (credentials: LoginRequest) => {
      startSession(await authApi.login(credentials));
    },
    [startSession],
  );

  const loginAsDemo = useCallback(async () => {
    startSession(await authApi.demoLogin());
  }, [startSession]);

  const hasRole = useCallback(
    (roles: RoleName[]) => Boolean(user && roles.includes(user.role)),
    [user],
  );

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      token,
      isAuthenticated: Boolean(token && user),
      isLoading,
      login,
      loginAsDemo,
      logout: clearSession,
      hasRole,
    }),
    [user, token, isLoading, login, loginAsDemo, clearSession, hasRole],
  );

  return (
    <AuthContext.Provider value={value}>
      <Fragment key={roleChanges}>{children}</Fragment>
    </AuthContext.Provider>
  );
}
