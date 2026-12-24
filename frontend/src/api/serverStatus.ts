import axios from 'axios';

/**
 * The backend runs on a free plan and sleeps after a few quiet minutes. The first request wakes it, which
 * takes a while and can fail. So one small health request does the waiting, and all others queue behind it.
 * Nothing here runs unless a visitor needs the server: a timer that keeps it awake would use up the free hours.
 */
export const API_BASE_URL = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:8080';

/** The server stays awake at least five minutes after its last answer, so a recent answer needs no check. */
const TRUST_ANSWER_MS = 4 * 60_000;
const SHOW_NOTICE_AFTER_MS = 1_500;
const CHECK_TIMEOUT_MS = 60_000;
const PAUSE_BETWEEN_CHECKS_MS = 3_000;
const GIVE_UP_AFTER_MS = 3 * 60_000;

export type ServerStatus = 'ready' | 'waking' | 'unavailable';

/** Thrown before anything is sent, so the visitor can safely try again. */
export class ServerUnavailableError extends Error {
  constructor() {
    super('The server is not answering right now. Nothing was sent. Please try again in a few minutes.');
    this.name = 'ServerUnavailableError';
  }
}

let status: ServerStatus = 'ready';
let lastAnswerAt = Number.NEGATIVE_INFINITY;
let wakeUp: Promise<void> | null = null;
const listeners = new Set<() => void>();

function setStatus(next: ServerStatus) {
  if (status !== next) {
    status = next;
    listeners.forEach((listener) => listener());
  }
}

export function getServerStatus(): ServerStatus {
  return status;
}

export function subscribeToServerStatus(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** True when the application never answered: no response, or an error page from the hosting platform. */
export function isServerUnreachable(error: unknown): boolean {
  if (!axios.isAxiosError(error) || axios.isCancel(error)) {
    return false;
  }
  return !error.response || [502, 503, 504].includes(error.response.status);
}

export function markServerAnswered() {
  lastAnswerAt = Date.now();
  setStatus('ready');
}

export function markServerUnreachable() {
  lastAnswerAt = Number.NEGATIVE_INFINITY;
}

async function checkUntilAwake(): Promise<void> {
  const giveUpAt = Date.now() + GIVE_UP_AFTER_MS;
  const noticeTimer = setTimeout(() => setStatus('waking'), status === 'unavailable' ? 0 : SHOW_NOTICE_AFTER_MS);
  try {
    while (Date.now() < giveUpAt) {
      try {
        await axios.get(`${API_BASE_URL}/api/health`, { timeout: CHECK_TIMEOUT_MS });
        markServerAnswered();
        return;
      } catch (error) {
        if (!isServerUnreachable(error)) {
          markServerAnswered();
          return;
        }
      }
      await new Promise((resolve) => setTimeout(resolve, PAUSE_BETWEEN_CHECKS_MS));
    }
  } finally {
    clearTimeout(noticeTimer);
  }
  setStatus('unavailable');
  throw new ServerUnavailableError();
}

/** Resolves once the server answers. Callers at the same time share one check. */
export function ensureServerAwake(): Promise<void> {
  if (Date.now() - lastAnswerAt < TRUST_ANSWER_MS) {
    return Promise.resolve();
  }
  wakeUp ??= checkUntilAwake().finally(() => {
    wakeUp = null;
  });
  return wakeUp;
}

/** Like ensureServerAwake, but after giving up it waits for the visitor to press "Try again". */
export async function waitUntilServerAwake(): Promise<void> {
  try {
    await ensureServerAwake();
  } catch {
    await new Promise<void>((resolve) => {
      const unsubscribe = subscribeToServerStatus(() => {
        if (status === 'ready') {
          unsubscribe();
          resolve();
        }
      });
    });
  }
}

export function retryServer() {
  // A second failure shows the notice again, so there is nothing to do with the error here.
  ensureServerAwake().catch(() => undefined);
}
