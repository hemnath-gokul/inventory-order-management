import axios from 'axios';
import {
  axiosClient,
  getInMemoryToken,
  registerSessionRenewer,
  replaceInMemoryToken,
  SessionEndedError,
} from './axiosClient';
import { API_BASE_URL, isServerUnreachable, ServerUnavailableError, waitUntilServerAwake } from './serverStatus';
import type { ApiErrorResponse, LoginRequest, LoginResponse } from './types';

/**
 * Sign-in with a protected cookie (specs/001-refresh-tokens). The access token stays in memory and is renewed
 * only when somebody does something, never by a timer: the server must be able to sleep.
 *
 * The cookie is only sent when the pages and the API share one address. Everywhere else, and while the server
 * has this feature switched off, the app signs in as before.
 */
const SHARES_ADDRESS = API_BASE_URL === '';

/** Says who is signed in, for reloads and for the other tabs. Never a token. */
const MARKER_KEY = 'stockledger_session';
const SIGN_OUT_KEY = 'stockledger_sign_out_pending';
const RENEW_BEFORE_MS = 30_000;
const FIRST_TRY_MS = 5_000;

interface Marker {
  userId: number;
  sessionId: number;
}

interface Current extends Marker {
  token: string;
  expiresAt: number;
}

export interface SessionHandlers {
  /** The server ended the session, or another tab signed out. */
  onEnded: (reason: 'ended' | 'signed-out') => void;
  /** Another person, or another session, is signed in now. */
  onChanged: () => void;
}

let current: Current | null = null;
let csrf: { headerName: string; token: string } | null = null;
let renewal: Promise<void> | null = null;
let restoring: Promise<LoginResponse | null> | null = null;
let handlers: SessionHandlers | null = null;

/** Also false after any sign-out, because the token in memory is another one then. */
export function hasCookieSession(): boolean {
  return current !== null && current.token === getInMemoryToken();
}

/** True for the answer that this module has just received. */
export function hasCookieTokenOf(answer: LoginResponse): boolean {
  return current?.token === answer.accessToken;
}

/** True when a reload should bring somebody back. */
export function canRestore(): boolean {
  return SHARES_ADDRESS && readMarker() !== null && !isSignOutPending();
}

/** Null when the server does not offer this, so the caller signs in as before. */
export function signIn(credentials: LoginRequest): Promise<LoginResponse | null> {
  if (!SHARES_ADDRESS) return Promise.resolve(null);
  return withLock(async () => {
    csrf = await loadCsrf();
    if (!csrf) {
      store(MARKER_KEY, null);
      return null;
    }
    const answer = await send<LoginResponse>('/api/auth/session', credentials);
    // The server has ended the earlier session of this browser, so nothing is left to sign out.
    store(SIGN_OUT_KEY, null);
    if (answer.user.role === 'ROLE_DEMO') {
      store(MARKER_KEY, null);
    } else {
      remember(answer);
    }
    return answer;
  });
}

/** After a reload. Null when nobody is signed in any more. */
export function restore(): Promise<LoginResponse | null> {
  restoring ??= restoreOnce().finally(() => {
    restoring = null;
  });
  return restoring;
}

async function restoreOnce(): Promise<LoginResponse | null> {
  for (let attempt = 1; ; attempt++) {
    await waitUntilServerAwake();
    try {
      const answer = await withLock(renewOnServer);
      if (answer) {
        remember(answer);
      } else {
        store(MARKER_KEY, null);
      }
      return answer;
    } catch {
      if (attempt === 2) throw new ServerUnavailableError();
    }
  }
}

/** Forgets the session here at once. The promise fails when the server could not be told, now or before. */
export async function signOut(): Promise<void> {
  if (!SHARES_ADDRESS) return;
  if (hasCookieSession() || readMarker()) {
    current = null;
    store(SIGN_OUT_KEY, '1');
    store(MARKER_KEY, null);
  }
  await finishSignOut();
}

/** Repeats a sign-out that the server has not confirmed. */
export async function finishSignOut(): Promise<void> {
  if (!SHARES_ADDRESS || !isSignOutPending()) return;
  await withLock(async () => {
    // Somebody may have signed in while this waited.
    if (!isSignOutPending()) return;
    csrf ??= await loadCsrf();
    if (csrf) await send('/api/auth/logout');
    store(SIGN_OUT_KEY, null);
  });
}

export function registerSessionHandlers(next: SessionHandlers): () => void {
  handlers = next;
  const listen = (event: StorageEvent) => {
    if (event.key !== MARKER_KEY && event.key !== null) return;
    const marker = readMarker();
    if (!marker) {
      if (hasCookieSession()) handlers?.onEnded('signed-out');
    } else if (!hasCookieSession() || marker.sessionId !== current?.sessionId) {
      handlers?.onChanged();
    }
  };
  if (SHARES_ADDRESS) window.addEventListener('storage', listen);
  return () => {
    window.removeEventListener('storage', listen);
    handlers = null;
  };
}

