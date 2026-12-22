import type {
  AlertItem,
  DashboardStat,
  RecentActivityItem,
  UpcomingLessonItem,
} from '../types/dashboard';

export const ADMIN_DASHBOARD_STATS: DashboardStat[] = [
  {
    id: 'total-learners',
    label: 'Total Learners',
    value: 184,
    detail: '142 active in courses',
    iconKey: 'learners',
  },
  {
    id: 'total-instructors',
    label: 'Total Instructors',
    value: 14,
    detail: '12 available today',
    iconKey: 'instructors',
  },
  {
    id: 'todays-bookings',
    label: "Today's Bookings",
    value: 28,
    detail: '6 highway & 22 city',
    iconKey: 'bookings',
  },
  {
    id: 'pending-payments',
    label: 'Pending Payments',
    value: '₹3,420',
    detail: '9 invoices awaiting payment',
    iconKey: 'payments',
  },
  {
    id: 'available-vehicles',
    label: 'Available Vehicles',
    value: '11 / 14',
    detail: '2 in maintenance, 1 reserved',
    iconKey: 'vehicles',
  },
  {
    id: 'upcoming-licence-tests',
    label: 'Upcoming Licence Tests',
    value: 16,
    detail: 'Scheduled over next 7 days',
    iconKey: 'licences',
  },
];

export const ADMIN_RECENT_ACTIVITY: RecentActivityItem[] = [
  {
    id: 'act-1',
    title: 'New learner enrolled',
    description: 'Amara Patel joined the Car Learner course (20 lessons).',
    timestamp: '18 mins ago',
    category: 'learner',
  },
  {
    id: 'act-2',
    title: 'Lesson booking rescheduled',
    description: 'Liam O’Connor moved session #6 to Thursday at 2:30 PM.',
    timestamp: '1 hour ago',
    category: 'booking',
  },
  {
    id: 'act-3',
    title: 'Payment recorded',
    description: 'Received ₹450 installment from Sophia Chen via card.',
    timestamp: '2 hours ago',
    category: 'payment',
  },
  {
    id: 'act-4',
    title: 'Vehicle inspection logged',
    description: 'Toyota Corolla (FG-104) passed routine dual-control check.',
    timestamp: '4 hours ago',
    category: 'vehicle',
  },
];

export const ADMIN_UPCOMING_LESSONS: UpcomingLessonItem[] = [
  {
    id: 'les-1',
    time: '02:00 PM',
    learnerName: 'Sophia Chen',
    instructorName: 'David Miller',
    vehicleLabel: 'Honda Civic · FG-102',
    lessonType: 'Highway & Merging',
    status: 'Confirmed',
  },
  {
    id: 'les-2',
    time: '03:15 PM',
    learnerName: 'Liam O’Connor',
    instructorName: 'Hannah Brooks',
    vehicleLabel: 'Toyota Corolla · FG-104',
    lessonType: 'Parallel Parking Prep',
    status: 'Confirmed',
  },
  {
    id: 'les-3',
    time: '04:30 PM',
    learnerName: 'Amara Patel',
    instructorName: 'David Miller',
    vehicleLabel: 'Mazda 3 · FG-107',
    lessonType: 'Initial Assessment',
    status: 'Pending',
  },
  {
    id: 'les-4',
    time: '05:30 PM',
    learnerName: 'Ethan Alvarez',
    instructorName: 'Hannah Brooks',
    vehicleLabel: 'Toyota Corolla · FG-104',
    lessonType: 'Mock Road Test',
    status: 'Confirmed',
  },
];

export const ADMIN_ALERTS: AlertItem[] = [
  {
    id: 'alrt-1',
    title: 'Vehicle service due soon',
    description: 'Hyundai i30 (FG-109) reaches 60,000 km inspection in 3 days.',
    severity: 'warning',
  },
  {
    id: 'alrt-2',
    title: 'Overdue invoice follow-up',
    description: '3 learner invoices are more than 7 days past their due date.',
    severity: 'urgent',
  },
  {
    id: 'alrt-3',
    title: 'Instructor permit renewal',
    description: 'Carlos Mendez’s instructor accreditation expires on Jan 15.',
    severity: 'info',
  },
];

export const STAFF_DASHBOARD_STATS: DashboardStat[] = [
  {
    id: 'staff-active-learners',
    label: 'Active Learners',
    value: 142,
    detail: '4 new enrolments this week',
    iconKey: 'learners',
  },
  {
    id: 'staff-todays-bookings',
    label: "Today's Bookings",
    value: 28,
    detail: '2 rescheduled, 0 conflicts',
    iconKey: 'bookings',
  },
  {
    id: 'staff-pending-payments',
    label: 'Pending Payments',
    value: '₹3,420',
    detail: '9 learner invoices open',
    iconKey: 'payments',
  },
  {
    id: 'staff-upcoming-tests',
    label: 'Upcoming Licence Tests',
    value: 16,
    detail: 'Document checks due for 3',
    iconKey: 'licences',
  },
];

export const STAFF_ATTENTION_LEARNERS = [
  {
    id: 'att-1',
    name: 'Amara Patel',
    issue: 'Pending initial payment & missing Learner Permit copy',
    tag: 'Payment & Docs',
  },
  {
    id: 'att-2',
    name: 'Liam O’Connor',
    issue: 'Medical Vision Form pending before upcoming road test',
    tag: 'Document Check',
  },
  {
    id: 'att-3',
    name: 'Noah Takahashi',
    issue: 'Overdue installment and re-test eligibility follow-up',
    tag: 'Overdue',
  },
];

export const STAFF_OFFICE_ACTIVITIES: RecentActivityItem[] = [
  {
    id: 'off-1',
    title: 'Front-desk payment recorded',
    description: 'Logged ₹450 card installment for Sophia Chen.',
    timestamp: '25 mins ago',
    category: 'payment',
  },
  {
    id: 'off-2',
    title: 'Booking confirmed',
    description: 'Assigned David Miller & FG-102 for 2:00 PM highway session.',
    timestamp: '1 hour ago',
    category: 'booking',
  },
  {
    id: 'off-3',
    title: 'Learner file updated',
    description: 'Verified Identity Proof for Amara Patel.',
    timestamp: '3 hours ago',
    category: 'learner',
  },
];

export const STAFF_NOTIFICATIONS: AlertItem[] = [
  {
    id: 'sn-1',
    title: '3 learners missing test documents',
    description: 'Confirm eye test certificates 48 hours before scheduled road tests.',
    severity: 'warning',
  },
  {
    id: 'sn-2',
    title: 'Refund request awaiting Admin approval',
    description: 'Noah Takahashi’s partial refund note is queued for Admin review.',
    severity: 'info',
  },
];
