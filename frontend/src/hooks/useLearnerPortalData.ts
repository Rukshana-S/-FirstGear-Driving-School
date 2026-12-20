import { useCallback, useEffect, useMemo, useState } from 'react';
import { firstgearApi } from '../services/apiClient';

export interface LearnerDbProfile {
  id: string;
  user_id: string | null;
  name: string;
  email: string;
  phone: string;
  address: string;
  emergency_contact_name: string;
  emergency_contact_phone: string;
  course_id: string | null;
  course_name: string;
  primary_instructor_id: string | null;
  enrolled_date: string;
  lessons_completed: number;
  total_lessons: number;
  total_fee: number;
  amount_paid: number;
  payment_status: string;
  training_access: string;
  account_status: string;
  preferred_time_slot: string;
  preferred_days: string[];
  preferred_lesson_type: string;
}

export interface LearnerDbCourse {
  id: string;
  title: string;
  description: string;
  duration_weeks: number;
  lesson_package_count: number;
  vehicle_category: string;
  fee: number;
  status: string;
}

export interface LearnerDbInstructor {
  id: string;
  name: string;
  email: string;
  phone: string;
  qualification: string;
  courses: string[];
  availability_days: string[];
  status: string;
}

export interface LearnerDbBooking {
  id: string;
  learner_id: string;
  instructor_id: string;
  vehicle_id: string | null;
  course_id: string | null;
  lesson_type: string;
  booking_date: string;
  start_time: string;
  end_time: string;
  status: string;
  notes: string;
  learner_name: string;
  instructor_name: string;
  vehicle_registration: string | null;
  vehicle_model: string | null;
  created_at?: string;
}

export interface LearnerDbAttendance {
  id: string;
  booking_id: string | null;
  learner_id: string | null;
  attendance_date: string;
  status: 'PRESENT' | 'ABSENT' | 'LATE' | 'HALF_DAY' | 'ON_LEAVE';
  remarks: string;
  created_at?: string;
}

export interface LearnerDbLessonRecord {
  id: string;
  booking_id: string;
  instructor_id: string;
  learner_id: string;
  instructor_name: string;
  learner_name: string;
  topics: string;
  skill_scores: Record<string, number>;
  remarks: string;
  rating: number | null;
  created_at: string;
}

export interface LearnerDbPayment {
  id: string;
  learner_id: string;
  course_id: string | null;
  course_name: string;
  total_fee: number;
  amount_paid: number;
  method: string;
  status: string;
  refund_status: string;
  payment_date: string;
  notes: string;
  created_at?: string;
}

export interface LearnerNotificationItem {
  id: string;
  title: string;
  description: string;
  timestamp: string;
  section: string;
  path: string;
  tone: 'info' | 'success' | 'warning';
}

function normDate(val: unknown): string {
  if (!val) return '';
  return String(val).slice(0, 10);
}

function normTime(val: unknown): string {
  if (!val) return '';
  return String(val).slice(0, 5);
}

