import type { ReactNode } from 'react';
import type { UseQueryResult } from '@tanstack/react-query';
import { extractErrorMessage } from '../utils/errorUtils';
import { ErrorState } from './ErrorState';
import { LoadingState } from './LoadingState';

/** Loading, failed or there. Each card for itself, so that one failure does not hide the others. */
export function Loaded<T>({ query, rows, children }: { query: UseQueryResult<T>; rows: number; children: (data: T) => ReactNode }) {
  if (query.data !== undefined) return <>{children(query.data)}</>;
  if (query.isError) return <ErrorState message={extractErrorMessage(query.error)} onRetry={() => query.refetch()} />;
  return <LoadingState variant="table" rows={rows - 1} />;
}
