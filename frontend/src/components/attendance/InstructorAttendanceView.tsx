import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  Check,
  Clock,
  Download,
  History,
  Lock,
  Pencil,
  Save,
  Search,
  Users,
} from 'lucide-react';
import PageHeader from '../common/PageHeader';
import ThemedCalendarPicker from './ThemedCalendarPicker';
import { useAuth } from '../../context/AuthContext';
import {
  getCourseHistoryList,
  getEmployeeDirectory,
  getInstructorAssignedCourseNames,
  getInstructorScheduledSlotsForDate,
  getTodayIsoDate,
  loadLearnerAttendance,
  loadSlotRemarks,
  saveLearnerAttendance,
  upsertSlotRemarks,
} from '../../data/attendanceStore';
import { getInstructorByUserId } from '../../data/csvQueries';
import { getApprovedLearnerAbsenceForDate } from '../../data/leaveStore';
import type {
  LearnerAttendanceRecord,
  ScheduledLearnerSlot,
  SlotRemarksRecord,
} from '../../types/attendance';
import { firstgearApi, getAuthToken } from '../../services/apiClient';

type AttendanceStatusChoice = 'PRESENT' | 'LATE' | 'ABSENT';

interface LessonGroup {
  lessonKey: string;
  lessonTime: string;
  courseName: string;
  bookings: ScheduledLearnerSlot[];
}

