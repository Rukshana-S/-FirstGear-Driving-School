import { firstgearApi, getAuthToken } from '../services/apiClient';
import {
  MOCK_BOOKINGS,
  MOCK_COURSES,
  MOCK_INSTRUCTORS,
  MOCK_LEARNERS,
  MOCK_LICENCES,
  MOCK_PAYMENTS,
} from './mockAdminData';
import { MOCK_MANAGED_USERS } from './mockUsers';
import type {
  BookingRecord,
  CourseRecord,
  InstructorRecord,
  LearnerLicenceStatus,
  LearnerPaymentStatus,
  LearnerRecord,
  LicenceRecord,
  PaymentRecord,
} from '../types/admin';
import type { ManagedUser } from '../types/user';

export const DATA_KEYS = {
  USERS: 'firstgear_users_v1',
  LEARNERS: 'firstgear_learners_v1',
  INSTRUCTORS: 'firstgear_admin_instructors_v1',
  COURSES: 'firstgear_courses_v1',
  BOOKINGS: 'firstgear_bookings_v1',
  PAYMENTS: 'firstgear_payments_v1',
  LICENCES: 'firstgear_licences_v1',
} as const;

export const FIRSTGEAR_DATA_EVENT = 'firstgear-data-updated';
export const FIRSTGEAR_SYNC_EVENT = 'firstgear-backend-synced';

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (raw) {
      const parsed = JSON.parse(raw) as T;
      if (Array.isArray(fallback) && Array.isArray(parsed)) {
        return parsed;
      }
      if (!Array.isArray(fallback) && parsed && typeof parsed === 'object') {
        return parsed;
      }
    }
  } catch {
    // Fallback cleanly if storage is corrupted or unavailable
  }
  return fallback;
}

function writeJson<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    window.dispatchEvent(new CustomEvent(FIRSTGEAR_DATA_EVENT, { detail: key }));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadManagedUsers(): ManagedUser[] {
  return readJson<ManagedUser[]>(DATA_KEYS.USERS, MOCK_MANAGED_USERS);
}

export function saveManagedUsers(users: ManagedUser[]): void {
  writeJson(DATA_KEYS.USERS, users);
}

export function loadLearners(): LearnerRecord[] {
  return readJson<LearnerRecord[]>(DATA_KEYS.LEARNERS, MOCK_LEARNERS);
}

export function saveLearners(learners: LearnerRecord[]): void {
  writeJson(DATA_KEYS.LEARNERS, learners);
}

export function loadInstructors(): InstructorRecord[] {
  const list = readJson<InstructorRecord[]>(
    DATA_KEYS.INSTRUCTORS,
    MOCK_INSTRUCTORS
  );
  return list.map((ins, idx) => ({
    ...ins,
    courses:
      ins.courses && ins.courses.length > 0
        ? [ins.courses[0]]
        : [
            ['Car Learner', 'Two-Wheeler', 'Car + Licence', 'Refresher'][
              idx % 4
            ],
          ],
  }));
}

export function saveInstructors(instructors: InstructorRecord[]): void {
  writeJson(DATA_KEYS.INSTRUCTORS, instructors);
}

export function loadCourses(): CourseRecord[] {
  return readJson<CourseRecord[]>(DATA_KEYS.COURSES, MOCK_COURSES);
}

export function saveCourses(courses: CourseRecord[]): void {
  writeJson(DATA_KEYS.COURSES, courses);
}

export function loadBookings(): BookingRecord[] {
  return readJson<BookingRecord[]>(DATA_KEYS.BOOKINGS, MOCK_BOOKINGS);
}

export function saveBookings(bookings: BookingRecord[]): void {
  writeJson(DATA_KEYS.BOOKINGS, bookings);
}

export function loadPayments(): PaymentRecord[] {
  return readJson<PaymentRecord[]>(DATA_KEYS.PAYMENTS, MOCK_PAYMENTS);
}

export function savePayments(payments: PaymentRecord[]): void {
  writeJson(DATA_KEYS.PAYMENTS, payments);
}

export function loadLicences(): LicenceRecord[] {
  return readJson<LicenceRecord[]>(DATA_KEYS.LICENCES, MOCK_LICENCES);
}

export function saveLicences(licences: LicenceRecord[]): void {
  writeJson(DATA_KEYS.LICENCES, licences);
}

