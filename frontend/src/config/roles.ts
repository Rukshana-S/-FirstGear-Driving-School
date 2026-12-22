import type { Role, RoleMeta } from '../types/auth';

export const ROLES = {
  ADMIN: 'admin',
  STAFF: 'staff',
  INSTRUCTOR: 'instructor',
  LEARNER: 'learner',
} as const;

export const ROLE_META: Record<Role, RoleMeta> = {
  [ROLES.ADMIN]: {
    label: 'Admin',
    defaultPath: '/dashboard',
    badgeClass: 'bg-[#B46A72] text-white border-[#F7C8D3]/70',
    description: 'Full platform oversight, operations, and user administration.',
  },
  [ROLES.STAFF]: {
    label: 'Staff',
    defaultPath: '/dashboard',
    badgeClass: 'bg-[#A9B7C6] text-[#2D3A47] border-[#FFF7E6]/70',
    description: 'Front-desk coordination, learners, bookings, and billing.',
  },
  [ROLES.INSTRUCTOR]: {
    label: 'Instructor',
    defaultPath: '/dashboard',
    badgeClass: 'bg-[#F7C8D3] text-[#2D3A47] border-[#FFF7E6]/70',
    description: 'Schedule management, learner progress, and lesson records.',
  },
  [ROLES.LEARNER]: {
    label: 'Learner',
    defaultPath: '/dashboard',
    badgeClass: 'bg-[#A8B58A] text-[#2D3A47] border-[#FFF7E6]/70',
    description: 'Course overview, bookings, progress, and licence status.',
  },
};
