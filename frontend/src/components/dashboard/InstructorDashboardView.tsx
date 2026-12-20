import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Bell,
  Calendar,
  CalendarCheck2,
  CalendarClock,
  CalendarDays,
  CheckCircle2,
  ClipboardList,
  Eye,
  RefreshCw,
  Users,
} from 'lucide-react';
import ContentCard from '../common/ContentCard';
import EmptyState from '../common/EmptyState';
import Modal from '../common/Modal';
import PageHeader from '../common/PageHeader';
import StatCard from '../common/StatCard';
import StatusBadge from '../common/StatusBadge';
import { useAuth } from '../../context/AuthContext';
import { firstgearApi } from '../../services/apiClient';

interface DbBookingRow {
  id: string;
  learner_name: string;
  lesson_type: string;
  booking_date: string;
  start_time: string;
  end_time: string;
  status: string;
  vehicle_registration?: string;
  vehicle_model?: string;
}

interface DbLearnerRow {
  id: string;
  name: string;
  course_name: string;
  lessons_completed: number;
  total_lessons: number;
  training_access: string;
}

interface DbLeaveRow {
  id: string;
  requester_name: string;
  requester_role: string;
  from_date: string;
  to_date: string;
  status: string;
}

interface DbLessonRecordRow {
  id: string;
  learner_name: string;
  topics: string;
  rating: number;
  created_at: string;
}

