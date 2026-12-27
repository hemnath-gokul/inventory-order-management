import axios, { type InternalAxiosRequestConfig } from 'axios';
import {
  API_BASE_URL,
  ensureServerAwake,
  isServerUnreachable,
  markServerAnswered,
  markServerUnreachable,
  retryServer,
  waitUntilServerAwake,
} from './serverStatus';

let inMemoryToken: string | null = null;
let unauthorizedHandler: (() => void) | null = null;
let forbiddenHandler: (() => void) | null = null;

/** A new one starts with every sign-in and sign-out. A request is only sent and answered in its own session. */
let session = { id: 0, end: new AbortController() };
const sessionEndListeners = new Set<() => void>();

/** The user signed out, or someone else signed in, before the request was finished. */
export class SessionEndedError extends Error {
  constructor(changeWasSent: boolean) {
    super(
      changeWasSent
        ? 'You were signed out before the server answered, so this may or may not have been saved. Check before you try again.'
        : 'You were signed out before this was finished. Nothing was sent.',
    );
    this.name = 'SessionEndedError';
  }
}

export function setInMemoryToken(token: string | null) {
  if (token === inMemoryToken) {
    return;
  }
  const wasSignedIn = inMemoryToken !== null;
  const previous = session;
  inMemoryToken = token;
  session = { id: previous.id + 1, end: new AbortController() };
  previous.end.abort();
  if (wasSignedIn) {
    forgetLoadedData();
  }
}

/** Removes everything loaded so far. Also needed when the same user gets another role. */
export function forgetLoadedData() {
  sessionEndListeners.forEach((listener) => listener());
}

/** Runs when a signed-in user signs out, is signed out, is replaced by another user, or gets another role. */
export function onSessionEnd(listener: () => void): () => void {
  sessionEndListeners.add(listener);
  return () => sessionEndListeners.delete(listener);
}

/** A renewed token of the same person and the same session. Running requests and the kept order stay. */
export function replaceInMemoryToken(token: string) {
  inMemoryToken = token;
}

/** Set by browserSession.ts. Without a cookie session nothing is ever renewed. */
interface SessionRenewer {
  isActive: () => boolean;
  isDue: () => boolean;
  /** Fails when nothing may be sent: the session ended, or the server does not answer. */
  renew: () => Promise<void>;
}

let renewer: SessionRenewer | null = null;

export function registerSessionRenewer(next: SessionRenewer) {
  renewer = next;
}

/** The server refused before it did anything, and only reads and orders may be repeated (D8). */
export class NotSavedError extends Error {
  constructor() {
    super('This was not saved, because your sign-in had to be renewed. Please try again.');
    this.name = 'NotSavedError';
  }
}

export function getInMemoryToken(): string | null {
  return inMemoryToken;
}

export function registerUnauthorizedHandler(handler: (() => void) | null) {
  unauthorizedHandler = handler;
}

/** The menu only offers what the role allows, so a refused request can mean that the role has changed. */
export function registerForbiddenHandler(handler: (() => void) | null) {
  forbiddenHandler = handler;
}

export const axiosClient = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
});

declare module 'axios' {
  interface AxiosRequestConfig {
    /** Set on the one automatic repeat of a read, so it is never repeated again. */
    isRepeat?: boolean;
    /** The session the request was made in. A repeat keeps it. */
    sessionId?: number;
    /** Sign-in, renewal and sign-out themselves. They belong to no session and are never repeated here. */
    isAuthCall?: boolean;
    /** Set on the one repeat after a renewal. */
    isRepeatAfterRenewal?: boolean;
  }
}

function isRead(config: InternalAxiosRequestConfig): boolean {
  return (config.method ?? 'get').toLowerCase() === 'get';
}

function isOrderWithKey(config: InternalAxiosRequestConfig): boolean {
  return config.method?.toLowerCase() === 'post' && config.url === '/api/orders'
    && Boolean(config.headers.get('Idempotency-Key'));
}

/** Only after a 401, which comes before the server does anything. Same person, same session, same content. */
async function renewAndRepeat(config: InternalAxiosRequestConfig) {
  if (config.headers.Authorization === `Bearer ${inMemoryToken}`) {
    await waitInSession(renewer!.renew(), session.end.signal);
  }
  if (!isRead(config) && !isOrderWithKey(config)) {
    throw new NotSavedError();
  }
  return axiosClient({ ...config, isRepeatAfterRenewal: true });
}

/** Waits for the server, but stops waiting as soon as the session ends. */
function waitInSession(serverAwake: Promise<void>, end: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const stop = () => reject(new SessionEndedError(false));
    end.addEventListener('abort', stop, { once: true });
    serverAwake.then(resolve, reject).finally(() => end.removeEventListener('abort', stop));
  });
}

axiosClient.interceptors.request.use(async (config) => {
  if (config.isAuthCall) {
    await ensureServerAwake();
    return config;
  }
  config.sessionId ??= session.id;
  if (config.sessionId === session.id) {
    // A change waits for the server before it is sent, so it never has to be sent twice.
    await waitInSession(isRead(config) ? waitUntilServerAwake() : ensureServerAwake(), session.end.signal);
    if (renewer?.isDue()) {
      await waitInSession(renewer.renew(), session.end.signal);
    }
  }
  // The token below belongs to whoever is signed in now, so this must be the last check before it is added.
  if (config.sessionId !== session.id) {
    throw new SessionEndedError(false);
  }
  if (isRead(config)) {
    // A change that was already sent is not cut off. The server finishes it for the user who made it.
    config.signal ??= session.end.signal;
  }
  if (inMemoryToken) {
    config.headers.Authorization = `Bearer ${inMemoryToken}`;
  }
  return config;
});

axiosClient.interceptors.response.use(
  (response) => {
    markServerAnswered();
    if (!response.config.isAuthCall && response.config.sessionId !== session.id) {
      throw new SessionEndedError(!isRead(response.config));
    }
    return response;
  },
  (error) => {
    if (error.config?.isAuthCall) {
      if (isServerUnreachable(error)) {
        markServerUnreachable();
      } else if (error.response) {
        markServerAnswered();
      }
      return Promise.reject(error);
    }
    if (error.config && error.config.sessionId !== session.id) {
      // A late answer to an earlier user must not be repeated, and must not sign out the current one.
      return Promise.reject(new SessionEndedError(!isRead(error.config)));
    }
    if (isServerUnreachable(error)) {
      markServerUnreachable();
      const config = error.config;
      if (config && isRead(config) && !config.isRepeat) {
        return axiosClient({ ...config, isRepeat: true });
      }
      retryServer();
      return Promise.reject(error);
    }
    if (error.response) {
      markServerAnswered();
    }
    const requestUrl = error.config?.url ?? '';
    const isLoginEndpoint = requestUrl.includes('/api/auth/login');
    if (error.response?.status === 401 && !isLoginEndpoint) {
      if (renewer?.isActive() && !error.config.isRepeatAfterRenewal) {
        return renewAndRepeat(error.config);
      }
      unauthorizedHandler?.();
    }
    if (error.response?.status === 403) {
      forbiddenHandler?.();
    }
    return Promise.reject(error);
  },
);