export default function InstructorAttendanceView() {
  const { user } = useAuth();
  const instructor = user ? getInstructorByUserId(user.id) : null;
  const instructorId = instructor?.id || user?.id || 'instructor-default';
  const today = getTodayIsoDate();

  const [viewTab, setViewTab] = useState<'mark' | 'history'>('mark');
  const [selectedDate, setSelectedDate] = useState<string>(today);
  const isPastDate = selectedDate < today;
  const isFutureDate = selectedDate > today;

  const [dbInstructor, setDbInstructor] = useState<{
    id: string;
    courses: string[];
  } | null>(null);
  const [dbLearners, setDbLearners] = useState<Array<Record<string, unknown>>>([]);
  const [dbBookings, setDbBookings] = useState<Array<Record<string, unknown>>>([]);

  useEffect(() => {
    if (!getAuthToken()) return;
    let active = true;
    Promise.all([
      firstgearApi.instructors.me(),
      firstgearApi.learners.list(),
      firstgearApi.bookings.list(),
      firstgearApi.attendance.list(),
    ])
      .then(([meRes, lrnRows, bkgRows, attRows]) => {
        if (!active) return;
        if (meRes && typeof meRes === 'object') {
          setDbInstructor({
            id: String(meRes.id || ''),
            courses: Array.isArray(meRes.courses) ? meRes.courses.map(String) : [],
          });
        }
        if (Array.isArray(lrnRows)) {
          setDbLearners(lrnRows as Array<Record<string, unknown>>);
        }
        if (Array.isArray(bkgRows)) {
          setDbBookings(bkgRows as Array<Record<string, unknown>>);
        }
        if (Array.isArray(attRows)) {
          const mappedAtt: LearnerAttendanceRecord[] = (
            attRows as Array<Record<string, unknown>>
          ).map((a) => ({
            id: String(a.id),
            bookingId: a.booking_id ? String(a.booking_id) : `allocated-${String(a.learner_id || '')}`,
            learnerId: String(a.learner_id || ''),
            learnerName: String(a.learner_name || 'Learner'),
            instructorId: String(a.instructor_id || meRes?.id || instructorId),
            courseName: String(a.course_name || ''),
            lessonTime: '',
            vehicleLabel: '',
            attendanceDate: String(a.attendance_date || '').slice(0, 10),
            status: (String(a.status || 'PRESENT') as AttendanceStatusChoice),
            checkInTime: String(a.check_in_time || '09:00'),
            remarks: a.remarks ? String(a.remarks) : undefined,
          }));
          if (mappedAtt.length > 0) {
            setRecords(mappedAtt);
          }
        }
      })
      .catch(() => {
        // Keep fallback store if API unavailable
      });
    return () => {
      active = false;
    };
  }, [instructorId]);

  const effectiveInstructorId = dbInstructor?.id || instructorId;

  // Enforce: instructor sees ONLY their single assigned course
  const assignedCourse = useMemo(() => {
    const allCourses = getCourseHistoryList();
    if (dbInstructor?.courses?.[0]) {
      const match = allCourses.find(
        (c) => c.name.toLowerCase() === dbInstructor.courses[0].toLowerCase()
      );
      if (match) return match;
    }
    const override = getInstructorAssignedCourseNames(
      instructorId,
      user?.email
    );
    const directory = getEmployeeDirectory();
    const dirEntry = directory.find(
      (e) =>
        e.type === 'Instructor' &&
        (e.id === instructorId ||
          e.name.toLowerCase() === (user?.name || '').toLowerCase())
    );
    const singleName = override?.[0] || dirEntry?.courses?.[0] || allCourses[0]?.name || null;
    if (!singleName) return null;
    return allCourses.find((c) => c.name === singleName) || null;
  }, [dbInstructor, instructorId, user?.email, user?.name]);

  // Actual scheduled bookings + allocated learners for this instructor, date, and assigned course
  const scheduledLessons = useMemo<LessonGroup[]>(() => {
    if (!assignedCourse) return [];

    if (getAuthToken() && (dbBookings.length > 0 || dbLearners.length > 0)) {
      const grouped = new Map<string, ScheduledLearnerSlot[]>();
      const seenLearnerIds = new Set<string>();

      for (const raw of dbBookings) {
        const bDate = String(raw.booking_date || '').slice(0, 10);
        const status = String(raw.status || '');
        if (bDate !== selectedDate || status === 'Cancelled') continue;
        const lrnId = String(raw.learner_id || '');
        seenLearnerIds.add(lrnId);
        const timeLabel = `${String(raw.start_time || '09:00').slice(0, 5)} – ${String(raw.end_time || '10:00').slice(0, 5)}`;
        const key = `${timeLabel}::${assignedCourse.name}`;
        const list = grouped.get(key) || [];
        list.push({
          bookingId: String(raw.id),
          learnerId: lrnId,
          learnerName: String(raw.learner_name || 'Learner'),
          courseName: assignedCourse.name,
          lessonTime: timeLabel,
          vehicleLabel: String(raw.vehicle_model || raw.vehicle_registration || 'School Vehicle'),
          instructorId: effectiveInstructorId,
          attendanceDate: selectedDate,
        });
        grouped.set(key, list);
      }

      // Include learners explicitly allocated to this instructor via Staff Learner Assignment
      for (const rawLrn of dbLearners) {
        const lrnId = String(rawLrn.id || '');
        if (!lrnId || seenLearnerIds.has(lrnId)) continue;
        const primaryInsId = rawLrn.primary_instructor_id ? String(rawLrn.primary_instructor_id) : '';
        if (dbInstructor?.id && primaryInsId !== dbInstructor.id) continue;
        const slotLabel = String(rawLrn.preferred_time_slot || 'Allocated Students');
        const key = `${slotLabel}::${assignedCourse.name}`;
        const list = grouped.get(key) || [];
        list.push({
          bookingId: `allocated-${lrnId}`,
          learnerId: lrnId,
          learnerName: String(rawLrn.name || 'Learner'),
          courseName: String(rawLrn.course_name || assignedCourse.name),
          lessonTime: slotLabel,
          vehicleLabel: 'Allocated Student',
          instructorId: effectiveInstructorId,
          attendanceDate: selectedDate,
        });
        grouped.set(key, list);
      }

      return Array.from(grouped.entries()).map(([key, bookings]) => ({
        lessonKey: key,
        lessonTime: bookings[0].lessonTime,
        courseName: assignedCourse.name,
        bookings,
      }));
    }

    const rawSlots = getInstructorScheduledSlotsForDate(
      instructorId,
      selectedDate
    );
    // Filter to the instructor's single assigned course (or include if booking matches)
    const matching = rawSlots.filter(
      (s) =>
        s.courseName === assignedCourse.name ||
        rawSlots.every((x) => x.courseName !== assignedCourse.name)
    );

    const grouped = new Map<string, ScheduledLearnerSlot[]>();
    for (const s of matching) {
      const key = `${s.lessonTime}::${assignedCourse.name}`;
      const list = grouped.get(key) || [];
      list.push({ ...s, courseName: assignedCourse.name });
      grouped.set(key, list);
    }

    return Array.from(grouped.entries()).map(([key, bookings]) => ({
      lessonKey: key,
      lessonTime: bookings[0].lessonTime,
      courseName: assignedCourse.name,
      bookings,
    }));
  }, [assignedCourse, dbBookings, dbInstructor, dbLearners, effectiveInstructorId, instructorId, selectedDate]);

  const [selectedLessonKey, setSelectedLessonKey] = useState<string>('');

  useEffect(() => {
    if (
      scheduledLessons.length > 0 &&
      !scheduledLessons.some((l) => l.lessonKey === selectedLessonKey)
    ) {
      setSelectedLessonKey(scheduledLessons[0].lessonKey);
    }
  }, [scheduledLessons, selectedLessonKey]);

  const selectedLesson = useMemo(
    () =>
      scheduledLessons.find((l) => l.lessonKey === selectedLessonKey) ||
      scheduledLessons[0] ||
      null,
    [scheduledLessons, selectedLessonKey]
  );

  const [learnerSearch, setLearnerSearch] = useState('');
  const [records, setRecords] = useState<LearnerAttendanceRecord[]>(() =>
    loadLearnerAttendance()
  );
  const [remarksList, setRemarksList] = useState<SlotRemarksRecord[]>(() =>
    loadSlotRemarks()
  );

  const [draftStatuses, setDraftStatuses] = useState<
    Record<string, AttendanceStatusChoice | undefined>
  >({});
  const [remarksDraft, setRemarksDraft] = useState('');
  const [isEditingPastRemarks, setIsEditingPastRemarks] = useState(false);
  const [saveNotice, setSaveNotice] = useState<string | null>(null);
  const noticeTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (noticeTimerRef.current) window.clearTimeout(noticeTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!assignedCourse || !selectedLesson) {
      setDraftStatuses({});
      setRemarksDraft('');
      return;
    }

    const nextDraft: Record<string, AttendanceStatusChoice | undefined> = {};
    for (const b of selectedLesson.bookings) {
      const existing = records.find(
        (r) =>
          r.bookingId === b.bookingId &&
          r.learnerId === b.learnerId &&
          r.attendanceDate === selectedDate
      );
      if (existing) {
        nextDraft[b.bookingId] = existing.status;
      }
    }
    setDraftStatuses(nextDraft);

    const existingRemark = remarksList.find(
      (rm) =>
        rm.date === selectedDate &&
        rm.courseId === assignedCourse.id &&
        rm.slotId === selectedLesson.lessonKey
    );
    setRemarksDraft(existingRemark?.remarks || '');
    setIsEditingPastRemarks(false);
    setSaveNotice(null);
  }, [
    selectedDate,
    assignedCourse,
    selectedLesson,
    records,
    remarksList,
  ]);

  const visibleBookings = useMemo(() => {
    if (!selectedLesson) return [];
    const q = learnerSearch.trim().toLowerCase();
    if (!q) return selectedLesson.bookings;
    return selectedLesson.bookings.filter(
      (b) =>
        b.learnerName.toLowerCase().includes(q) ||
        b.learnerId.toLowerCase().includes(q)
    );
  }, [selectedLesson, learnerSearch]);

  const handleSetStatus = (
    bookingId: string,
    status: AttendanceStatusChoice
  ) => {
    if (isPastDate || isFutureDate) return;
    setDraftStatuses((prev) => ({
      ...prev,
      [bookingId]: status,
    }));
    setSaveNotice(null);
  };

  const allMarked = Boolean(
    selectedLesson &&
      selectedLesson.bookings.length > 0 &&
      selectedLesson.bookings.every((b) => Boolean(draftStatuses[b.bookingId]))
  );

  const saveDisabled = isFutureDate
    ? true
    : isPastDate
    ? !isEditingPastRemarks
    : !allMarked;

  const handleSaveAttendance = async () => {
    if (!assignedCourse || !selectedLesson) return;

    if (!isPastDate && !isFutureDate) {
      // Persist to PostgreSQL for real UUID learners (with or without a booking UUID)
      if (getAuthToken()) {
        const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-/i;
        const dbTargets = selectedLesson.bookings.filter((b) =>
          uuidPattern.test(b.learnerId)
        );
        if (dbTargets.length > 0) {
          await Promise.allSettled(
            dbTargets.map((b) =>
              firstgearApi.attendance.create({
                bookingId: uuidPattern.test(b.bookingId) ? b.bookingId : null,
                learnerId: b.learnerId,
                instructorId: uuidPattern.test(effectiveInstructorId)
                  ? effectiveInstructorId
                  : null,
                attendanceScope: 'LEARNER',
                attendanceDate: selectedDate,
                status: draftStatuses[b.bookingId] || 'PRESENT',
                remarks: remarksDraft.trim() || undefined,
              })
            )
          );
        }
      }

      // Prevent duplicate attendance for the same bookingId + learnerId + date
      const filtered = records.filter(
        (r) =>
          !selectedLesson.bookings.some(
            (b) =>
              b.bookingId === r.bookingId &&
              b.learnerId === r.learnerId &&
              r.attendanceDate === selectedDate
          )
      );

      const nowTime = new Date().toTimeString().slice(0, 5);
      const created: LearnerAttendanceRecord[] = selectedLesson.bookings.map(
        (b) => ({
          id: `LATT-${Date.now()}-${b.bookingId.slice(0, 6)}`,
          bookingId: b.bookingId,
          learnerId: b.learnerId,
          learnerName: b.learnerName,
          instructorId,
          courseName: assignedCourse.name,
          lessonTime: b.lessonTime,
          vehicleLabel: b.vehicleLabel,
          attendanceDate: selectedDate,
          status: draftStatuses[b.bookingId] || 'PRESENT',
          checkInTime: nowTime,
          remarks: remarksDraft.trim() || undefined,
        })
      );

      const nextRecords = [...created, ...filtered];
      saveLearnerAttendance(nextRecords);
      setRecords(nextRecords);
    }

    const nextRemarks = upsertSlotRemarks(remarksList, {
      date: selectedDate,
      courseId: assignedCourse.id,
      slotId: selectedLesson.lessonKey,
      instructorId,
      remarks: remarksDraft.trim(),
    });
    setRemarksList(nextRemarks);
    setIsEditingPastRemarks(false);
    setSaveNotice(
      isPastDate ? 'Remarks updated' : 'Attendance & remarks saved'
    );
    if (noticeTimerRef.current) window.clearTimeout(noticeTimerRef.current);
    noticeTimerRef.current = window.setTimeout(() => {
      setSaveNotice(null);
    }, 5000);
  };

  const handleDownloadReport = () => {
    const dayRecords = records.filter(
      (r) => r.instructorId === instructorId && r.attendanceDate === selectedDate
    );
    const headers = [
      'Date',
      'Booking ID',
      'Course',
      'Lesson Time',
      'Learner ID',
      'Learner Name',
      'Status',
      'Remarks',
    ];
    const escapeCsv = (val: string) => `"${String(val).replace(/"/g, '""')}"`;
    const rows = dayRecords.map((r) =>
      [
        r.attendanceDate,
        r.bookingId,
        r.courseName,
        r.lessonTime,
        r.learnerId,
        r.learnerName,
        r.status,
        r.remarks || '',
      ]
        .map(escapeCsv)
        .join(',')
    );
    const csv = [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `firstgear-attendance-${selectedDate}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const myHistory = useMemo(
    () =>
      records
        .filter((r) => r.instructorId === instructorId)
        .sort((a, b) => b.attendanceDate.localeCompare(a.attendanceDate)),
    [records, instructorId]
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <PageHeader
          title="Learner Attendance"
          description="Mark attendance for your assigned course and scheduled lessons."
        />

        <div className="flex flex-wrap items-center gap-2.5">
          <ThemedCalendarPicker
            selectedDate={selectedDate}
            onChangeDate={setSelectedDate}
          />
          <button
            type="button"
            onClick={handleDownloadReport}
            className="inline-flex items-center gap-2 rounded-xl bg-[#2D3A47] px-4 py-2 text-sm font-semibold text-[#FFF7E6] hover:bg-[#1E2730] transition-colors shadow-xs cursor-pointer"
          >
            <Download className="h-4 w-4 text-[#F7C8D3]" />
            Download Report
          </button>
        </div>
      </div>

      {/* View Switcher: Mark Attendance vs Attendance History */}
      <div className="flex flex-wrap gap-2 border-b border-[#2D3A47]/10 pb-2">
        <button
          type="button"
          onClick={() => setViewTab('mark')}
          className={`rounded-xl px-4 py-2 text-sm font-semibold transition-colors cursor-pointer ${
            viewTab === 'mark'
              ? 'bg-[#B46A72] text-white'
              : 'bg-white text-[#2D3A47] border border-[#2D3A47]/12 hover:bg-[#FFF7E6]'
          }`}
        >
          Mark Lesson Attendance
        </button>
        <button
          type="button"
          onClick={() => setViewTab('history')}
          className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-sm font-semibold transition-colors cursor-pointer ${
            viewTab === 'history'
              ? 'bg-[#B46A72] text-white'
              : 'bg-white text-[#2D3A47] border border-[#2D3A47]/12 hover:bg-[#FFF7E6]'
          }`}
        >
          <History className="h-4 w-4" />
          Attendance History ({myHistory.length})
        </button>
      </div>

      {viewTab === 'mark' ? (
        !assignedCourse ? (
          <div className="flex items-center gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-5 text-sm font-semibold text-amber-900">
            <AlertCircle className="h-5 w-5 shrink-0" />
            <span>
              No course is currently assigned to your instructor profile. Please
              contact Admin to assign your course before marking attendance.
            </span>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            {/* LEFT PANEL: Single Assigned Course */}
            <section className="lg:col-span-3 flex flex-col rounded-2xl border border-[#2D3A47]/15 bg-white shadow-xs overflow-hidden">
              <div className="flex items-center justify-between border-b border-[#2D3A47]/10 bg-[#2D3A47] px-4 py-3 text-[#FFF7E6]">
                <div className="flex items-center gap-2">
                  <BookOpen className="h-4 w-4 text-[#F7C8D3]" />
                  <h2 className="text-sm font-bold">Course(s)</h2>
                </div>
                <span className="rounded-full bg-[#FFF7E6]/15 px-2.5 py-0.5 text-[11px] font-semibold">
                  1
                </span>
              </div>

              <div className="p-3">
                <div className="flex items-center gap-3 rounded-xl border-l-4 border-l-[#B46A72] bg-[#FFF7E6] px-3.5 py-3">
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded border-2 border-[#2D3A47] bg-[#2D3A47] text-[#FFF7E6]">
                    <Check className="h-3.5 w-3.5 stroke-[3]" />
                  </span>
                  <span className="text-sm font-bold text-[#2D3A47]">
                    {assignedCourse.name}
                  </span>
                </div>
              </div>
            </section>

            {/* MIDDLE PANEL: Today's Scheduled Lessons */}
            <section className="lg:col-span-4 flex flex-col rounded-2xl border border-[#2D3A47]/15 bg-white shadow-xs overflow-hidden">
              <div className="flex items-center justify-between border-b border-[#2D3A47]/10 bg-[#2D3A47] px-4 py-3 text-[#FFF7E6]">
                <div className="flex items-center gap-2 min-w-0">
                  <Clock className="h-4 w-4 shrink-0 text-[#F7C8D3]" />
                  <h2 className="text-sm font-bold truncate">
                    Scheduled Lessons — {assignedCourse.name}
                  </h2>
                </div>
                <span className="shrink-0 rounded-full bg-[#FFF7E6]/15 px-2.5 py-0.5 text-[11px] font-semibold">
                  {scheduledLessons.length}
                </span>
              </div>

              <div className="no-scrollbar max-h-[520px] overflow-y-auto divide-y divide-[#2D3A47]/10">
                {scheduledLessons.length === 0 ? (
                  <div className="p-8 text-center text-xs text-[#2D3A47]/70">
                    No scheduled lessons for {assignedCourse.name} on{' '}
                    {selectedDate}.
                  </div>
                ) : (
                  scheduledLessons.map((lesson) => {
                    const isSelected =
                      selectedLesson?.lessonKey === lesson.lessonKey;
                    return (
                      <button
                        key={lesson.lessonKey}
                        type="button"
                        onClick={() => setSelectedLessonKey(lesson.lessonKey)}
                        className={`flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left transition-colors cursor-pointer ${
                          isSelected
                            ? 'bg-[#FFF7E6] border-l-4 border-l-[#B46A72]'
                            : 'bg-white hover:bg-[#FFF7E6]/50'
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span
                            className={`flex h-5 w-5 shrink-0 items-center justify-center rounded border-2 transition-colors ${
                              isSelected
                                ? 'border-[#2D3A47] bg-[#2D3A47] text-[#FFF7E6]'
                                : 'border-[#2D3A47]/35 bg-white'
                            }`}
                          >
                            {isSelected && (
                              <Check className="h-3.5 w-3.5 stroke-[3]" />
                            )}
                          </span>
                          <div className="min-w-0">
                            <div className="text-sm font-bold text-[#2D3A47]">
                              {lesson.lessonTime}
                            </div>
                            <div className="text-xs text-[#2D3A47]/70">
                              {lesson.courseName} · {lesson.bookings.length}{' '}
                              {lesson.bookings.length === 1
                                ? 'learner'
                                : 'learners'}
                            </div>
                          </div>
                        </div>
                      </button>
                    );
                  })
                )}
              </div>
            </section>

            {/* RIGHT PANEL: Learners for Selected Lesson */}
            <section className="lg:col-span-5 flex flex-col rounded-2xl border border-[#2D3A47]/15 bg-white shadow-xs overflow-hidden">
              <div className="flex items-center justify-between border-b border-[#2D3A47]/10 bg-[#2D3A47] px-4 py-3 text-[#FFF7E6]">
                <div className="flex items-center gap-2 min-w-0">
                  <Users className="h-4 w-4 shrink-0 text-[#F7C8D3]" />
                  <h2 className="text-sm font-bold truncate">
                    Learners — {selectedLesson?.lessonTime || 'Select Lesson'}
                  </h2>
                </div>
                <span className="shrink-0 rounded-full bg-[#FFF7E6]/15 px-2.5 py-0.5 text-[11px] font-semibold">
                  {visibleBookings.length} Listed
                </span>
              </div>

              {(isPastDate || isFutureDate) && (
                <div className="flex items-center gap-2 border-b border-[#B46A72]/20 bg-[#F7C8D3]/35 px-4 py-2 text-xs font-semibold text-[#2D3A47]">
                  <Lock className="h-3.5 w-3.5 text-[#B46A72]" />
                  <span>
                    {isFutureDate
                      ? 'Advance attendance cannot be marked for future lessons.'
                      : 'Previous date selected — attendance is locked. You can edit remarks.'}
                  </span>
                </div>
              )}

              <div className="border-b border-[#2D3A47]/10 bg-[#FFF7E6]/50 p-3">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#2D3A47]/55" />
                  <input
                    type="text"
                    value={learnerSearch}
                    onChange={(e) => setLearnerSearch(e.target.value)}
                    placeholder="Search learner in lesson..."
                    className="w-full rounded-xl border border-[#2D3A47]/15 bg-white py-2 pl-8 pr-3 text-xs text-[#2D3A47] placeholder-[#2D3A47]/55 focus:border-[#B46A72] focus:outline-none"
                  />
                </div>
              </div>

              <div className="no-scrollbar max-h-[320px] overflow-y-auto divide-y divide-[#2D3A47]/10">
                {visibleBookings.length === 0 ? (
                  <div className="p-8 text-center text-xs text-[#2D3A47]/70">
                    No learners registered for this scheduled lesson.
                  </div>
                ) : (
                  visibleBookings.map((b) => {
                    const st = draftStatuses[b.bookingId];
                    const hasAbsence = Boolean(
                      getApprovedLearnerAbsenceForDate(
                        b.learnerName,
                        selectedDate
                      )
                    );
                    const locked = isPastDate || isFutureDate;

                    return (
                      <div
                        key={b.bookingId}
                        className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-[#FFF7E6]/45 transition-colors"
                      >
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-sm font-semibold text-[#2D3A47] truncate">
                              {b.learnerName}
                            </span>
                            {hasAbsence && (
                              <span className="rounded-full bg-[#A9B7C6]/40 border border-[#A9B7C6]/70 px-2 py-0.5 text-[10px] font-semibold text-[#2D3A47]">
                                Approved Absence
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] font-mono text-[#2D3A47]/65">
                            {b.learnerId.slice(0, 8)} · Booking{' '}
                            {b.bookingId.slice(0, 8)}
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-1.5">
                          <button
                            type="button"
                            disabled={locked}
                            onClick={() =>
                              handleSetStatus(b.bookingId, 'PRESENT')
                            }
                            className={`rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors ${
                              st === 'PRESENT'
                                ? 'border-[#A8B58A] bg-[#A8B58A] text-[#2D3A47]'
                                : 'border-[#A8B58A]/60 bg-[#A8B58A]/15 text-[#2D3A47] hover:bg-[#A8B58A]/35'
                            } ${locked ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'}`}
                          >
                            Present
                          </button>

                          <button
                            type="button"
                            disabled={locked}
                            onClick={() => handleSetStatus(b.bookingId, 'LATE')}
                            className={`rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors ${
                              st === 'LATE'
                                ? 'border-[#A9B7C6] bg-[#A9B7C6] text-[#2D3A47]'
                                : 'border-[#A9B7C6]/60 bg-[#A9B7C6]/15 text-[#2D3A47] hover:bg-[#A9B7C6]/35'
                            } ${locked ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'}`}
                          >
                            Late
                          </button>

                          <button
                            type="button"
                            disabled={locked}
                            onClick={() =>
                              handleSetStatus(b.bookingId, 'ABSENT')
                            }
                            className={`rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors ${
                              st === 'ABSENT'
                                ? 'border-[#B46A72] bg-[#F7C8D3] text-[#2D3A47]'
                                : 'border-[#B46A72]/40 bg-[#F7C8D3]/25 text-[#2D3A47] hover:bg-[#F7C8D3]/60'
                            } ${locked ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'}`}
                          >
                            Absent
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              {/* Remarks + Save Attendance */}
              <div className="border-t border-[#2D3A47]/15 bg-[#FFF7E6]/60 p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="lesson-remarks"
                    className="text-xs font-bold uppercase tracking-wider text-[#2D3A47]"
                  >
                    Remarks
                  </label>
                  {isPastDate && !isEditingPastRemarks && (
                    <button
                      type="button"
                      onClick={() => setIsEditingPastRemarks(true)}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#2D3A47]/20 bg-white px-2.5 py-1 text-xs font-semibold text-[#2D3A47] hover:border-[#B46A72] cursor-pointer"
                    >
                      <Pencil className="h-3 w-3 text-[#B46A72]" />
                      Edit Remarks
                    </button>
                  )}
                </div>

                <textarea
                  id="lesson-remarks"
                  rows={2}
                  disabled={
                    isFutureDate || (isPastDate && !isEditingPastRemarks)
                  }
                  value={remarksDraft}
                  onChange={(e) => {
                    setRemarksDraft(e.target.value);
                    setSaveNotice(null);
                  }}
                  placeholder="Optional lesson attendance remarks..."
                  className="w-full rounded-xl border border-[#2D3A47]/15 bg-white px-3 py-2 text-sm text-[#2D3A47] placeholder-[#2D3A47]/50 focus:border-[#B46A72] focus:outline-none disabled:bg-[#FFF7E6] disabled:cursor-not-allowed"
                />

                <div className="flex items-center justify-between gap-3">
                  <div className="text-xs font-semibold">
                    {saveNotice ? (
                      <span className="text-emerald-700">✓ {saveNotice}</span>
                    ) : !isPastDate && !isFutureDate && !allMarked ? (
                      <span className="text-[#2D3A47]/65">
                        Mark attendance for all learners to enable Save
                      </span>
                    ) : null}
                  </div>

                  <button
                    type="button"
                    disabled={saveDisabled}
                    onClick={handleSaveAttendance}
                    className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition-colors shadow-xs ${
                      saveDisabled
                        ? 'bg-[#F7C8D3] text-[#2D3A47]/65 cursor-not-allowed'
                        : 'bg-[#B46A72] hover:bg-[#9C565E] text-white cursor-pointer'
                    }`}
                  >
                    <Save className="h-4 w-4" />
                    Save Attendance
                  </button>
                </div>
              </div>
            </section>
          </div>
        )
      ) : (
        /* Attendance History Table */
        <div className="overflow-hidden rounded-2xl border border-[#2D3A47]/12 bg-white shadow-xs">
          <div className="no-scrollbar overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[#2D3A47]/10 bg-[#FFF7E6] text-xs font-bold uppercase tracking-wider text-[#2D3A47]">
                <tr>
                  <th className="px-4 py-3.5">Date</th>
                  <th className="px-4 py-3.5">Learner</th>
                  <th className="px-4 py-3.5">Course</th>
                  <th className="px-4 py-3.5">Lesson Time</th>
                  <th className="px-4 py-3.5">Status</th>
                  <th className="px-4 py-3.5">Remarks</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#2D3A47]/10">
                {myHistory.length === 0 ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="px-4 py-10 text-center text-sm text-[#2D3A47]/70"
                    >
                      No saved attendance records yet.
                    </td>
                  </tr>
                ) : (
                  myHistory.map((r) => (
                    <tr
                      key={r.id}
                      className="hover:bg-[#FFF7E6]/45 transition-colors"
                    >
                      <td className="px-4 py-3 text-xs text-[#2D3A47]">
                        {r.attendanceDate}
                      </td>
                      <td className="px-4 py-3 font-semibold text-[#2D3A47]">
                        {r.learnerName}
                      </td>
                      <td className="px-4 py-3 text-xs text-[#2D3A47]">
                        {r.courseName}
                      </td>
                      <td className="px-4 py-3 text-xs text-[#2D3A47]">
                        {r.lessonTime}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                            r.status === 'PRESENT'
                              ? 'bg-[#A8B58A]/35 text-[#2D3A47]'
                              : r.status === 'LATE'
                              ? 'bg-[#A9B7C6]/45 text-[#2D3A47]'
                              : 'bg-[#F7C8D3]/60 text-[#2D3A47]'
                          }`}
                        >
                          {r.status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-xs text-[#2D3A47]/80">
                        {r.remarks || '—'}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