export function useLearnerPortalData() {
  const [learner, setLearner] = useState<LearnerDbProfile | null>(null);
  const [courses, setCourses] = useState<LearnerDbCourse[]>([]);
  const [instructors, setInstructors] = useState<LearnerDbInstructor[]>([]);
  const [bookings, setBookings] = useState<LearnerDbBooking[]>([]);
  const [attendance, setAttendance] = useState<LearnerDbAttendance[]>([]);
  const [lessonRecords, setLessonRecords] = useState<LearnerDbLessonRecord[]>([]);
  const [payments, setPayments] = useState<LearnerDbPayment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [lrnRows, crsRows, insRows, bkgRows, attRows, recRows, payRows] =
        await Promise.all([
          firstgearApi.learners.list(),
          firstgearApi.courses.list(),
          firstgearApi.instructors.list(),
          firstgearApi.bookings.list(),
          firstgearApi.attendance.list(),
          firstgearApi.lessonRecords.list(),
          firstgearApi.payments.list(),
        ]);

      const rawLearner = Array.isArray(lrnRows)
        ? ((lrnRows[0] as Record<string, unknown>) ?? null)
        : null;

      setLearner(
        rawLearner
          ? {
              id: String(rawLearner.id),
              user_id: rawLearner.user_id ? String(rawLearner.user_id) : null,
              name: String(rawLearner.name || 'Learner'),
              email: String(rawLearner.email || ''),
              phone: String(rawLearner.phone || ''),
              address: String(rawLearner.address || ''),
              emergency_contact_name: String(rawLearner.emergency_contact_name || ''),
              emergency_contact_phone: String(rawLearner.emergency_contact_phone || ''),
              course_id: rawLearner.course_id ? String(rawLearner.course_id) : null,
              course_name: String(rawLearner.course_name || ''),
              primary_instructor_id: rawLearner.primary_instructor_id
                ? String(rawLearner.primary_instructor_id)
                : null,
              enrolled_date: normDate(rawLearner.enrolled_date),
              lessons_completed: Number(rawLearner.lessons_completed ?? 0),
              total_lessons: Number(rawLearner.total_lessons ?? 0),
              total_fee: Number(rawLearner.total_fee ?? 0),
              amount_paid: Number(rawLearner.amount_paid ?? 0),
              payment_status: String(rawLearner.payment_status || 'Pending'),
              training_access: String(rawLearner.training_access || 'Allowed'),
              account_status: String(rawLearner.account_status || 'Active'),
              preferred_time_slot: String(rawLearner.preferred_time_slot || ''),
              preferred_days: Array.isArray(rawLearner.preferred_days)
                ? rawLearner.preferred_days.map(String)
                : [],
              preferred_lesson_type: String(rawLearner.preferred_lesson_type || ''),
            }
          : null
      );

      setCourses(
        (Array.isArray(crsRows) ? crsRows : []).map((c) => {
          const r = c as Record<string, unknown>;
          return {
            id: String(r.id),
            title: String(r.title || ''),
            description: String(r.description || ''),
            duration_weeks: Number(r.duration_weeks ?? 0),
            lesson_package_count: Number(r.lesson_package_count ?? 0),
            vehicle_category: String(r.vehicle_category || ''),
            fee: Number(r.fee ?? 0),
            status: String(r.status || 'Active'),
          };
        })
      );

      setInstructors(
        (Array.isArray(insRows) ? insRows : []).map((i) => {
          const r = i as Record<string, unknown>;
          return {
            id: String(r.id),
            name: String(r.name || ''),
            email: String(r.email || ''),
            phone: String(r.phone || ''),
            qualification: String(r.qualification || ''),
            courses: Array.isArray(r.courses) ? r.courses.map(String) : [],
            availability_days: Array.isArray(r.availability_days)
              ? r.availability_days.map(String)
              : [],
            status: String(r.status || 'Active'),
          };
        })
      );

      setBookings(
        (Array.isArray(bkgRows) ? bkgRows : []).map((b) => {
          const r = b as Record<string, unknown>;
          return {
            id: String(r.id),
            learner_id: String(r.learner_id || ''),
            instructor_id: String(r.instructor_id || ''),
            vehicle_id: r.vehicle_id ? String(r.vehicle_id) : null,
            course_id: r.course_id ? String(r.course_id) : null,
            lesson_type: String(r.lesson_type || ''),
            booking_date: normDate(r.booking_date),
            start_time: normTime(r.start_time),
            end_time: normTime(r.end_time),
            status: String(r.status || 'Scheduled'),
            notes: String(r.notes || ''),
            learner_name: String(r.learner_name || ''),
            instructor_name: String(r.instructor_name || 'Assigned Instructor'),
            vehicle_registration: r.vehicle_registration
              ? String(r.vehicle_registration)
              : null,
            vehicle_model: r.vehicle_model ? String(r.vehicle_model) : null,
            created_at: r.created_at ? String(r.created_at) : undefined,
          };
        })
      );

      setAttendance(
        (Array.isArray(attRows) ? attRows : []).map((a) => {
          const r = a as Record<string, unknown>;
          return {
            id: String(r.id),
            booking_id: r.booking_id ? String(r.booking_id) : null,
            learner_id: r.learner_id ? String(r.learner_id) : null,
            attendance_date: normDate(r.attendance_date),
            status: (String(r.status || 'PRESENT') as LearnerDbAttendance['status']),
            remarks: String(r.remarks || ''),
            created_at: r.created_at ? String(r.created_at) : undefined,
          };
        })
      );

      setLessonRecords(
        (Array.isArray(recRows) ? recRows : []).map((lr) => {
          const r = lr as Record<string, unknown>;
          const rawScores =
            r.skill_scores && typeof r.skill_scores === 'object'
              ? (r.skill_scores as Record<string, unknown>)
              : {};
          const skill_scores: Record<string, number> = {};
          for (const [k, v] of Object.entries(rawScores)) {
            if (typeof v === 'number' && !Number.isNaN(v)) {
              skill_scores[k] = v;
            }
          }
          return {
            id: String(r.id),
            booking_id: String(r.booking_id || ''),
            instructor_id: String(r.instructor_id || ''),
            learner_id: String(r.learner_id || ''),
            instructor_name: String(r.instructor_name || 'Instructor'),
            learner_name: String(r.learner_name || ''),
            topics: String(r.topics || ''),
            skill_scores,
            remarks: String(r.remarks || ''),
            rating: r.rating !== null && r.rating !== undefined ? Number(r.rating) : null,
            created_at: normDate(r.created_at),
          };
        })
      );

      setPayments(
        (Array.isArray(payRows) ? payRows : []).map((p) => {
          const r = p as Record<string, unknown>;
          return {
            id: String(r.id),
            learner_id: String(r.learner_id || ''),
            course_id: r.course_id ? String(r.course_id) : null,
            course_name: String(r.course_name || ''),
            total_fee: Number(r.total_fee ?? 0),
            amount_paid: Number(r.amount_paid ?? 0),
            method: String(r.method || 'Cash'),
            status: String(r.status || 'Paid'),
            refund_status: String(r.refund_status || 'None'),
            payment_date: normDate(r.payment_date),
            notes: String(r.notes || ''),
            created_at: r.created_at ? String(r.created_at) : undefined,
          };
        })
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to load learner data from PostgreSQL.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const enrolledCourse = useMemo(() => {
    if (!learner) return null;
    return (
      courses.find((c) => c.id === learner.course_id) ??
      courses.find((c) => c.title.toLowerCase() === learner.course_name.toLowerCase()) ??
      null
    );
  }, [courses, learner]);

  const assignedInstructor = useMemo(() => {
    if (!learner) return null;
    if (learner.primary_instructor_id) {
      const byPrimary = instructors.find((i) => i.id === learner.primary_instructor_id);
      if (byPrimary) return byPrimary;
    }
    const latestBooking = bookings[0];
    if (latestBooking) {
      return instructors.find((i) => i.id === latestBooking.instructor_id) ?? null;
    }
    return null;
  }, [bookings, instructors, learner]);

  const notifications = useMemo<LearnerNotificationItem[]>(() => {
    const list: LearnerNotificationItem[] = [];
    const today = new Date().toISOString().slice(0, 10);

    for (const b of bookings.slice(0, 5)) {
      if (b.booking_date >= today && (b.status === 'Scheduled' || b.status === 'Rescheduled')) {
        list.push({
          id: `bkg-${b.id}`,
          title:
            b.status === 'Rescheduled'
              ? 'Lesson Rescheduled'
              : 'Upcoming Driving Lesson',
          description: `${b.lesson_type} on ${b.booking_date} (${b.start_time}–${b.end_time}) with ${b.instructor_name}.`,
          timestamp: `${b.booking_date} ${b.start_time}`,
          section: 'My Bookings',
          path: '/my-bookings',
          tone: b.status === 'Rescheduled' ? 'warning' : 'info',
        });
      } else if (b.status === 'Cancelled') {
        list.push({
          id: `bkg-can-${b.id}`,
          title: 'Booking Cancelled',
          description: `${b.lesson_type} on ${b.booking_date} was cancelled.`,
          timestamp: b.booking_date,
          section: 'My Bookings',
          path: '/my-bookings',
          tone: 'warning',
        });
      }
    }

    for (const rec of lessonRecords.slice(0, 3)) {
      list.push({
        id: `rec-${rec.id}`,
        title: 'Instructor Feedback Added',
        description: `${rec.instructor_name} evaluated "${rec.topics}"${rec.rating ? ` (${rec.rating}/5)` : ''}.`,
        timestamp: rec.created_at,
        section: 'My Progress',
        path: '/my-progress',
        tone: 'success',
      });
    }

    if (learner && learner.total_fee > learner.amount_paid) {
      const bal = learner.total_fee - learner.amount_paid;
      list.push({
        id: `pay-due-${learner.id}`,
        title: 'Outstanding Course Balance',
        description: `₹${bal.toLocaleString()} remaining for ${learner.course_name}.`,
        timestamp: today,
        section: 'Payments',
        path: '/payments',
        tone: 'warning',
      });
    }

    return list.slice(0, 8);
  }, [bookings, learner, lessonRecords]);

  return {
    learner,
    enrolledCourse,
    assignedInstructor,
    courses,
    instructors,
    bookings,
    attendance,
    lessonRecords,
    payments,
    notifications,
    loading,
    error,
    refresh,
  };
}
