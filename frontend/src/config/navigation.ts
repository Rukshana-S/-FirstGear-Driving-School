import {
  BookOpen,
  CalendarCheck2,
  CalendarDays,
  CalendarOff,
  Car,
  ClipboardList,
  CreditCard,
  FileCheck2,
  Gauge,
  LayoutDashboard,
  Settings,
  Sparkles,
  TrendingUp,
  UserCheck,
  UserCircle,
  Users,
  Wrench,
} from 'lucide-react';
import type { Role } from '../types/auth';
import type { NavItem } from '../types/navigation';
import { hasPermission } from './permissions';
import { ROLES } from './roles';

export const NAVIGATION_BY_ROLE: Record<Role, NavItem[]> = {
  [ROLES.ADMIN]: [
    { key: 'dashboard', label: 'Dashboard', path: '/dashboard', icon: LayoutDashboard, permission: 'modules:view_all' },
    { key: 'learners', label: 'Learners', path: '/learners', icon: Users, permission: 'learners:manage' },
    { key: 'learner-assignment', label: 'Learner Assignment', path: '/learner-assignment', icon: UserCheck, permission: 'learners:assign_instructor' },
    { key: 'instructors', label: 'Instructors', path: '/instructors', icon: UserCheck, permission: 'instructors:manage' },
    { key: 'courses', label: 'Courses', path: '/courses', icon: BookOpen, permission: 'courses:manage' },
    { key: 'bookings', label: 'Bookings', path: '/bookings', icon: CalendarDays, permission: 'bookings:manage' },
    { key: 'attendance', label: 'Attendance', path: '/attendance', icon: CalendarCheck2, permission: 'attendance:view' },
    { key: 'leave-management', label: 'Leave Management', path: '/leave-management', icon: CalendarOff, permission: 'leave:manage' },
    {
      key: 'fleet-management',
      label: 'Fleet Management',
      path: '/fleet/overview',
      icon: Car,
      permission: 'vehicles:manage',
      children: [
        { key: 'fleet-overview', label: 'Vehicle Overview', path: '/fleet/overview', icon: LayoutDashboard, permission: 'vehicles:manage' },
        { key: 'fleet-maintenance', label: 'Maintenance & Servicing', path: '/fleet/maintenance', icon: Wrench, permission: 'vehicles:manage' },
        { key: 'fleet-documents', label: 'Document Tracking', path: '/fleet/documents', icon: FileCheck2, permission: 'vehicles:manage' },
      ],
    },
    { key: 'payments', label: 'Payments', path: '/payments', icon: CreditCard, permission: 'payments:manage' },
    { key: 'driver-readiness', label: 'Driver Readiness', path: '/driver-readiness', icon: Gauge, permission: 'readiness:view' },
    { key: 'intelligence', label: 'FirstGear Intelligence', path: '/intelligence', icon: Sparkles, permission: 'analytics:view_all' },
    { key: 'settings', label: 'Settings', path: '/settings', icon: Settings, permission: 'settings:access' },
  ],
  [ROLES.STAFF]: [
    { key: 'dashboard', label: 'Dashboard', path: '/dashboard', icon: LayoutDashboard },
    { key: 'learners', label: 'Learners', path: '/learners', icon: Users, permission: 'learners:manage' },
    { key: 'learner-assignment', label: 'Learner Assignment', path: '/learner-assignment', icon: UserCheck, permission: 'learners:assign_instructor' },
    { key: 'courses', label: 'Courses', path: '/courses', icon: BookOpen, permission: 'courses:view' },
    { key: 'bookings', label: 'Bookings', path: '/bookings', icon: CalendarDays, permission: 'bookings:manage' },
    { key: 'my-leave-requests', label: 'My Leave Requests', path: '/my-leave-requests', icon: CalendarOff, permission: 'leave:staff_self' },
    { key: 'payments', label: 'Payments', path: '/payments', icon: CreditCard, permission: 'payments:record' },
    { key: 'driver-readiness', label: 'Driver Readiness', path: '/driver-readiness', icon: Gauge, permission: 'readiness:view' },
    { key: 'intelligence', label: 'FirstGear Intelligence', path: '/intelligence', icon: Sparkles, permission: 'analytics:view_all' },
    { key: 'settings', label: 'Settings', path: '/settings', icon: Settings, permission: 'settings:access' },
  ],
  [ROLES.INSTRUCTOR]: [
    { key: 'dashboard', label: 'Dashboard', path: '/dashboard', icon: LayoutDashboard, permission: 'instructor:dashboard' },
    { key: 'my-bookings', label: 'My Bookings', path: '/my-bookings', icon: CalendarDays, permission: 'instructor:bookings' },
    { key: 'my-learners', label: 'My Learners', path: '/my-learners', icon: Users, permission: 'instructor:learners' },
    { key: 'lesson-records', label: 'Lesson Records', path: '/lesson-records', icon: ClipboardList, permission: 'instructor:lesson_records' },
    { key: 'my-attendance', label: "Learner's Attendance", path: '/my-attendance', icon: CalendarCheck2, permission: 'instructor:attendance' },
    { key: 'leave-management', label: 'Leave Management', path: '/leave-management', icon: CalendarOff, permission: 'leave:instructor' },
    { key: 'driver-readiness', label: 'Driver Readiness', path: '/driver-readiness', icon: Gauge, permission: 'readiness:view' },
    { key: 'my-profile', label: 'My Profile', path: '/my-profile', icon: UserCircle, permission: 'instructor:profile' },
  ],
  [ROLES.LEARNER]: [
    { key: 'dashboard', label: 'Dashboard', path: '/dashboard', icon: LayoutDashboard, permission: 'learner:dashboard' },
    { key: 'my-courses', label: 'My Courses', path: '/my-courses', icon: BookOpen, permission: 'learner:courses' },
    { key: 'my-bookings', label: 'My Bookings', path: '/my-bookings', icon: CalendarDays, permission: 'learner:bookings' },
    { key: 'my-progress', label: 'My Progress', path: '/my-progress', icon: TrendingUp, permission: 'learner:progress' },
    { key: 'payments', label: 'Payments', path: '/payments', icon: CreditCard, permission: 'learner:payments' },
    { key: 'driver-readiness', label: 'Driver Readiness', path: '/driver-readiness', icon: Gauge, permission: 'readiness:view' },
    { key: 'my-absence-requests', label: 'My Absence Requests', path: '/my-absence-requests', icon: CalendarOff, permission: 'leave:learner_self' },
    { key: 'my-profile', label: 'My Profile', path: '/my-profile', icon: UserCircle, permission: 'learner:profile' },
  ],
};

export function getNavigationForRole(role?: Role): NavItem[] {
  if (!role) return [];
  const items = NAVIGATION_BY_ROLE[role] ?? [];
  return items
    .filter((item) => hasPermission(role, item.permission))
    .map((item) =>
      item.children
        ? {
            ...item,
            children: item.children.filter((child) =>
              hasPermission(role, child.permission)
            ),
          }
        : item
    );
}

export function getNavItemByPath(role: Role | undefined, pathname: string): NavItem | null {
  const items = getNavigationForRole(role);
  for (const item of items) {
    if (item.path === pathname) return item;
    if (item.children) {
      const child = item.children.find((c) => c.path === pathname);
      if (child) return child;
    }
  }
  return null;
}