export default function InstructorDashboardView() {
  const { user } = useAuth();
  const todayIso = new Date().toISOString().slice(0, 10);

  const [bookings, setBookings] = useState<DbBookingRow[]>([]);
  const [learners, setLearners] = useState<DbLearnerRow[]>([]);
  const [leaves, setLeaves] = useState<DbLeaveRow[]>([]);
  const [lessonRecords, setLessonRecords] = useState<DbLessonRecordRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selectedBooking, setSelectedBooking] = useState<DbBookingRow | null>(null);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [bRes, lRes, lvRes, lrRes] = await Promise.all([
        firstgearApi.bookings.list(),
        firstgearApi.learners.list(),
        firstgearApi.leaveRequests.list(),
        firstgearApi.lessonRecords.list(),
      ]);
      setBookings(bRes as DbBookingRow[]);
      setLearners(lRes as DbLearnerRow[]);
      setLeaves(lvRes as DbLeaveRow[]);
      setLessonRecords(lrRes as DbLessonRecordRow[]);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to load instructor dashboard.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  const upcoming = useMemo(
    () =>
      bookings.filter(
        (b) =>
          (b.status === 'Scheduled' || b.status === 'Rescheduled') &&
          String(b.booking_date).slice(0, 10) >= todayIso
      ),
    [bookings, todayIso]
  );

  const todaysSchedule = useMemo(
    () =>
      bookings.filter(
        (b) =>
          String(b.booking_date).slice(0, 10) === todayIso &&
          b.status !== 'Cancelled'
      ),
    [bookings, todayIso]
  );

  const completed = useMemo(
    () => bookings.filter((b) => b.status === 'Completed'),
    [bookings]
  );

  const completionPct = useMemo(() => {
    const nonCancelled = bookings.filter((b) => b.status !== 'Cancelled').length;
    if (nonCancelled === 0) return 0;
    return Math.round((completed.length / nonCancelled) * 100);
  }, [bookings, completed]);

  const pendingLearnerLeaves = useMemo(
    () =>
      leaves.filter(
        (lv) => lv.requester_role === 'learner' && lv.status === 'Pending'
      ),
    [leaves]
  );

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <PageHeader
          title={`Welcome back, ${user?.name || 'Instructor'}`}
          description="Your assigned driving lessons, learners, and schedule overview."
        />
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-[#2D3A47]">
            <Calendar className="h-3.5 w-3.5 text-[#B46A72]" />
            {new Date().toLocaleDateString('en-US', {
              weekday: 'short',
              month: 'short',
              day: 'numeric',
              year: 'numeric',
            })}
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-xl border border-[#F7C8D3] bg-[#F7C8D3]/35 px-3 py-1.5 text-xs font-semibold text-[#2D3A47]">
            <Bell className="h-3.5 w-3.5 text-[#B46A72]" />
            {pendingLearnerLeaves.length + upcoming.length} alert(s)
          </span>
          <button
            type="button"
            onClick={() => void loadDashboard()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-[#2D3A47] hover:bg-slate-50 cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          {error}
        </div>
      )}

      {/* 4 Summary Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Assigned Bookings"
          value={bookings.length}
          detail={`${upcoming.length} upcoming · ${completed.length} completed`}
          icon={CalendarDays}
          tone="navy"
        />
        <StatCard
          label="Upcoming Lessons"
          value={upcoming.length}
          detail={
            upcoming[0]
              ? `Next: ${String(upcoming[0].booking_date).slice(0, 10)} ${String(upcoming[0].start_time).slice(0, 5)}`
              : 'No upcoming lessons'
          }
          icon={CalendarClock}
          tone="teal"
        />
        <StatCard
          label="Completed Lessons"
          value={completed.length}
          detail={`${completionPct}% completion rate`}
          icon={CalendarCheck2}
          tone="emerald"
        />
        <StatCard
          label="Assigned Learners"
          value={learners.length}
          detail={`${learners.filter((l) => l.training_access === 'Allowed').length} active training`}
          icon={Users}
          tone="amber"
        />
      </div>

      {/* Today's Schedule + Upcoming Lessons */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <ContentCard
          title="Today's Schedule"
          subtitle={`Lessons scheduled for ${todayIso}`}
        >
          {todaysSchedule.length === 0 ? (
            <EmptyState
              title="No lessons scheduled today"
              description="Any lessons booked for today will appear here."
            />
          ) : (
            <div className="space-y-2.5">
              {todaysSchedule.map((b) => (
                <div
                  key={b.id}
                  className="flex items-center justify-between rounded-xl border border-slate-200 p-3 text-sm"
                >
                  <div>
                    <p className="font-semibold text-[#2D3A47]">
                      {String(b.start_time).slice(0, 5)} – {String(b.end_time).slice(0, 5)} ·{' '}
                      {b.learner_name}
                    </p>
                    <p className="text-xs text-[#374151]">
                      {b.lesson_type} · {b.vehicle_registration || 'Vehicle unassigned'}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <StatusBadge
                      label={b.status}
                      tone={b.status === 'Completed' ? 'emerald' : 'teal'}
                    />
                    <button
                      type="button"
                      onClick={() => setSelectedBooking(b)}
                      className="rounded-lg border border-slate-200 p-1.5 text-[#2D3A47] hover:bg-slate-50 cursor-pointer"
                      aria-label="View booking"
                    >
                      <Eye className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </ContentCard>

        <ContentCard
          title="Upcoming Lessons"
          subtitle="Next scheduled driving sessions"
        >
          {upcoming.length === 0 ? (
            <EmptyState
              title="No upcoming lessons"
              description="New bookings assigned to you will show here."
            />
          ) : (
            <div className="space-y-2.5">
              {upcoming.slice(0, 5).map((b) => (
                <div
                  key={b.id}
                  className="flex items-center justify-between rounded-xl border border-slate-200 p-3 text-sm"
                >
                  <div>
                    <p className="font-medium text-[#2D3A47]">
                      {b.learner_name} — {b.lesson_type}
                    </p>
                    <p className="text-xs text-[#374151]">
                      {String(b.booking_date).slice(0, 10)} at {String(b.start_time).slice(0, 5)} ·{' '}
                      {b.vehicle_registration || 'Unassigned'}
                    </p>
                  </div>
                  <StatusBadge label={b.status} tone="teal" />
                </div>
              ))}
            </div>
          )}
        </ContentCard>
      </div>

      {/* Learner Progress + Recent Activity & Notifications */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <ContentCard
          title="Learner Progress Overview"
          subtitle="Assigned learner lesson completion"
          className="lg:col-span-2"
        >
          {learners.length === 0 ? (
            <EmptyState
              title="No assigned learners yet"
              description="Assigned learners will appear here with their progress."
            />
          ) : (
            <div className="space-y-3">
              {learners.slice(0, 6).map((l) => {
                const pct = Math.round(
                  (l.lessons_completed / Math.max(l.total_lessons, 1)) * 100
                );
                return (
                  <div
                    key={l.id}
                    className="rounded-xl border border-slate-100 bg-[#FFF7E6]/50 p-3"
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-[#2D3A47]">
                        {l.name} · {l.course_name}
                      </span>
                      <span className="font-bold text-[#B46A72]">
                        {l.lessons_completed}/{l.total_lessons} ({pct}%)
                      </span>
                    </div>
                    <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-white">
                      <div
                        className="h-full rounded-full bg-[#A8B58A]"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </ContentCard>

        <ContentCard
          title="Notifications & Activity"
          subtitle="Recent evaluations & leave requests"
        >
          <div className="space-y-2.5 text-xs">
            {pendingLearnerLeaves.map((lv) => (
              <div
                key={lv.id}
                className="rounded-xl border border-[#F7C8D3] bg-[#F7C8D3]/25 p-3 text-[#2D3A47]"
              >
                <p className="font-semibold">
                  Leave Request: {lv.requester_name}
                </p>
                <p className="text-[#374151]">
                  {String(lv.from_date).slice(0, 10)} to {String(lv.to_date).slice(0, 10)}
                </p>
              </div>
            ))}
            {lessonRecords.slice(0, 3).map((lr) => (
              <div
                key={lr.id}
                className="flex items-start gap-2 rounded-xl border border-slate-200 bg-white p-3"
              >
                <ClipboardList className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#B46A72]" />
                <div>
                  <p className="font-medium text-[#2D3A47]">
                    Lesson Record: {lr.learner_name}
                  </p>
                  <p className="text-[#374151]">
                    {lr.topics} · Rating {lr.rating}/5
                  </p>
                </div>
              </div>
            ))}
            {pendingLearnerLeaves.length === 0 && lessonRecords.length === 0 && (
              <div className="flex items-center gap-2 rounded-xl bg-[#FFF7E6] p-3 text-[#374151]">
                <CheckCircle2 className="h-4 w-4 text-[#A8B58A]" />
                <span>All caught up. No pending alerts.</span>
              </div>
            )}
          </div>
        </ContentCard>
      </div>

      <Modal
        isOpen={Boolean(selectedBooking)}
        onClose={() => setSelectedBooking(null)}
        title="Booking Details"
      >
        {selectedBooking && (
          <div className="space-y-3 text-sm text-[#2D3A47]">
            <p>
              <strong>Learner:</strong> {selectedBooking.learner_name}
            </p>
            <p>
              <strong>Lesson Type:</strong> {selectedBooking.lesson_type}
            </p>
            <p>
              <strong>Date & Time:</strong>{' '}
              {String(selectedBooking.booking_date).slice(0, 10)} ·{' '}
              {String(selectedBooking.start_time).slice(0, 5)} –{' '}
              {String(selectedBooking.end_time).slice(0, 5)}
            </p>
            <p>
              <strong>Vehicle:</strong>{' '}
              {selectedBooking.vehicle_registration
                ? `${selectedBooking.vehicle_model || ''} (${selectedBooking.vehicle_registration})`
                : 'Unassigned'}
            </p>
            <p>
              <strong>Status:</strong> {selectedBooking.status}
            </p>
          </div>
        )}
      </Modal>
    </div>
  );
}