export async function syncFromBackend(role?: string): Promise<void> {
  if (!getAuthToken()) return;

  try {
    const [coursesRes, learnersRes, instructorsRes, bookingsRes] =
      await Promise.allSettled([
        firstgearApi.courses.list(),
        firstgearApi.learners.list(),
        firstgearApi.instructors.list(),
        firstgearApi.bookings.list(),
      ]);

    if (coursesRes.status === 'fulfilled' && Array.isArray(coursesRes.value) && coursesRes.value.length > 0) {
      const mappedCourses: CourseRecord[] = (coursesRes.value as Record<string, unknown>[]).map((c) => ({
        id: String(c.id),
        title: String(c.title || ''),
        description: String(c.description || ''),
        durationWeeks: Number(c.duration_weeks || 1),
        lessonPackageCount: Number(c.lesson_package_count || 1),
        vehicleCategory: (c.vehicle_category === 'Manual' ? 'Manual' : 'Automatic'),
        fee: Number(c.fee || 0),
        enrolledCount: Number(c.enrolled_count ?? 0),
        status: c.status === 'Inactive' ? 'Inactive' : 'Active',
      }));
      saveCourses(mappedCourses);
    }

    if (instructorsRes.status === 'fulfilled' && Array.isArray(instructorsRes.value) && instructorsRes.value.length > 0) {
      const mappedInstructors: InstructorRecord[] = (instructorsRes.value as Record<string, unknown>[]).map((i) => {
        const lessonsCount = Number(i.lessons_count ?? 0);
        const computedRate = i.computed_attendance_rate;
        return {
          id: String(i.id),
          name: String(i.name || ''),
          email: String(i.email || ''),
          phone: String(i.phone || ''),
          gender:
            i.gender === 'Male' || i.gender === 'Female' || i.gender === 'Other'
              ? i.gender
              : undefined,
          courses: Array.isArray(i.courses) ? (i.courses as string[]) : [],
          transmission: 'Both',
          status: (i.status as InstructorRecord['status']) || 'Active',
          availabilityDays: Array.isArray(i.availability_days)
            ? (i.availability_days as string[])
            : ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'],
          workingHours: '09:00 AM – 05:00 PM',
          assignedLearners: [],
          attendanceRate:
            computedRate !== null && computedRate !== undefined
              ? `${Number(computedRate)}%`
              : 'N/A',
          lessonsThisMonth: lessonsCount,
          lessonHistory: [],
        };
      });
      saveInstructors(mappedInstructors);
    }

    if (learnersRes.status === 'fulfilled' && Array.isArray(learnersRes.value) && learnersRes.value.length > 0) {
      const mappedLearners: LearnerRecord[] = (learnersRes.value as Record<string, unknown>[]).map((l) => ({
        id: String(l.id),
        name: String(l.name || ''),
        email: String(l.email || ''),
        phone: String(l.phone || ''),
        address: String(l.address || ''),
        emergencyContact: {
          name: String(l.emergency_contact_name || ''),
          relation: String(l.emergency_contact_relation || ''),
          phone: String(l.emergency_contact_phone || ''),
        },
        enrolledDate: String(l.enrolled_date || '').slice(0, 10),
        courseName: String(l.course_name || ''),
        lessonsCompleted: Number(l.lessons_completed || 0),
        totalLessons: Number(l.total_lessons || 10),
        totalFee: Number(l.total_fee || 0),
        amountPaid: Number(l.amount_paid || 0),
        paymentStatus: (l.payment_status as LearnerPaymentStatus) || 'Pending',
        licenceStatus: (l.licence_status as LearnerLicenceStatus) || 'Not Applied',
        trainingAccess: l.training_access === 'Allowed' ? 'Allowed' : 'On Hold',
        trainingPermissionManualOverride: Boolean(l.training_permission_manual_override),
        accountStatus: l.account_status === 'Inactive' ? 'Inactive' : 'Active',
        licenceNumber: String(l.licence_number || ''),
        testDate: l.test_date ? String(l.test_date).slice(0, 10) : '',
        documents: Array.isArray(l.documents) ? (l.documents as LearnerRecord['documents']) : [],
        activityHistory: Array.isArray(l.activity_history)
          ? (l.activity_history as LearnerRecord['activityHistory'])
          : [],
      }));
      saveLearners(mappedLearners);
    }

    if (bookingsRes.status === 'fulfilled' && Array.isArray(bookingsRes.value) && bookingsRes.value.length > 0) {
      const mappedBookings: BookingRecord[] = (bookingsRes.value as Record<string, unknown>[]).map((b) => ({
        id: String(b.id),
        date: String(b.booking_date || '').slice(0, 10),
        time: String(b.start_time || '09:00').slice(0, 5),
        learnerName: String(b.learner_name || ''),
        instructorName: String(b.instructor_name || ''),
        vehicleLabel: b.vehicle_registration
          ? `${String(b.vehicle_model || 'Vehicle')} · ${String(b.vehicle_registration)}`
          : 'Unassigned',
        lessonType: String(b.lesson_type || ''),
        status: (b.status as BookingRecord['status']) || 'Scheduled',
      }));
      saveBookings(mappedBookings);
    }

    if (role === 'admin') {
      const usersRes = await firstgearApi.users.list().catch(() => null);
      if (Array.isArray(usersRes) && usersRes.length > 0) {
        const mappedUsers: ManagedUser[] = (usersRes as Record<string, unknown>[]).map((u) => ({
          id: String(u.id),
          name: String(u.name || ''),
          email: String(u.email || ''),
          phone: String(u.phone || ''),
          role: (u.role as ManagedUser['role']) || 'learner',
          status:
            String(u.status || '').toLowerCase() === 'inactive'
              ? 'inactive'
              : 'active',
          joinedAt: String(u.created_at || '').slice(0, 10),
        }));
        saveManagedUsers(mappedUsers);
      }
    }

    if (role === 'admin' || role === 'staff' || role === 'learner') {
      const [payRes, licRes] = await Promise.allSettled([
        firstgearApi.payments.list(),
        firstgearApi.licences.list(),
      ]);
      if (payRes.status === 'fulfilled' && Array.isArray(payRes.value) && payRes.value.length > 0) {
        const mappedPayments: PaymentRecord[] = (payRes.value as Record<string, unknown>[]).map((p) => ({
          id: String(p.id),
          learnerName: String(p.learner_name || ''),
          courseName: String(p.course_name || ''),
          totalFee: Number(p.total_fee || 0),
          amountPaid: Number(p.amount_paid || 0),
          method: (p.method as PaymentRecord['method']) || 'Card',
          status: (p.status as PaymentRecord['status']) || 'Pending',
          refundStatus: (p.refund_status as PaymentRecord['refundStatus']) || 'None',
          date: String(p.payment_date || '').slice(0, 10),
          notes: p.notes ? String(p.notes) : undefined,
        }));
        savePayments(mappedPayments);
      }
      if (licRes.status === 'fulfilled' && Array.isArray(licRes.value) && licRes.value.length > 0) {
        const mappedLicences: LicenceRecord[] = (licRes.value as Record<string, unknown>[]).map((lic) => ({
          id: String(lic.id),
          learnerName: String(lic.learner_name || ''),
          licenceType:
            (lic.licence_type as LicenceRecord['licenceType']) ||
            'Learner Permit',
          applicationStatus: String(lic.application_status || 'Not Applied') as LicenceRecord['applicationStatus'],
          applicationDate: String(lic.application_date || '').slice(0, 10),
          testDate: lic.test_date ? String(lic.test_date).slice(0, 10) : 'Not Scheduled',
          testResult: (lic.test_result as LicenceRecord['testResult']) || 'Pending',
          retestStatus: (lic.retest_status as LicenceRecord['retestStatus']) || 'Not Required',
          licenceExpiry: String(lic.expiry_date || '').slice(0, 10),
          documents: [],
        }));
        saveLicences(mappedLicences);
      }
    }
    window.dispatchEvent(new CustomEvent(FIRSTGEAR_SYNC_EVENT));
  } catch {
    // Keep existing cached/fallback data if API sync fails
  }
}

