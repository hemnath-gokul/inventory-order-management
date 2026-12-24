import { useSyncExternalStore } from 'react';
import { getServerStatus, subscribeToServerStatus } from '../api/serverStatus';

export function useServerStatus() {
  return useSyncExternalStore(subscribeToServerStatus, getServerStatus);
}
