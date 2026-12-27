import type { RoleName } from '../api/types';

const ROLES: Record<RoleName, string> = { ROLE_ADMIN: 'Administrator', ROLE_EMPLOYEE: 'Employee', ROLE_DEMO: 'Demo, read-only' };

export function roleName(role?: RoleName): string {
  return role ? ROLES[role] : 'User';
}

/** The first letters of the first and the last name. */
export function initialsOf(name = ''): string {
  const words = name.trim().split(/\s+/);
  return ((words[0]?.[0] ?? '') + (words.length > 1 ? words[words.length - 1][0] : '')).toUpperCase() || '?';
}
