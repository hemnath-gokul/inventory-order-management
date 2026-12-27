import axios from 'axios';
import { isServerUnreachable } from '../api/serverStatus';
import type { ApiErrorResponse } from '../api/types';

export function extractErrorMessage(error: unknown, fallback = 'Something went wrong. Please try again.'): string {
  if (axios.isAxiosError<ApiErrorResponse>(error)) {
    const data = error.response?.data;
    if (data) {
      if (data.fieldErrors && Object.keys(data.fieldErrors).length > 0) {
        const firstFieldMsg = Object.values(data.fieldErrors)[0];
        if (firstFieldMsg) {
          return `${data.message}: ${firstFieldMsg}`;
        }
      }
      if (data.message) {
        return data.message;
      }
    }
    if (isServerUnreachable(error)) {
      const { method = 'get', url = '' } = error.config ?? {};
      return method.toLowerCase() === 'get' || url.includes('/api/auth/')
        ? 'The server did not answer. Please try again.'
        : 'The server did not answer, so this may or may not have been saved. Check before you try again.';
    }
    if (error.message) {
      return error.message;
    }
  }
  if (error instanceof Error && error.message) {
    return error.message;
  }
  return fallback;
}

/** Someone else changed the same thing first, or the server refused because of the current state. */
export function isConflict(error: unknown): boolean {
  return axios.isAxiosError(error) && error.response?.status === 409;
}
