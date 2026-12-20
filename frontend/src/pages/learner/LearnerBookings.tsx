import { useEffect, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import {
  AlertCircle,
  Calendar,
  CalendarDays,
  Car,
  CheckCircle2,
  Clock,
  Eye,
  List,
  Plus,
  RefreshCw,
  Search,
  UserCheck,
  XCircle,
} from 'lucide-react';
import DataTable from '../../components/common/DataTable';
import type { TableColumn } from '../../components/common/DataTable';
import EmptyState from '../../components/common/EmptyState';
import Modal from '../../components/common/Modal';
import PageHeader from '../../components/common/PageHeader';
import StatCard from '../../components/common/StatCard';
import StatusBadge from '../../components/common/StatusBadge';
import type { BadgeTone } from '../../components/common/StatusBadge';
import {
  useLearnerPortalData,
  type LearnerDbBooking,
} from '../../hooks/useLearnerPortalData';
import { firstgearApi } from '../../services/apiClient';

const STATUS_TONE: Record<string, BadgeTone> = {
  Scheduled: 'teal',
  Rescheduled: 'amber',
  Completed: 'emerald',
  Cancelled: 'rose',
};

const LESSON_TYPES = [
  'Practical Driving',
  'City Traffic Practice',
  'Highway & Lane Control',
  'Parking & Reverse',
  'Mock Test Preparation',
];

export default function LearnerBookings() {
  const { learner, enrolledCourse, bookings, loading, error, refresh } =
    useLearnerPortalData();

  const [viewMode, setViewMode] = useState<'list' | 'calendar'>('list');
  const [calendarScope, setCalendarScope] = useState<'month' | 'week' | 'day'>('month');
  const [calendarDate, setCalendarDate] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [instructorFilter, setInstructorFilter] = useState('all');
  const [lessonTypeFilter, setLessonTypeFilter] = useState('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  const [selectedBooking, setSelectedBooking] = useState<LearnerDbBooking | null>(
    null
  );
  const [requestOpen, setRequestOpen] = useState(false);
  const [rescheduleTarget, setRescheduleTarget] =
    useState<LearnerDbBooking | null>(null);
  const [cancelTarget, setCancelTarget] = useState<LearnerDbBooking | null>(null);

  // Request / Reschedule form state
  const [reqDate, setReqDate] = useState(() =>
    new Date(Date.now() + 86400000).toISOString().slice(0, 10)
  );
  const [availableSlots, setAvailableSlots] = useState<
    Array<{ startTime: string; endTime: string; label: string }>
  >([]);
  const [slotsLoading, setSlotsLoading] = useState(false);
  const [selectedSlot, setSelectedSlot] = useState('');
  const [lessonType, setLessonType] = useState('Practical Driving');
  const [reqNotes, setReqNotes] = useState('');
  const [cancelReason, setCancelReason] = useState('');
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 5000);
  };

  useEffect(() => {
    if (!requestOpen && !rescheduleTarget) return;
    if (!reqDate) return;
    let active = true;
    setSlotsLoading(true);
    setSelectedSlot('');
    firstgearApi.bookings
      .availableSlots(reqDate)
      .then((slots) => {
        if (!active) return;
        setAvailableSlots(Array.isArray(slots) ? slots : []);
      })
      .catch(() => {
        if (!active) return;
        setAvailableSlots([]);
      })
      .finally(() => {
        if (active) setSlotsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [reqDate, requestOpen, rescheduleTarget]);

  const todayStr = new Date().toISOString().slice(0, 10);

  const summary = useMemo(() => {
    const upcoming = bookings.filter(
      (b) =>
        b.booking_date >= todayStr &&
        (b.status === 'Scheduled' || b.status === 'Rescheduled')
    ).length;
    const completed = bookings.filter((b) => b.status === 'Completed').length;
    const cancelledOrRescheduled = bookings.filter(
      (b) => b.status === 'Cancelled' || b.status === 'Rescheduled'
    ).length;
    return {
      total: bookings.length,
      upcoming,
      completed,
      cancelledOrRescheduled,
    };
  }, [bookings, todayStr]);

  const uniqueInstructors = useMemo(
    () => Array.from(new Set(bookings.map((b) => b.instructor_name))).filter(Boolean),
    [bookings]
  );
  const uniqueLessonTypes = useMemo(
    () => Array.from(new Set(bookings.map((b) => b.lesson_type))).filter(Boolean),
    [bookings]
  );

  const filteredBookings = useMemo(() => {
    const q = search.trim().toLowerCase();
    return bookings.filter((b) => {
      if (statusFilter !== 'all' && b.status !== statusFilter) return false;
      if (instructorFilter !== 'all' && b.instructor_name !== instructorFilter)
        return false;
      if (lessonTypeFilter !== 'all' && b.lesson_type !== lessonTypeFilter)
        return false;
      if (dateFrom && b.booking_date < dateFrom) return false;
      if (dateTo && b.booking_date > dateTo) return false;
      if (!q) return true;
      return (
        b.id.toLowerCase().includes(q) ||
        b.lesson_type.toLowerCase().includes(q) ||
        b.instructor_name.toLowerCase().includes(q) ||
        (b.vehicle_model || '').toLowerCase().includes(q) ||
        (b.vehicle_registration || '').toLowerCase().includes(q)
      );
    });
  }, [
    bookings,
    dateFrom,
    dateTo,
    instructorFilter,
    lessonTypeFilter,
    search,
    statusFilter,
  ]);

  const calendarDays = useMemo(() => {
    const base = new Date(`${calendarDate}T00:00:00`);
    if (calendarScope === 'day') {
      return [calendarDate];
    }
    if (calendarScope === 'week') {
      const day = base.getDay();
      const mondayOffset = day === 0 ? -6 : 1 - day;
      const start = new Date(base);
      start.setDate(base.getDate() + mondayOffset);
      return Array.from({ length: 7 }, (_, i) => {
        const d = new Date(start);
        d.setDate(start.getDate() + i);
        return d.toISOString().slice(0, 10);
      });
    }
    const year = base.getFullYear();
    const month = base.getMonth();
    const totalDays = new Date(year, month + 1, 0).getDate();
    return Array.from({ length: totalDays }, (_, i) => {
      const d = new Date(year, month, i + 1);
      return d.toISOString().slice(0, 10);
    });
  }, [calendarDate, calendarScope]);

  const handleOpenRequestModal = () => {
    setFormError('');
    setReqNotes('');
    setReqDate(new Date(Date.now() + 86400000).toISOString().slice(0, 10));
    setRequestOpen(true);
  };

  const handleSubmitRequest = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedSlot) {
      setFormError('Please select an available time slot.');
      return;
    }
    const [startTime, endTime] = selectedSlot.split('|');
    setSubmitting(true);
    setFormError('');
    try {
      await firstgearApi.bookings.request({
        courseId: enrolledCourse?.id ?? learner?.course_id ?? undefined,
        bookingDate: reqDate,
        startTime,
        endTime,
        lessonType,
        notes: reqNotes.trim(),
      });
      setRequestOpen(false);
      await refresh();
      showToast('Booking request confirmed and saved.');
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Unable to submit booking request.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmitReschedule = async (e: FormEvent) => {
    e.preventDefault();
    if (!rescheduleTarget || !selectedSlot) {
      setFormError('Please choose an available time slot.');
      return;
    }
    const [startTime, endTime] = selectedSlot.split('|');
    setSubmitting(true);
    setFormError('');
    try {
      await firstgearApi.bookings.learnerAction(rescheduleTarget.id, {
        action: 'reschedule',
        bookingDate: reqDate,
        startTime,
        endTime,
        notes: reqNotes.trim(),
      });
      setRescheduleTarget(null);
      setSelectedBooking(null);
      await refresh();
      showToast('Booking rescheduled successfully.');
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Unable to reschedule booking.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmCancel = async () => {
    if (!cancelTarget) return;
    setSubmitting(true);
    setFormError('');
    try {
      await firstgearApi.bookings.learnerAction(cancelTarget.id, {
        action: 'cancel',
        notes: cancelReason.trim(),
      });
      setCancelTarget(null);
      setSelectedBooking(null);
      setCancelReason('');
      await refresh();
      showToast('Booking cancelled.');
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Unable to cancel booking.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const columns: TableColumn<LearnerDbBooking>[] = [
    {
      key: 'id',
      header: 'Booking ID',
      render: (b) => (
        <span className="font-mono text-xs font-semibold text-[#2D3A47]">
          {b.id.slice(0, 8).toUpperCase()}
        </span>
      ),
    },
    {
      key: 'lesson',
      header: 'Course & Lesson',
      render: (b) => (
        <div>
          <p className="font-semibold text-[#2D3A47]">{b.lesson_type}</p>
          <p className="text-xs text-[#374151]">{learner?.course_name || 'Course'}</p>
        </div>
      ),
    },
    {
      key: 'instructor',
      header: 'Instructor',
      render: (b) => (
        <span className="text-sm font-medium text-[#2D3A47]">
          {b.instructor_name}
        </span>
      ),
    },
    {
      key: 'vehicle',
      header: 'Vehicle',
      render: (b) => (
        <div>
          <p className="text-sm text-[#2D3A47]">
            {b.vehicle_model || 'Assigned at Dispatch'}
          </p>
          <p className="text-xs text-[#374151]">
            {b.vehicle_registration || '—'}
          </p>
        </div>
      ),
    },
    {
      key: 'datetime',
      header: 'Date & Time',
      render: (b) => (
        <div>
          <p className="font-medium text-[#2D3A47]">{b.booking_date}</p>
          <p className="text-xs text-[#374151]">
            {b.start_time} – {b.end_time}
          </p>
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (b) => (
        <StatusBadge label={b.status} tone={STATUS_TONE[b.status] ?? 'slate'} dot />
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      render: (b) => (
        <button
          type="button"
          onClick={() => setSelectedBooking(b)}
          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-[#2D3A47] hover:border-[#B46A72] hover:bg-[#FFF7E6]"
        >
          <Eye className="h-3.5 w-3.5 text-[#B46A72]" />
          View
        </button>
      ),
    },
  ];

  if (loading) {
    return (
      <div className="mx-auto max-w-7xl space-y-6">
        <PageHeader
          title="My Bookings"
          description="View your lesson schedule, request new bookings, or reschedule upcoming lessons."
        />
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-[#374151]">
          Loading your bookings...
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="mx-auto max-w-7xl space-y-4">
        <PageHeader
          title="My Bookings"
          description="View your lesson schedule, request new bookings, or reschedule upcoming lessons."
        />
        <div className="flex items-center justify-between rounded-xl border border-rose-200 bg-rose-50 px-5 py-4 text-sm text-rose-900">
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={refresh}
            className="inline-flex items-center gap-1 rounded-lg bg-[#B46A72] px-3 py-1.5 text-xs font-semibold text-white"
          >
            <RefreshCw className="h-3.5 w-3.5" /> Retry
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <PageHeader
        title="My Bookings"
        description="Manage your driving lesson schedule, view booking details, and request available slots."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1">
              <button
                type="button"
                onClick={() => setViewMode('list')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  viewMode === 'list'
                    ? 'bg-[#2D3A47] text-white'
                    : 'text-[#2D3A47] hover:bg-[#FFF7E6]'
                }`}
              >
                <List className="h-3.5 w-3.5" /> List
              </button>
              <button
                type="button"
                onClick={() => setViewMode('calendar')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  viewMode === 'calendar'
                    ? 'bg-[#2D3A47] text-white'
                    : 'text-[#2D3A47] hover:bg-[#FFF7E6]'
                }`}
              >
                <Calendar className="h-3.5 w-3.5" /> Calendar
              </button>
            </div>
            <button
              type="button"
              onClick={handleOpenRequestModal}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#B46A72] px-4 py-2 text-xs font-semibold text-white hover:bg-[#9E5961]"
            >
              <Plus className="h-4 w-4" />
              Request Booking
            </button>
          </div>
        }
      />

      {toast && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-900">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{toast}</span>
        </div>
      )}

      {/* Summary Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Total Bookings" value={summary.total} icon={CalendarDays} tone="navy" />
        <StatCard label="Upcoming Bookings" value={summary.upcoming} icon={Clock} tone="teal" />
        <StatCard
          label="Completed Bookings"
          value={summary.completed}
          icon={CheckCircle2}
          tone="emerald"
        />
        <StatCard
          label="Cancelled / Rescheduled"
          value={summary.cancelledOrRescheduled}
          icon={XCircle}
          tone="amber"
        />
      </div>

      {/* Filters */}
      <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-2 lg:grid-cols-6">
        <div className="relative lg:col-span-2">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search ID, instructor, vehicle..."
            className="w-full rounded-lg border border-slate-200 bg-[#FFF7E6]/40 py-2 pl-9 pr-3 text-sm text-[#2D3A47] focus:border-[#B46A72] focus:outline-none"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-lg border border-slate-200 px-3 py-2 text-sm text-[#2D3A47]"
        >
          <option value="all">All Statuses</option>
          <option value="Scheduled">Scheduled</option>
          <option value="Rescheduled">Rescheduled</option>
          <option value="Completed">Completed</option>
          <option value="Cancelled">Cancelled</option>
        </select>
        <select
          value={instructorFilter}
          onChange={(e) => setInstructorFilter(e.target.value)}
          className="rounded-lg border border-slate-200 px-3 py-2 text-sm text-[#2D3A47]"
        >
          <option value="all">All Instructors</option>
          {uniqueInstructors.map((ins) => (
            <option key={ins} value={ins}>
              {ins}
            </option>
          ))}
        </select>
        <select
          value={lessonTypeFilter}
          onChange={(e) => setLessonTypeFilter(e.target.value)}
          className="rounded-lg border border-slate-200 px-3 py-2 text-sm text-[#2D3A47]"
        >
          <option value="all">All Lesson Types</option>
          {uniqueLessonTypes.map((lt) => (
            <option key={lt} value={lt}>
              {lt}
            </option>
          ))}
        </select>
        <div className="flex items-center gap-2">
          <input
            type="date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            aria-label="From date"
            className="w-full rounded-lg border border-slate-200 px-2 py-2 text-xs text-[#2D3A47]"
          />
          <input
            type="date"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
            aria-label="To date"
            className="w-full rounded-lg border border-slate-200 px-2 py-2 text-xs text-[#2D3A47]"
          />
        </div>
      </div>

      {viewMode === 'list' ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          {filteredBookings.length === 0 ? (
            <EmptyState
              title="No bookings found"
              description="Try clearing filters or click Request Booking to schedule a driving lesson."
            />
          ) : (
            <DataTable<LearnerDbBooking>
              columns={columns}
              data={filteredBookings}
              keyExtractor={(b) => b.id}
            />
          )}
        </div>
      ) : (
        <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              {(['month', 'week', 'day'] as const).map((scope) => (
                <button
                  key={scope}
                  type="button"
                  onClick={() => setCalendarScope(scope)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold capitalize ${
                    calendarScope === scope
                      ? 'bg-[#B46A72] text-white'
                      : 'bg-[#FFF7E6] text-[#2D3A47]'
                  }`}
                >
                  {scope}
                </button>
              ))}
            </div>
            <input
              type="date"
              value={calendarDate}
              onChange={(e) => setCalendarDate(e.target.value)}
              className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-[#2D3A47]"
            />
          </div>

          <div
            className={`grid gap-2.5 ${
              calendarScope === 'day'
                ? 'grid-cols-1'
                : calendarScope === 'week'
                ? 'grid-cols-1 sm:grid-cols-7'
                : 'grid-cols-2 sm:grid-cols-4 lg:grid-cols-7'
            }`}
          >
            {calendarDays.map((dayStr) => {
              const dayItems = filteredBookings.filter(
                (b) => b.booking_date === dayStr
              );
              return (
                <div
                  key={dayStr}
                  className="min-h-[100px] rounded-xl border border-slate-200 bg-[#FFF7E6]/35 p-2.5"
                >
                  <p className="text-[11px] font-bold text-[#2D3A47]">{dayStr}</p>
                  <div className="mt-1.5 space-y-1">
                    {dayItems.length === 0 ? (
                      <p className="text-[11px] text-slate-400">No lessons</p>
                    ) : (
                      dayItems.map((b) => (
                        <button
                          key={b.id}
                          type="button"
                          onClick={() => setSelectedBooking(b)}
                          className="w-full rounded-lg border border-[#F7C8D3] bg-white p-1.5 text-left text-[11px] hover:border-[#B46A72]"
                        >
                          <p className="font-semibold text-[#2D3A47]">
                            {b.start_time} · {b.lesson_type}
                          </p>
                          <p className="truncate text-[#374151]">{b.status}</p>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Booking Details Modal */}
      <Modal
        isOpen={Boolean(selectedBooking)}
        onClose={() => setSelectedBooking(null)}
        title="Booking Details"
        subtitle={
          selectedBooking
            ? `Reference ${selectedBooking.id.slice(0, 8).toUpperCase()}`
            : ''
        }
      >
        {selectedBooking && (
          <div className="space-y-4 text-sm">
            <div className="flex items-center justify-between rounded-xl bg-[#FFF7E6] p-4">
              <div>
                <p className="font-bold text-[#2D3A47]">
                  {selectedBooking.lesson_type}
                </p>
                <p className="text-xs text-[#374151]">
                  {learner?.course_name || 'Enrolled Course'}
                </p>
              </div>
              <StatusBadge
                label={selectedBooking.status}
                tone={STATUS_TONE[selectedBooking.status] ?? 'slate'}
                dot
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-lg border border-slate-100 p-3">
                <p className="flex items-center gap-1 text-xs text-[#374151]">
                  <Clock className="h-3.5 w-3.5 text-[#B46A72]" /> Schedule
                </p>
                <p className="mt-1 font-semibold text-[#2D3A47]">
                  {selectedBooking.booking_date}
                </p>
                <p className="text-xs text-[#374151]">
                  {selectedBooking.start_time} – {selectedBooking.end_time}
                </p>
              </div>

              <div className="rounded-lg border border-slate-100 p-3">
                <p className="flex items-center gap-1 text-xs text-[#374151]">
                  <UserCheck className="h-3.5 w-3.5 text-[#B46A72]" /> Instructor
                </p>
                <p className="mt-1 font-semibold text-[#2D3A47]">
                  {selectedBooking.instructor_name}
                </p>
              </div>

              <div className="col-span-2 rounded-lg border border-slate-100 p-3">
                <p className="flex items-center gap-1 text-xs text-[#374151]">
                  <Car className="h-3.5 w-3.5 text-[#B46A72]" /> Vehicle Details
                </p>
                <p className="mt-1 font-semibold text-[#2D3A47]">
                  {selectedBooking.vehicle_model || 'Assigned at Dispatch'}{' '}
                  {selectedBooking.vehicle_registration
                    ? `(${selectedBooking.vehicle_registration})`
                    : ''}
                </p>
              </div>
            </div>

            {selectedBooking.notes && (
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-[#374151]">
                <span className="font-semibold text-[#2D3A47]">Notes: </span>
                {selectedBooking.notes}
              </div>
            )}

            {(selectedBooking.status === 'Scheduled' ||
              selectedBooking.status === 'Rescheduled') && (
              <div className="flex flex-wrap justify-end gap-2 border-t border-slate-100 pt-3">
                <button
                  type="button"
                  onClick={() => {
                    setFormError('');
                    setCancelReason('');
                    setCancelTarget(selectedBooking);
                  }}
                  className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-800 hover:bg-rose-100"
                >
                  Cancel Booking
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setFormError('');
                    setReqNotes('');
                    setReqDate(selectedBooking.booking_date);
                    setRescheduleTarget(selectedBooking);
                  }}
                  className="rounded-xl bg-[#B46A72] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#9E5961]"
                >
                  Request Reschedule
                </button>
              </div>
            )}
          </div>
        )}
      </Modal>

      {/* New Booking Request Modal */}
      <Modal
        isOpen={requestOpen}
        onClose={() => setRequestOpen(false)}
        title="Request Driving Lesson"
        subtitle="Only verified available time slots are shown. Instructor & vehicle are assigned automatically."
      >
        <form onSubmit={handleSubmitRequest} className="space-y-4">
          {formError && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs font-medium text-rose-800">
              {formError}
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-[#2D3A47]">
              Enrolled Course
            </label>
            <input
              type="text"
              readOnly
              value={learner?.course_name || 'No Course'}
              className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-[#2D3A47]"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-[#2D3A47]">
                Preferred Date *
              </label>
              <input
                type="date"
                required
                min={todayStr}
                value={reqDate}
                onChange={(e) => setReqDate(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-[#2D3A47]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#2D3A47]">
                Lesson Type *
              </label>
              <select
                value={lessonType}
                onChange={(e) => setLessonType(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-[#2D3A47]"
              >
                {LESSON_TYPES.map((lt) => (
                  <option key={lt} value={lt}>
                    {lt}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#2D3A47]">
              Available Time Slots *
            </label>
            {slotsLoading ? (
              <p className="mt-2 text-xs text-[#374151]">
                Checking live instructor & vehicle availability...
              </p>
            ) : availableSlots.length === 0 ? (
              <p className="mt-2 rounded-lg bg-[#FFF7E6] p-2.5 text-xs text-[#B46A72]">
                No available slots on {reqDate}. Please choose another date.
              </p>
            ) : (
              <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
                {availableSlots.map((slot) => {
                  const val = `${slot.startTime}|${slot.endTime}`;
                  const active = selectedSlot === val;
                  return (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setSelectedSlot(val)}
                      className={`rounded-lg border px-2.5 py-2 text-xs font-semibold transition ${
                        active
                          ? 'border-[#B46A72] bg-[#B46A72] text-white'
                          : 'border-slate-200 bg-[#FFF7E6]/50 text-[#2D3A47] hover:border-[#B46A72]'
                      }`}
                    >
                      {slot.label}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#2D3A47]">
              Notes (optional)
            </label>
            <textarea
              rows={2}
              value={reqNotes}
              onChange={(e) => setReqNotes(e.target.value)}
              placeholder="Pickup preference or focus area..."
              className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-[#2D3A47]"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setRequestOpen(false)}
              className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-[#2D3A47]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || !selectedSlot}
              className="rounded-xl bg-[#B46A72] px-4 py-2 text-xs font-semibold text-white hover:bg-[#9E5961] disabled:opacity-50"
            >
              {submitting ? 'Submitting...' : 'Submit Request'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Reschedule Modal */}
      <Modal
        isOpen={Boolean(rescheduleTarget)}
        onClose={() => setRescheduleTarget(null)}
        title="Reschedule Booking"
        subtitle="Choose a new date and an available slot."
      >
        <form onSubmit={handleSubmitReschedule} className="space-y-4">
          {formError && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs font-medium text-rose-800">
              {formError}
            </div>
          )}
          <div>
            <label className="block text-xs font-semibold text-[#2D3A47]">
              New Date *
            </label>
            <input
              type="date"
              required
              min={todayStr}
              value={reqDate}
              onChange={(e) => setReqDate(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-[#2D3A47]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#2D3A47]">
              Available Time Slots *
            </label>
            {slotsLoading ? (
              <p className="mt-2 text-xs text-[#374151]">Checking slots...</p>
            ) : availableSlots.length === 0 ? (
              <p className="mt-2 text-xs text-[#B46A72]">
                No slots available on this date.
              </p>
            ) : (
              <div className="mt-2 grid grid-cols-2 gap-2">
                {availableSlots.map((slot) => {
                  const val = `${slot.startTime}|${slot.endTime}`;
                  return (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setSelectedSlot(val)}
                      className={`rounded-lg border px-3 py-2 text-xs font-semibold ${
                        selectedSlot === val
                          ? 'border-[#B46A72] bg-[#B46A72] text-white'
                          : 'border-slate-200 bg-[#FFF7E6]/50 text-[#2D3A47]'
                      }`}
                    >
                      {slot.label}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#2D3A47]">
              Reason / Notes
            </label>
            <input
              type="text"
              value={reqNotes}
              onChange={(e) => setReqNotes(e.target.value)}
              placeholder="Optional reason for rescheduling"
              className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-[#2D3A47]"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setRescheduleTarget(null)}
              className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-[#2D3A47]"
            >
              Close
            </button>
            <button
              type="submit"
              disabled={submitting || !selectedSlot}
              className="rounded-xl bg-[#B46A72] px-4 py-2 text-xs font-semibold text-white disabled:opacity-50"
            >
              {submitting ? 'Saving...' : 'Confirm Reschedule'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Cancel Confirmation Modal */}
      <Modal
        isOpen={Boolean(cancelTarget)}
        onClose={() => setCancelTarget(null)}
        title="Cancel Driving Lesson"
        subtitle="Are you sure you want to cancel this booking?"
      >
        <div className="space-y-4">
          {formError && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs font-medium text-rose-800">
              {formError}
            </div>
          )}
          <textarea
            rows={2}
            value={cancelReason}
            onChange={(e) => setCancelReason(e.target.value)}
            placeholder="Optional cancellation reason..."
            className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-[#2D3A47]"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setCancelTarget(null)}
              className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-[#2D3A47]"
            >
              Keep Booking
            </button>
            <button
              type="button"
              disabled={submitting}
              onClick={handleConfirmCancel}
              className="rounded-xl bg-rose-700 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-800 disabled:opacity-50"
            >
              {submitting ? 'Cancelling...' : 'Confirm Cancellation'}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
