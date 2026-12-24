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

export function setInMemoryToken(token: string | null) {
  inMemoryToken = token;
}

export function getInMemoryToken(): string | null {
  return inMemoryToken;
}

export function registerUnauthorizedHandler(handler: (() => void) | null) {
  unauthorizedHandler = handler;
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
  }
}

function isRead(config: InternalAxiosRequestConfig): boolean {
  return (config.method ?? 'get').toLowerCase() === 'get';
}

axiosClient.interceptors.request.use(async (config) => {
  // A change waits for the server before it is sent, so it never has to be sent twice.
  await (isRead(config) ? waitUntilServerAwake() : ensureServerAwake());
  if (inMemoryToken) {
    config.headers.Authorization = `Bearer ${inMemoryToken}`;
  }
  return config;
});

axiosClient.interceptors.response.use(
  (response) => {
    markServerAnswered();
    return response;
  },
  (error) => {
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
      unauthorizedHandler?.();
    }
    return Promise.reject(error);
  },
);
