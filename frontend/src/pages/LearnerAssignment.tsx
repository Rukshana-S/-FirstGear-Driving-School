import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  Calendar,
  Car,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Layers,
  RotateCcw,
  Search,
  Star,
  User,
  UserCheck,
} from 'lucide-react';
import Modal from '../components/common/Modal';
import PageHeader from '../components/common/PageHeader';
import { useAuth } from '../context/AuthContext';
import { getTodayDateStr } from '../data/fleetStore';
import { loadLearnerAttendance } from '../data/attendanceStore';
import {
  clearAllLearnerAssignments,
  loadLearnerAssignmentsMap,
  loadLearnerPrefsMap,
  saveLearnerPrimaryInstructor,
} from '../data/learnerPreferencesStore';
import type { PrimaryInstructorAssignment } from '../data/learnerPreferencesStore';
import { getApprovedInstructorLeaveForDate } from '../data/leaveStore';
import {
  loadBookings,
  loadInstructors,
  loadLearners,
} from '../data/firstgearStore';
import { firstgearApi, getAuthToken } from '../services/apiClient';
import type { BookingRecord, InstructorRecord, LearnerRecord } from '../types/admin';

const WEEK_SLOTS = [
  { hour: 8, label: '08:00 – 09:00', period: 'Morning' as const },
  { hour: 9, label: '09:00 – 10:00', period: 'Morning' as const },
  { hour: 10, label: '10:00 – 11:00', period: 'Morning' as const },
  { hour: 11, label: '11:00 – 12:00', period: 'Morning' as const },
  { hour: 12, label: '12:00 – 13:00', period: 'Afternoon' as const, isBreak: true },
  { hour: 13, label: '13:00 – 14:00', period: 'Afternoon' as const },
  { hour: 14, label: '14:00 – 15:00', period: 'Afternoon' as const },
  { hour: 15, label: '15:00 – 16:00', period: 'Afternoon' as const },
  { hour: 16, label: '16:00 – 17:00', period: 'Evening' as const },
];

const SHORT_DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const FULL_DAY_TO_SHORT: Record<string, string> = {
  Monday: 'Mon',
  Tuesday: 'Tue',
  Wednesday: 'Wed',
  Thursday: 'Thu',
  Friday: 'Fri',
  Saturday: 'Sat',
  Sunday: 'Sun',
};

function getMondayOfWeek(baseIso: string, weekOffset: number): Date {
  const d = new Date(`${baseIso}T00:00:00`);
  const day = d.getDay();
  const diffToMon = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diffToMon + weekOffset * 7);
  return d;
}

