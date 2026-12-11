import axios from 'axios';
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
    if (error.message) {
      return error.message;
    }
  }
  if (error instanceof Error && error.message) {
    return error.message;
  }
  return fallback;
}