/**
 * Syncs a recorded payment back to the shared Learner record
 * (updating amountPaid, paymentStatus, and activityHistory).
 */
export function syncLearnerAfterPayment(
  learnerName: string,
  deltaAmount: number,
  paymentNote: string,
  actorName: string
): void {
  const learners = loadLearners();
  const today = new Date().toISOString().slice(0, 10);
  const next = learners.map((l) => {
    if (l.name.toLowerCase() !== learnerName.trim().toLowerCase()) return l;
    const newPaid = Math.max(0, l.amountPaid + deltaAmount);
    const nextStatus: LearnerPaymentStatus =
      newPaid >= l.totalFee && l.totalFee > 0
        ? 'Paid'
        : newPaid > 0
        ? 'Partial'
        : 'Pending';
    return {
      ...l,
      amountPaid: newPaid,
      paymentStatus: nextStatus,
      activityHistory: [
        {
          id: `la-${Date.now()}`,
          date: today,
          action: paymentNote,
          actor: actorName,
        },
        ...l.activityHistory,
      ],
    };
  });
  saveLearners(next);
}

/**
 * Syncs a licence update back to the shared Learner record.
 */
export function syncLearnerAfterLicenceUpdate(
  learnerName: string,
  testResult: LicenceRecord['testResult'],
  applicationStatus: LicenceRecord['applicationStatus'],
  testDate: string
): void {
  const learners = loadLearners();
  let mappedStatus: LearnerLicenceStatus = 'Applied';
  if (testResult === 'Passed') mappedStatus = 'Passed';
  else if (testResult === 'Failed') mappedStatus = 'Failed';
  else if (applicationStatus === 'Test Scheduled') {
    mappedStatus = 'Test Scheduled';
  } else if (applicationStatus === 'Approved') {
    mappedStatus = 'Issued';
  }

  const next = learners.map((l) =>
    l.name.toLowerCase() === learnerName.trim().toLowerCase()
      ? {
          ...l,
          licenceStatus: mappedStatus,
          testDate: testDate || l.testDate,
        }
      : l
  );
  saveLearners(next);
}
