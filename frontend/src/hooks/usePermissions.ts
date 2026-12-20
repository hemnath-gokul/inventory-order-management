import { useAuth } from './useAuth';

/**
 * What the signed-in user may see and do in the UI.
 * The backend enforces the same rules; this only decides which buttons to show.
 */
export function usePermissions() {
  const { hasRole } = useAuth();
  return {
    /** Store owner: can change anything, including users and purchase orders. */
    isAdmin: hasRole(['ROLE_ADMIN']),
    /** Admins and the demo account see admin-only data such as cost, profit and reports. */
    canViewAdminData: hasRole(['ROLE_ADMIN', 'ROLE_DEMO']),
    /** The recruiter demo account: sees everything, changes nothing. */
    isReadOnly: hasRole(['ROLE_DEMO']),
    /** Staff-level writes such as taking orders, receiving stock and editing customers. */
    canWrite: hasRole(['ROLE_ADMIN', 'ROLE_EMPLOYEE']),
  };
}
