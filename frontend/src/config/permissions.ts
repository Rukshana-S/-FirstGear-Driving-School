import type { Role } from '../types/auth';
import type { Permission } from '../types/permissions';
import { ROLES } from './roles';

export const ADMIN_PERMISSIONS: readonly Permission[] = [
  'modules:view_all',
  'learners:manage',
  'learners:training_override',
  'learners:toggle_account',
  'instructors:manage',
  'courses:view',
  'courses:manage',
  'bookings:manage',
  'vehicles:manage',
  'attendance:view',
  'attendance:manage',
  'payments:record',
  'payments:request_refund',
  'payments:approve_refund',
  'payments:manage',
  'licences:manage',
  'users:manage',
  'roles:assign',
  'users:toggle_status',
  'settings:access',
  'settings:profile_self',
  'settings:system',
  'leave:manage',
  'learners:assign_instructor',
  'analytics:view_all',
  'readiness:view',
];

export const STAFF_PERMISSIONS: readonly Permission[] = [
  'learners:manage',
  'courses:view',
  'bookings:manage',
  'payments:record',
  'payments:request_refund',
  'licences:manage',
  'settings:access',
  'settings:profile_self',
  'leave:staff_self',
  'learners:assign_instructor',
  'readiness:view',
];

export const INSTRUCTOR_PERMISSIONS: readonly Permission[] = [
  'instructor:dashboard',
  'instructor:bookings',
  'instructor:learners',
  'instructor:lesson_records',
  'instructor:attendance',
  'instructor:profile',
  'leave:instructor',
  'analytics:view_self',
  'readiness:view',
  'readiness:assess',
];

export const LEARNER_PERMISSIONS: readonly Permission[] = [
  'learner:dashboard',
  'learner:courses',
  'learner:bookings',
  'learner:progress',
  'learner:payments',
  'learner:licences',
  'learner:profile',
  'leave:learner_self',
  'readiness:view',
];

export const ROLE_PERMISSIONS: Record<Role, readonly Permission[]> = {
  [ROLES.ADMIN]: ADMIN_PERMISSIONS,
  [ROLES.STAFF]: STAFF_PERMISSIONS,
  [ROLES.INSTRUCTOR]: INSTRUCTOR_PERMISSIONS,
  [ROLES.LEARNER]: LEARNER_PERMISSIONS,
};

export function getPermissionsForRole(role?: Role): readonly Permission[] {
  if (!role) return [];
  return ROLE_PERMISSIONS[role] ?? [];
}

export function hasPermission(role: Role | undefined, permission?: Permission): boolean {
  if (!role) return false;
  if (!permission) return true;
  const permissions = getPermissionsForRole(role);
  return permissions.includes('modules:view_all') || permissions.includes(permission);
}