function formatIso(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function parseBookingHour(timeStr: string): number {
  const m = timeStr.match(/(\d{1,2}):(\d{2})\s*(AM|PM)?/i);
  if (!m) return -1;
  let h = Number(m[1]);
  const ampm = (m[3] || '').toUpperCase();
  if (ampm === 'PM' && h < 12) h += 12;
  if (ampm === 'AM' && h === 12) h = 0;
  return h;
}

function loadInstructorsWithCourse(): InstructorRecord[] {
  return loadInstructors().map((ins, idx) => ({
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

function getInitials(name: string): string {
  return name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join('');
}

export default function LearnerAssignment() {
  const { user } = useAuth();
  const today = getTodayDateStr();

  const [learners, setLearners] = useState<LearnerRecord[]>(() => loadLearners());
  const [bookings, setBookings] = useState<BookingRecord[]>(() => loadBookings());
  const [instructors, setInstructors] = useState<InstructorRecord[]>(() =>
    loadInstructorsWithCourse()
  );
  const prefsMap = useMemo(() => loadLearnerPrefsMap(), []);
  const learnerAttendance = useMemo(() => loadLearnerAttendance(), []);
  const [assignmentsMap, setAssignmentsMap] = useState<
    Record<string, PrimaryInstructorAssignment>
  >(loadLearnerAssignmentsMap);

  useEffect(() => {
    if (!getAuthToken()) return;
    let active = true;
    Promise.all([
      firstgearApi.learners.list(),
      firstgearApi.instructors.list(),
      firstgearApi.bookings.list(),
    ])
      .then(([lrnRows, insRows, bkgRows]) => {
        if (!active) return;
        const mappedIns: InstructorRecord[] = (Array.isArray(insRows) ? insRows : []).map(
          (raw, idx) => {
            const r = raw as Record<string, unknown>;
            const rawCourses = Array.isArray(r.courses) ? r.courses.map(String) : [];
            return {
              id: String(r.id),
              name: String(r.name || ''),
              email: String(r.email || ''),
              phone: String(r.phone || ''),
              gender: (String(r.gender || 'Other') as InstructorRecord['gender']),
              licenceNumber: String(r.licence_number || ''),
              courses:
                rawCourses.length > 0
                  ? rawCourses
                  : [['Car Learner', 'Two-Wheeler', 'Car + Licence', 'Refresher'][idx % 4]],
              availabilityDays: Array.isArray(r.availability_days)
                ? r.availability_days.map(String)
                : ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'],
              status: (String(r.status || 'Active') as InstructorRecord['status']),
              transmission: 'Manual',
              workingHours: '08:00 - 17:00',
              assignedLearners: [],
              lessonsThisMonth: Number(r.lessons_count ?? 0),
              lessonHistory: [],
              activityHistory: [],
              lessonsCount: Number(r.lessons_count ?? 0),
              attendanceRate: `${Number(r.computed_attendance_rate ?? 0)}%`,
            };
          }
        );

        const SHORT_TO_FULL_DAY: Record<string, string> = {
          Mon: 'Monday',
          Tue: 'Tuesday',
          Wed: 'Wednesday',
          Thu: 'Thursday',
          Fri: 'Friday',
          Sat: 'Saturday',
          Sun: 'Sunday',
        };

        const mappedLrn: LearnerRecord[] = (Array.isArray(lrnRows) ? lrnRows : []).map(
          (raw) => {
            const r = raw as Record<string, unknown>;
            const rawPrefs =
              r.training_preferences && typeof r.training_preferences === 'object'
                ? (r.training_preferences as Record<string, unknown>)
                : null;
            const prefDays = Array.isArray(rawPrefs?.preferredDays)
              ? rawPrefs.preferredDays.map((d) => SHORT_TO_FULL_DAY[String(d)] || String(d))
              : [];
            const prefPeriods = Array.isArray(rawPrefs?.preferredTimePeriods)
              ? rawPrefs.preferredTimePeriods.map(String)
              : rawPrefs?.preferredTimeSlot
              ? [String(rawPrefs.preferredTimeSlot)]
              : [];
            const lessonsPerWeek = Number(rawPrefs?.lessonsPerWeek ?? 0);

            return {
              id: String(r.id),
              name: String(r.name || ''),
              email: String(r.email || ''),
              phone: String(r.phone || ''),
              address: String(r.address || ''),
              courseName: String(r.course_name || 'Car Learner'),
              enrolledDate: String(r.enrolled_date || '').slice(0, 10),
              lessonsCompleted: Number(r.lessons_completed ?? 0),
              totalLessons: Number(r.total_lessons ?? 0),
              totalFee: Number(r.total_fee ?? 0),
              amountPaid: Number(r.amount_paid ?? 0),
              paymentStatus: (String(r.payment_status || 'Pending') as LearnerRecord['paymentStatus']),
              trainingAccess: (String(r.training_access || 'Allowed') as LearnerRecord['trainingAccess']),
              licenceStatus: (String(r.licence_status || 'Not Applied') as LearnerRecord['licenceStatus']),
              accountStatus: (String(r.account_status || 'Active') as LearnerRecord['accountStatus']),
              emergencyContact: {
                name: String(r.emergency_contact_name || ''),
                relation: String(r.emergency_contact_relation || ''),
                phone: String(r.emergency_contact_phone || ''),
              },
              trainingPermissionManualOverride: Boolean(r.training_permission_manual_override),
              licenceNumber: String(r.licence_number || ''),
              testDate: r.test_date ? String(r.test_date).slice(0, 10) : '',
              documents: [],
              lessonHistory: [],
              activityHistory: [],
              primaryInstructorId: r.primary_instructor_id ? String(r.primary_instructor_id) : undefined,
              trainingPreferences:
                prefDays.length > 0 || prefPeriods.length > 0 || lessonsPerWeek > 0
                  ? {
                      preferredDays: (prefDays.length > 0 ? prefDays : ['Monday', 'Wednesday', 'Friday']) as NonNullable<LearnerRecord['trainingPreferences']>['preferredDays'],
                      preferredTimePeriods: (prefPeriods.length > 0 ? prefPeriods : ['Morning']) as NonNullable<LearnerRecord['trainingPreferences']>['preferredTimePeriods'],
                      lessonsPerWeek: lessonsPerWeek > 0 ? lessonsPerWeek : 3,
                    }
                  : undefined,
            };
          }
        );

        const mappedBkg: BookingRecord[] = (Array.isArray(bkgRows) ? bkgRows : []).map(
          (raw) => {
            const r = raw as Record<string, unknown>;
            return {
              id: String(r.id),
              learnerName: String(r.learner_name || ''),
              instructorName: String(r.instructor_name || ''),
              lessonType: String(r.lesson_type || ''),
              vehicleLabel: String(r.vehicle_model || r.vehicle_registration || ''),
              date: String(r.booking_date || '').slice(0, 10),
              time: String(r.start_time || '').slice(0, 5),
              status: (String(r.status || 'Scheduled') as BookingRecord['status']),
            };
          }
        );

        if (mappedIns.length > 0) setInstructors(mappedIns);
        if (mappedLrn.length > 0) setLearners(mappedLrn);
        setBookings(mappedBkg);

        const nextMap: Record<string, PrimaryInstructorAssignment> = {
          ...loadLearnerAssignmentsMap(),
        };
        for (const l of mappedLrn) {
          if (l.primaryInstructorId) {
            const ins = mappedIns.find((i) => i.id === l.primaryInstructorId);
            if (ins) {
              nextMap[l.id] = {
                instructorId: ins.id,
                instructorName: ins.name,
                assignedAt: today,
                assignedBy: 'Staff',
              };
            }
          }
        }
        setAssignmentsMap(nextMap);
      })
      .catch(() => {
        // Keep localStorage fallback if backend unreachable
      });
    return () => {
      active = false;
    };
  }, [today]);

  const [learnerSearch, setLearnerSearch] = useState('');
  const [instructorSearch, setInstructorSearch] = useState('');
  const [selectedLearnerId, setSelectedLearnerId] = useState<string>(
    () => learners[0]?.id || ''
  );

  const [weekOffset, setWeekOffset] = useState(0);
  const [calendarInstructorId, setCalendarInstructorId] = useState<string>(
    () => instructors[0]?.id || ''
  );

  const [confirmInstructor, setConfirmInstructor] =
    useState<InstructorRecord | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const scheduleSectionRef = useRef<HTMLElement | null>(null);

  const filteredLearners = useMemo(() => {
    const q = learnerSearch.trim().toLowerCase();
    if (!q) return learners;
    return learners.filter(
      (l) =>
        l.name.toLowerCase().includes(q) || l.id.toLowerCase().includes(q)
    );
  }, [learnerSearch, learners]);

  const selectedLearner = useMemo(
    () =>
      learners.find((l) => l.id === selectedLearnerId) || learners[0],
    [learners, selectedLearnerId]
  );

  const learnerPrefs = selectedLearner
    ? selectedLearner.trainingPreferences || prefsMap[selectedLearner.id]
    : undefined;

  const currentPrimary = selectedLearner
    ? assignmentsMap[selectedLearner.id]
    : undefined;

  const weekDays = useMemo(() => {
    const mon = getMondayOfWeek(today, weekOffset);
    return Array.from({ length: 5 }, (_, i) => {
      const d = new Date(mon);
      d.setDate(mon.getDate() + i);
      return {
        iso: formatIso(d),
        shortDay: SHORT_DAYS[d.getDay()],
        label: d.toLocaleDateString('en-IN', {
          day: '2-digit',
          month: 'short',
        }),
      };
    });
  }, [today, weekOffset]);

  const filteredInstructors = useMemo(() => {
    const q = instructorSearch.trim().toLowerCase();
    if (!q) return instructors;
    return instructors.filter(
      (ins) =>
        ins.name.toLowerCase().includes(q) ||
        (ins.courses?.[0] || '').toLowerCase().includes(q)
    );
  }, [instructorSearch, instructors]);

  const calendarInstructor = useMemo(
    () =>
      filteredInstructors.find((i) => i.id === calendarInstructorId) ||
      filteredInstructors[0] ||
      instructors[0],
    [filteredInstructors, instructors, calendarInstructorId]
  );

  const getSlotState = (
    instructor: InstructorRecord,
    dateIso: string,
    shortDay: string,
    hour: number,
    period: 'Morning' | 'Afternoon' | 'Evening',
    isBreak?: boolean
  ): 'Available' | 'Booked' | 'On Leave' | 'Break' => {
    if (getApprovedInstructorLeaveForDate(instructor.name, dateIso)) {
      return 'On Leave';
    }
    if (isBreak || !instructor.availabilityDays.includes(shortDay)) {
      return 'Break';
    }
    const booked = bookings.some(
      (b) =>
        (b.status === 'Scheduled' || b.status === 'Rescheduled') &&
        b.instructorName === instructor.name &&
        b.date === dateIso &&
        parseBookingHour(b.time) === hour
    );
    if (booked) return 'Booked';

    // Reflect learners assigned to this instructor for their entire preferred period
    // until the learner's arrival (PRESENT / LATE attendance) is recorded for that date.
    const assignedToThisInstructor = learners.some((l) => {
      const assignment = assignmentsMap[l.id];
      if (!assignment || assignment.instructorId !== instructor.id) {
        return false;
      }
      const learnerArrived = learnerAttendance.some(
        (att) =>
          att.attendanceDate === dateIso &&
          (att.learnerId === l.id ||
            att.learnerName.toLowerCase() === l.name.toLowerCase()) &&
          (att.status === 'PRESENT' || att.status === 'LATE')
      );
      if (learnerArrived) return false;

      const prefs = l.trainingPreferences || prefsMap[l.id];
      if (!prefs) return false;
      const dayMatches = prefs.preferredDays.some(
        (d) => FULL_DAY_TO_SHORT[d] === shortDay
      );
      const periodMatches = prefs.preferredTimePeriods.includes(period);
      return dayMatches && periodMatches;
    });
    if (assignedToThisInstructor) return 'Booked';

    return 'Available';
  };

  const recommendedInstructors = useMemo(() => {
    if (!selectedLearner) return [];
    const compatible = instructors.filter((ins) => {
      const assignedCourse = ins.courses?.[0] || 'Car Learner';
      return (
        assignedCourse === selectedLearner.courseName &&
        ins.status !== 'Inactive'
      );
    });

    return compatible
      .map((ins) => {
        const prefDays = learnerPrefs?.preferredDays || [];
        const matchingDays = prefDays.filter((d) =>
          ins.availabilityDays.includes(FULL_DAY_TO_SHORT[d])
        );
        let availableSlotsCount = 0;
        for (const day of weekDays) {
          for (const slot of WEEK_SLOTS) {
            if (
              getSlotState(
                ins,
                day.iso,
                day.shortDay,
                slot.hour,
                slot.period,
                slot.isBreak
              ) === 'Available'
            ) {
              availableSlotsCount += 1;
            }
          }
        }
        const isCurrentPrimary = currentPrimary?.instructorId === ins.id;
        const isRecommended =
          availableSlotsCount > 0 &&
          (matchingDays.length > 0 || prefDays.length === 0);

        return {
          instructor: ins,
          assignedCourse: ins.courses?.[0] || 'Car Learner',
          matchingDaysCount: matchingDays.length,
          availableSlotsCount,
          isCurrentPrimary,
          isRecommended,
        };
      })
      .sort((a, b) => {
        if (a.isCurrentPrimary !== b.isCurrentPrimary) {
          return a.isCurrentPrimary ? -1 : 1;
        }
        if (a.isRecommended !== b.isRecommended) {
          return a.isRecommended ? -1 : 1;
        }
        return b.availableSlotsCount - a.availableSlotsCount;
      });
  }, [
    selectedLearner,
    instructors,
    learnerPrefs,
    weekDays,
    currentPrimary,
  ]);

  const handleConfirmAssign = async () => {
    if (!selectedLearner || !confirmInstructor) return;
    if (getAuthToken() && /^[0-9a-f]{8}-[0-9a-f]{4}-/i.test(selectedLearner.id)) {
      try {
        await firstgearApi.learners.update(selectedLearner.id, {
          primaryInstructorId: confirmInstructor.id,
        });
      } catch (err) {
        setToast(
          err instanceof Error
            ? `Failed to save assignment: ${err.message}`
            : 'Failed to save assignment to PostgreSQL.'
        );
        window.setTimeout(() => setToast(null), 5000);
        return;
      }
    }

    const assignment: PrimaryInstructorAssignment = {
      instructorId: confirmInstructor.id,
      instructorName: confirmInstructor.name,
      assignedAt: today,
      assignedBy: user?.name || 'Staff',
    };
    saveLearnerPrimaryInstructor(selectedLearner.id, assignment);
    setAssignmentsMap((prev) => ({
      ...prev,
      [selectedLearner.id]: assignment,
    }));
    setCalendarInstructorId(confirmInstructor.id);
    setConfirmInstructor(null);
    setToast(
      `${confirmInstructor.name} assigned as primary instructor for ${selectedLearner.name}.`
    );
    window.setTimeout(() => setToast(null), 5000);
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Learner Assignment"
        description="Match a learner with a suitable instructor based on their preferences and availability."
        actions={
          <button
            type="button"
            onClick={() => {
              clearAllLearnerAssignments();
              setAssignmentsMap({});
              setToast('All learner assignments reset to unassigned.');
              window.setTimeout(() => setToast(null), 5000);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#2D3A47]/20 bg-white px-3.5 py-2 text-xs font-semibold text-[#2D3A47] hover:border-[#B46A72] cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5 text-[#B46A72]" />
            Reset All to Unassigned
          </button>
        }
      />

      {toast && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-2.5 text-xs font-semibold text-emerald-800">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{toast}</span>
        </div>
      )}

      {/* Top 3-Step Indicator Bar (Matching Image 2) */}
      <div className="flex flex-wrap items-center justify-center gap-4 rounded-2xl border border-[#2D3A47]/10 bg-white px-5 py-3 shadow-xs">
        <div className="flex items-center gap-2 text-xs font-semibold text-[#2D3A47]">
          <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#A8B58A] text-white">
            <Check className="h-3.5 w-3.5 stroke-[3]" />
          </span>
          <span>Select Learner</span>
        </div>
        <span className="hidden h-px w-10 bg-[#2D3A47]/15 sm:inline-block" />
        <div className="flex items-center gap-2 text-xs font-bold text-[#B46A72]">
          <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#B46A72] text-white">
            2
          </span>
          <span>Check Availability</span>
        </div>
        <span className="hidden h-px w-10 bg-[#2D3A47]/15 sm:inline-block" />
        <div className="flex items-center gap-2 text-xs font-semibold text-[#2D3A47]/75">
          <span className="flex h-6 w-6 items-center justify-center rounded-full border border-[#2D3A47]/20 bg-[#FFF7E6] text-[#2D3A47]">
            3
          </span>
          <span>Assign Instructor</span>
        </div>
      </div>

      {/* Main 2-Column Layout (Selected Learner + Instructor Availability) */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* LEFT PANEL: Selected Learner */}
        <section className="lg:col-span-4 rounded-2xl border border-[#2D3A47]/12 bg-white p-5 shadow-xs space-y-4">
          <div className="flex items-center gap-2">
            <User className="h-4 w-4 text-[#B46A72]" />
            <h2 className="text-base font-bold text-[#2D3A47]">
              Selected Learner
            </h2>
          </div>

          <div className="space-y-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#2D3A47]/55" />
              <input
                type="text"
                value={learnerSearch}
                onChange={(e) => {
                  const val = e.target.value;
                  setLearnerSearch(val);
                  const q = val.trim().toLowerCase();
                  if (q) {
                    const first = learners.find(
                      (l) =>
                        l.name.toLowerCase().includes(q) ||
                        l.id.toLowerCase().includes(q)
                    );
                    if (first) setSelectedLearnerId(first.id);
                  }
                }}
                placeholder="Search learner..."
                className="w-full rounded-xl border border-[#2D3A47]/15 bg-[#FFF7E6]/50 py-1.5 pl-8 pr-3 text-xs text-[#2D3A47] focus:border-[#B46A72] focus:bg-white focus:outline-none"
              />
            </div>

            <select
              value={selectedLearner?.id || ''}
              onChange={(e) => setSelectedLearnerId(e.target.value)}
              aria-label="Select learner"
              className="w-full rounded-xl border border-[#2D3A47]/15 bg-white px-3 py-2 text-xs font-semibold text-[#2D3A47] focus:border-[#B46A72] focus:outline-none"
            >
              {filteredLearners.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name}
                </option>
              ))}
            </select>
          </div>

          {selectedLearner && (
            <>
              <div className="flex items-center gap-3 rounded-xl border border-[#2D3A47]/10 bg-[#FFF7E6]/65 p-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#F7C8D3]/70 text-xs font-bold text-[#2D3A47]">
                  {getInitials(selectedLearner.name)}
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-bold text-[#2D3A47] truncate">
                    {selectedLearner.name}
                  </div>
                </div>
              </div>

              <div className="divide-y divide-[#2D3A47]/10 text-xs">
                <div className="flex items-start gap-2.5 py-2.5">
                  <Car className="mt-0.5 h-4 w-4 shrink-0 text-[#B46A72]" />
                  <div>
                    <div className="font-bold text-[#2D3A47]">Course</div>
                    <div className="text-[#2D3A47]/80">
                      {selectedLearner.courseName}
                    </div>
                  </div>
                </div>
                <div className="flex items-start gap-2.5 py-2.5">
                  <Calendar className="mt-0.5 h-4 w-4 shrink-0 text-[#B46A72]" />
                  <div>
                    <div className="font-bold text-[#2D3A47]">
                      Preferred Days
                    </div>
                    <div className="text-[#2D3A47]/80">
                      {learnerPrefs?.preferredDays
                        .map((d) => d.slice(0, 3))
                        .join(', ') || 'Not specified'}
                    </div>
                  </div>
                </div>
                <div className="flex items-start gap-2.5 py-2.5">
                  <Clock className="mt-0.5 h-4 w-4 shrink-0 text-[#B46A72]" />
                  <div>
                    <div className="font-bold text-[#2D3A47]">
                      Preferred Time
                    </div>
                    <div className="text-[#2D3A47]/80">
                      {learnerPrefs?.preferredTimePeriods[0] || 'Not specified'}
                    </div>
                  </div>
                </div>
                <div className="flex items-start gap-2.5 py-2.5">
                  <Layers className="mt-0.5 h-4 w-4 shrink-0 text-[#B46A72]" />
                  <div>
                    <div className="font-bold text-[#2D3A47]">
                      Lessons per Week
                    </div>
                    <div className="text-[#2D3A47]/80">
                      {learnerPrefs?.lessonsPerWeek || '—'} lessons
                    </div>
                  </div>
                </div>
                <div className="flex items-start gap-2.5 pt-2.5">
                  <UserCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#B46A72]" />
                  <div>
                    <div className="font-bold text-[#2D3A47]">
                      Current Instructor
                    </div>
                    <div className="text-[#2D3A47]/80">
                      {currentPrimary
                        ? currentPrimary.instructorName
                        : 'Not Assigned'}
                    </div>
                  </div>
                </div>
              </div>
            </>
          )}
        </section>

        {/* RIGHT PANEL: Instructor Availability */}
        <section
          ref={scheduleSectionRef}
          className="lg:col-span-8 rounded-2xl border border-[#2D3A47]/12 bg-white p-5 shadow-xs space-y-4 scroll-mt-4"
        >
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <h2 className="flex items-center gap-2 text-base font-bold text-[#2D3A47]">
                <Calendar className="h-4 w-4 text-[#B46A72]" />
                Instructor Availability
              </h2>
              <p className="text-xs text-[#2D3A47]/75">
                View the selected instructor&apos;s schedule for the
                learner&apos;s preferred days.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 text-[11px] font-semibold text-[#2D3A47]">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-3 w-3 rounded bg-[#A8B58A] border border-[#7E905B]" />{' '}
                Available
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-3 w-3 rounded bg-[#F7C8D3] border border-[#B46A72]/60" />{' '}
                Booked
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-3 w-3 rounded bg-[#A9B7C6] border border-[#6E849C]" />{' '}
                On Leave
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-3 w-3 rounded bg-slate-200 border border-slate-300" />{' '}
                Break
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex items-center gap-1 rounded-xl border border-[#2D3A47]/15 bg-[#FFF7E6]/60 p-1">
              <button
                type="button"
                onClick={() => setWeekOffset((w) => w - 1)}
                className="rounded-lg p-1 text-[#2D3A47] hover:bg-white cursor-pointer"
                aria-label="Previous week"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setWeekOffset(0)}
                className="rounded-lg bg-white px-3 py-1 text-xs font-semibold text-[#2D3A47] cursor-pointer"
              >
                {weekDays[0]?.label} – {weekDays[weekDays.length - 1]?.label}
              </button>
              <button
                type="button"
                onClick={() => setWeekOffset((w) => w + 1)}
                className="rounded-lg p-1 text-[#2D3A47] hover:bg-white cursor-pointer"
                aria-label="Next week"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs">
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#2D3A47]/55" />
                <input
                  type="text"
                  value={instructorSearch}
                  onChange={(e) => {
                    const val = e.target.value;
                    setInstructorSearch(val);
                    const q = val.trim().toLowerCase();
                    if (q) {
                      const first = instructors.find(
                        (ins) =>
                          ins.name.toLowerCase().includes(q) ||
                          (ins.courses?.[0] || '').toLowerCase().includes(q)
                      );
                      if (first) setCalendarInstructorId(first.id);
                    }
                  }}
                  placeholder="Search instructor..."
                  className="w-44 rounded-xl border border-[#2D3A47]/15 bg-[#FFF7E6]/50 py-1.5 pl-8 pr-3 text-xs text-[#2D3A47] focus:border-[#B46A72] focus:bg-white focus:outline-none"
                />
              </div>
              <span className="font-bold text-[#2D3A47]">Instructor:</span>
              <select
                value={calendarInstructor?.id || ''}
                onChange={(e) => setCalendarInstructorId(e.target.value)}
                aria-label="Select instructor for schedule"
                className="rounded-xl border border-[#2D3A47]/15 bg-white px-3 py-1.5 text-xs font-semibold text-[#2D3A47] focus:border-[#B46A72] focus:outline-none"
              >
                {filteredInstructors.map((ins) => (
                  <option key={ins.id} value={ins.id}>
                    {ins.name} ({ins.courses?.[0] || 'Car Learner'})
                  </option>
                ))}
              </select>
            </div>
          </div>

          {calendarInstructor && (
            <div className="no-scrollbar overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[#2D3A47]/10 bg-[#FFF7E6]/70 text-[#2D3A47]">
                    <th className="px-3 py-2.5 font-bold">Time</th>
                    {weekDays.map((d) => (
                      <th
                        key={d.iso}
                        className="px-2 py-2.5 text-center font-bold"
                      >
                        <div>{d.shortDay}</div>
                        <div className="text-[10px] font-normal text-[#2D3A47]/70">
                          {d.label}
                        </div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#2D3A47]/10">
                  {WEEK_SLOTS.map((slot) => (
                    <tr key={slot.hour}>
                      <td className="px-3 py-2 font-mono text-[11px] font-semibold text-[#2D3A47] whitespace-nowrap">
                        {slot.label}
                      </td>
                      {weekDays.map((d) => {
                        const state = getSlotState(
                          calendarInstructor,
                          d.iso,
                          d.shortDay,
                          slot.hour,
                          slot.period,
                          slot.isBreak
                        );
                        const pill =
                          state === 'Available'
                            ? 'bg-[#A8B58A]/55 border border-[#7E905B]/60 text-[#1F2D1F]'
                            : state === 'Booked'
                            ? 'bg-[#F7C8D3]/75 border border-[#B46A72]/50 text-[#2D3A47]'
                            : state === 'On Leave'
                            ? 'bg-[#A9B7C6]/65 border border-[#6E849C]/60 text-[#2D3A47]'
                            : 'bg-slate-100 border border-slate-300 text-slate-600';

                        return (
                          <td key={d.iso} className="px-1.5 py-1.5 text-center">
                            <span
                              className={`inline-block w-full rounded-lg py-1 text-[11px] font-semibold ${pill}`}
                            >
                              {state}
                            </span>
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      {/* BOTTOM CARD: Recommended Instructor (Matching Image 2) */}
      <section className="rounded-2xl border border-[#2D3A47]/12 bg-white p-5 shadow-xs space-y-3">
        <div className="flex items-center gap-2">
          <BookOpen className="h-4 w-4 text-[#B46A72]" />
          <h2 className="text-base font-bold text-[#2D3A47]">
            Recommended Instructor
          </h2>
        </div>

        {recommendedInstructors.length === 0 ? (
          <div className="flex items-center gap-2.5 rounded-xl border border-amber-300 bg-amber-50 p-4 text-xs font-semibold text-amber-900">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>
              No instructor is currently assigned to teach{' '}
              <strong>{selectedLearner?.courseName}</strong>.
            </span>
          </div>
        ) : (
          <div className="space-y-3">
            {recommendedInstructors
              .filter((item) => {
                const q = instructorSearch.trim().toLowerCase();
                if (!q) return true;
                return (
                  item.instructor.name.toLowerCase().includes(q) ||
                  item.assignedCourse.toLowerCase().includes(q)
                );
              })
              .map((item) => (
              <div
                key={item.instructor.id}
                className="flex flex-col gap-3 rounded-2xl border border-[#A8B58A]/50 bg-[#A8B58A]/10 p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex items-center gap-3.5">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#F7C8D3]/70 text-sm font-bold text-[#2D3A47]">
                    {getInitials(item.instructor.name)}
                  </div>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-bold text-[#2D3A47]">
                        {item.instructor.name}
                      </span>
                      {item.isCurrentPrimary ? (
                        <span className="rounded-full bg-[#A8B58A]/40 px-2.5 py-0.5 text-[11px] font-bold text-[#2D3A47]">
                          Current Primary
                        </span>
                      ) : item.isRecommended ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#A8B58A]/35 px-2.5 py-0.5 text-[11px] font-bold text-[#2D3A47]">
                          <Star className="h-3 w-3 text-emerald-700" />
                          Recommended
                        </span>
                      ) : null}
                    </div>
                    <p className="mt-0.5 text-xs text-[#2D3A47]/80">
                      {item.assignedCourse} · {item.matchingDaysCount} matching
                      preferred days · {item.availableSlotsCount} available slots
                      this week
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setInstructorSearch('');
                      setCalendarInstructorId(item.instructor.id);
                      scheduleSectionRef.current?.scrollIntoView({
                        behavior: 'smooth',
                        block: 'start',
                      });
                    }}
                    className={`rounded-xl border px-3 py-2 text-xs font-semibold cursor-pointer transition-colors ${
                      calendarInstructor?.id === item.instructor.id
                        ? 'border-[#2D3A47] bg-[#2D3A47] text-white'
                        : 'border-[#2D3A47]/15 bg-white text-[#2D3A47] hover:border-[#B46A72]'
                    }`}
                  >
                    {calendarInstructor?.id === item.instructor.id
                      ? 'Viewing Schedule'
                      : 'View Schedule'}
                  </button>
                  <button
                    type="button"
                    disabled={item.isCurrentPrimary}
                    onClick={() => setConfirmInstructor(item.instructor)}
                    className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition-colors ${
                      item.isCurrentPrimary
                        ? 'bg-[#A8B58A]/45 text-[#2D3A47] cursor-not-allowed'
                        : 'bg-[#B46A72] text-white hover:bg-[#9C565E] cursor-pointer'
                    }`}
                  >
                    <UserCheck className="h-4 w-4" />
                    {item.isCurrentPrimary
                      ? 'Assigned'
                      : 'Assign as Primary Instructor'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Confirmation Modal */}
      <Modal
        isOpen={Boolean(confirmInstructor)}
        title="Confirm Primary Instructor Assignment"
        onClose={() => setConfirmInstructor(null)}
      >
        {confirmInstructor && selectedLearner && (
          <div className="space-y-4 text-sm text-[#2D3A47]">
            <div className="rounded-xl border border-[#2D3A47]/12 bg-[#FFF7E6]/65 p-4 text-xs space-y-1.5">
              <div>
                <strong>Learner:</strong> {selectedLearner.name} (
                {selectedLearner.id})
              </div>
              <div>
                <strong>Enrolled Course:</strong> {selectedLearner.courseName}
              </div>
              <div>
                <strong>Selected Primary Instructor:</strong>{' '}
                {confirmInstructor.name} ({confirmInstructor.id})
              </div>
              <div>
                <strong>Assigned Course Match:</strong>{' '}
                {confirmInstructor.courses?.[0] || selectedLearner.courseName}
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmInstructor(null)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-[#2D3A47] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmAssign}
                className="rounded-xl bg-[#B46A72] px-4 py-2 text-xs font-semibold text-white hover:bg-[#9C565E] cursor-pointer"
              >
                Confirm Assignment
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
