import { Fragment, useCallback, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { authApi } from '../api/authApi';
import * as browserSession from '../api/browserSession';
import {
  forgetLoadedData,
  registerForbiddenHandler,
  registerUnauthorizedHandler,
  SessionEndedError,
  setInMemoryToken,
} from '../api/axiosClient';
import { isServerUnreachable } from '../api/serverStatus';
import type { LoginRequest, LoginResponse, RoleName, UserResponse, UserSummary } from '../api/types';
import { hasOpenOrder } from '../utils/openOrder';
import { AuthContext, type AuthContextValue } from './auth-context';

/**
 * Where the sign-in is kept:
 * - With a cookie session (browserSession.ts) the access token is only in memory. A reload renews it.
 * - Otherwise, and always for the demo, the token is also in sessionStorage, so a reload in the same tab keeps it.
 *   Scripts can read it there, so avoid dangerouslySetInnerHTML.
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

const ENDED = 'Your session has ended. Please sign in again.';
const ORDER_UNCLEAR = ' Your last order may have been saved. Check the order list before you enter it again.';
const SIGN_OUT_UNCONFIRMED =
  'You are signed out here, but the server did not answer. Open this page again later to finish the sign-out, above all on a shared computer.';
const NOT_RESTORED = 'The server did not answer. Reload the page to continue, or sign in again.';

export function AuthProvider({ children }: { children: ReactNode }) {
  const [restoring, setRestoring] = useState(() => browserSession.canRestore());
  const [notice, setNotice] = useState<string | null>(null);
  const [token, setToken] = useState<string | null>(() => {
    if (restoring) return null;
    const initial = readStoredToken();
    setInMemoryToken(initial);
    return initial;
  });
  const [user, setUser] = useState<UserSummary | null>(() => (restoring ? null : readStoredUser()));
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

  const startSession = useCallback(
    (response: LoginResponse) => {
      const inCookie = browserSession.hasCookieTokenOf(response);
      if (inCookie) clearSession();
      setInMemoryToken(response.accessToken);
      setToken(response.accessToken);
      setUser(response.user);
      setNotice(null);
      if (inCookie) return;
      try {
        sessionStorage.setItem(TOKEN_STORAGE_KEY, response.accessToken);
        sessionStorage.setItem(USER_STORAGE_KEY, JSON.stringify(response.user));
      } catch {
        // Ignore storage errors.
      }
    },
    [clearSession],
  );

  const restore = useCallback(async () => {
    try {
      const response = await browserSession.restore();
      if (response) {
        startSession(response);
      } else {
        setNotice(ENDED + (hasOpenOrder() ? ORDER_UNCLEAR : ''));
        clearSession();
        // Also needed when nothing was loaded yet, because the kept order survives a reload.
        forgetLoadedData();
      }
    } catch {
      setNotice(NOT_RESTORED);
    } finally {
      setRestoring(false);
    }
  }, [clearSession, startSession]);

  useEffect(() => {
    if (browserSession.canRestore()) {
      void restore();
    } else {
      browserSession.finishSignOut().catch(() => setNotice(SIGN_OUT_UNCONFIRMED));
    }
  }, [restore]);

  useEffect(() => {
    let stopWaiting = () => {};
    const unregister = browserSession.registerSessionHandlers({
      onEnded: (reason) => {
        if (reason === 'ended') setNotice(ENDED + (hasOpenOrder() ? ORDER_UNCLEAR : ''));
        clearSession();
      },
      onChanged: () => {
        clearSession();
        setRestoring(true);
        stopWaiting();
        // A tab in the background asks the server only when somebody looks at it.
        const resume = () => {
          if (document.hidden) return;
          stopWaiting();
          void restore();
        };
        stopWaiting = () => document.removeEventListener('visibilitychange', resume);
        document.addEventListener('visibilitychange', resume);
        resume();
      },
    });
    return () => {
      stopWaiting();
      unregister();
    };
  }, [clearSession, restore]);

  useEffect(() => {
    registerUnauthorizedHandler(() => {
      if (browserSession.hasCookieSession()) setNotice(ENDED);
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
          if (profile.role === role) {
            checking = false;
            return;
          }
          // The screens start again as well, because forms and dialogs keep copies of what was loaded.
          // Until they do, the old page may ask and be refused again. That needs no second check.
          forgetLoadedData();
          saveProfile(profile);
          setRoleChanges((count) => count + 1);
        })
        .catch(() => {
          // The page already shows that it was refused. A session that ended is handled on its own.
          checking = false;
        });
    });
    return () => registerForbiddenHandler(null);
  }, [role, saveProfile]);

  useEffect(() => {
    // The answer that brought a cookie session already has the current profile.
    if (!token || browserSession.hasCookieSession()) {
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

  const login = useCallback(
    async (credentials: LoginRequest) => {
      startSession((await browserSession.signIn(credentials)) ?? (await authApi.login(credentials)));
    },
    [startSession],
  );

  const loginAsDemo = useCallback(async () => {
    // The demo route knows nothing about the cookie, so an earlier session is ended first.
    await browserSession.signOut();
    startSession(await authApi.demoLogin());
  }, [startSession]);

  const logout = useCallback((reason?: string) => {
    const finished = browserSession.signOut();
    setNotice(reason ?? null);
    clearSession();
    finished.catch(() => setNotice(SIGN_OUT_UNCONFIRMED));
  }, [clearSession]);

  const hasRole = useCallback(
    (roles: RoleName[]) => Boolean(user && roles.includes(user.role)),
    [user],
  );

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      token,
      isAuthenticated: Boolean(token && user),
      isLoading: isLoading || restoring,
      login,
      loginAsDemo,
      logout,
      notice,
      hasRole,
    }),
    [user, token, isLoading, restoring, login, loginAsDemo, logout, notice, hasRole],
  );

  return (
    <AuthContext.Provider value={value}>
      <Fragment key={roleChanges}>{children}</Fragment>
    </AuthContext.Provider>
  );
}