registerSessionRenewer({
  isActive: hasCookieSession,
  isDue: () => hasCookieSession() && Date.now() > current!.expiresAt - RENEW_BEFORE_MS,
  renew: () => {
    renewal ??= renewForCurrent(current!).finally(() => {
      renewal = null;
    });
    return renewal;
  },
});

async function renewForCurrent(before: Current): Promise<void> {
  let answer: LoginResponse | null;
  try {
    answer = await withLock(renewOnServer);
  } catch {
    // The request that needed the new token was not sent.
    throw new ServerUnavailableError();
  }
  if (getInMemoryToken() !== before.token) {
    throw new SessionEndedError(false);
  }
  if (!answer) {
    if (readMarker()?.sessionId === before.sessionId) store(MARKER_KEY, null);
    handlers?.onEnded('ended');
    throw new SessionEndedError(false);
  }
  const next = toCurrent(answer);
  if (next.userId !== before.userId || next.sessionId !== before.sessionId) {
    handlers?.onChanged();
    throw new SessionEndedError(false);
  }
  current = next;
  replaceInMemoryToken(next.token);
}

/** Null when the server says that the session is over. */
async function renewOnServer(): Promise<LoginResponse | null> {
  if (isSignOutPending()) return null;
  try {
    return await tryRenewal(FIRST_TRY_MS);
  } catch (error) {
    if (!isServerUnreachable(error)) throw error;
    // The same cookie again. The server gives the same answer for ten seconds (D9). Not cut off, because the
    // server may be waking up.
    return tryRenewal();
  }
}

async function tryRenewal(timeout?: number): Promise<LoginResponse | null> {
  csrf ??= await loadCsrf(timeout);
  if (!csrf) return null;
  try {
    return await send<LoginResponse>('/api/auth/refresh', undefined, timeout);
  } catch (error) {
    if (statusOf(error) === 401 || statusOf(error) === 404) return null;
    throw error;
  }
}

/** Null when the feature is switched off (404) or the server does not know it yet (401). */
async function loadCsrf(timeout?: number) {
  try {
    const { data } = await axiosClient.get('/api/auth/csrf', { isAuthCall: true, timeout });
    return typeof data?.token === 'string' ? { headerName: String(data.headerName), token: data.token } : null;
  } catch (error) {
    if (statusOf(error) === 401 || statusOf(error) === 404) return null;
    throw error;
  }
}

async function send<T>(url: string, body?: unknown, timeout?: number): Promise<T> {
  const post = () =>
    axiosClient.post<T>(url, body, { isAuthCall: true, timeout, headers: { [csrf!.headerName]: csrf!.token } });
  const response = await post().catch(async (error) => {
    // Another tab signed in or out, which changes the CSRF token. Nothing has happened on the server.
    if (!axios.isAxiosError<ApiErrorResponse>(error) || error.response?.data?.code !== 'CSRF_TOKEN') throw error;
    csrf = await loadCsrf(timeout);
    if (!csrf) throw error;
    return post();
  });
  const changed = response.headers?.[csrf!.headerName.toLowerCase()];
  if (typeof changed === 'string') csrf = { ...csrf!, token: changed };
  return response.data;
}

function remember(answer: LoginResponse) {
  current = toCurrent(answer);
  store(MARKER_KEY, JSON.stringify({ userId: current.userId, sessionId: current.sessionId }));
}

function toCurrent(answer: LoginResponse): Current {
  return {
    token: answer.accessToken,
    userId: answer.user.id,
    sessionId: readSessionId(answer.accessToken),
    expiresAt: Date.now() + answer.expiresIn,
  };
}

/** The number of the session. It is no secret, and the server checks the signature. */
function readSessionId(token: string): number {
  try {
    return Number(JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).sid);
  } catch {
    return Number.NaN;
  }
}

/** One browser-wide queue, so a late answer for one person cannot replace the cookie of the next. */
function withLock<T>(work: () => Promise<T>): Promise<T> {
  // Missing on pages without HTTPS. The server also handles simultaneous renewals.
  return navigator.locks ? (navigator.locks.request('stockledger-session', work) as Promise<T>) : work();
}

function statusOf(error: unknown): number | undefined {
  return axios.isAxiosError(error) ? error.response?.status : undefined;
}

function isSignOutPending(): boolean {
  return read(SIGN_OUT_KEY) !== null;
}

function readMarker(): Marker | null {
  try {
    return JSON.parse(read(MARKER_KEY) ?? 'null') as Marker | null;
  } catch {
    return null;
  }
}

function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function store(key: string, value: string | null) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    // Without storage a reload needs a new sign-in.
  }
}
