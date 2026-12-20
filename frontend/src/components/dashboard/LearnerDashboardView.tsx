import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  Bell,
  BookOpen,
  Calendar,
  CalendarClock,
  Car,
  CheckCircle2,
  Clock,
  CreditCard,
  Gauge,
  Mail,
  Phone,
  RefreshCw,
  TrendingUp,
  UserCheck,
} from 'lucide-react';
import ContentCard from '../common/ContentCard';
import EmptyState from '../common/EmptyState';
import PageHeader from '../common/PageHeader';
import StatCard from '../common/StatCard';
import StatusBadge from '../common/StatusBadge';
import type { BadgeTone } from '../common/StatusBadge';
import { useAuth } from '../../context/AuthContext';
import { useLearnerPortalData } from '../../hooks/useLearnerPortalData';

const BOOKING_TONE: Record<string, BadgeTone> = {
  Scheduled: 'teal',
  Rescheduled: 'amber',
  Completed: 'emerald',
  Cancelled: 'rose',
};

export default function LearnerDashboardView() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const {
    learner,
    enrolledCourse,
    assignedInstructor,
    bookings,
    attendance,
    lessonRecords,
    notifications,
    loading,
    error,
    refresh,
  } = useLearnerPortalData();

  const [showNotifPanel, setShowNotifPanel] = useState(false);

  const todayStr = new Date().toISOString().slice(0, 10);
  const formattedToday = new Date().toLocaleDateString('en-IN', {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });

  const upcomingBookings = useMemo(
    () =>
      bookings
        .filter(
          (b) =>
            b.booking_date >= todayStr &&
            (b.status === 'Scheduled' || b.status === 'Rescheduled')
        )
        .sort((a, b) =>
          `${a.booking_date} ${a.start_time}`.localeCompare(
            `${b.booking_date} ${b.start_time}`
          )
        ),
    [bookings, todayStr]
  );

  const nextLesson = upcomingBookings[0] ?? null;

  const recentActivity = useMemo(() => {
    const items: Array<{
      id: string;
      title: string;
      detail: string;
      date: string;
      badge: string;
      tone: BadgeTone;
    }> = [];

    for (const rec of lessonRecords.slice(0, 3)) {
      items.push({
        id: `lr-${rec.id}`,
        title: `Lesson Evaluation: ${rec.topics}`,
        detail: `${rec.instructor_name}${rec.remarks ? ` · "${rec.remarks}"` : ''}`,
        date: rec.created_at,
        badge: rec.rating ? `${rec.rating}/5` : 'Assessed',
        tone: 'emerald',
      });
    }

    for (const att of attendance.slice(0, 3)) {
      items.push({
        id: `att-${att.id}`,
        title: `Attendance Marked: ${att.status}`,
        detail: att.remarks || 'Driving lesson attendance recorded',
        date: att.attendance_date,
        badge: att.status,
        tone: att.status === 'PRESENT' ? 'emerald' : att.status === 'LATE' ? 'amber' : 'rose',
      });
    }

    for (const b of bookings.slice(0, 3)) {
      items.push({
        id: `bk-${b.id}`,
        title: `${b.lesson_type} (${b.status})`,
        detail: `${b.start_time}–${b.end_time} with ${b.instructor_name}`,
        date: b.booking_date,
        badge: b.status,
        tone: BOOKING_TONE[b.status] ?? 'slate',
      });
    }

    return items.sort((a, b) => b.date.localeCompare(a.date)).slice(0, 6);
  }, [attendance, bookings, lessonRecords]);

  if (loading) {
    return (
      <div className="mx-auto max-w-7xl space-y-6">
        <PageHeader
          title={`Welcome back, ${user?.name || 'Learner'}`}
          description="Track your driving lessons, learning progress and upcoming sessions."
        />
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-[#374151]">
          Loading your dashboard from PostgreSQL...
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="mx-auto max-w-7xl space-y-4">
        <PageHeader
          title={`Welcome back, ${user?.name || 'Learner'}`}
          description="Track your driving lessons, learning progress and upcoming sessions."
        />
        <div className="flex items-center justify-between rounded-xl border border-rose-200 bg-rose-50 px-5 py-4 text-sm text-rose-900">
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={refresh}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#B46A72] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#9E5961]"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Retry
          </button>
        </div>
      </div>
    );
  }

  if (!learner) {
    return (
      <div className="mx-auto max-w-5xl rounded-xl border border-slate-200 bg-white p-8">
        <EmptyState
          title="Learner profile not found"
          description="No learner record is linked to your account yet. Please contact FirstGear staff."
        />
      </div>
    );
  }

  const totalLessons = Math.max(learner.total_lessons, enrolledCourse?.lesson_package_count ?? 0, 0);
  const completedLessons = Math.min(learner.lessons_completed, totalLessons || learner.lessons_completed);
  const remainingLessons = Math.max(0, totalLessons - completedLessons);
  const progressPct = totalLessons > 0 ? Math.round((completedLessons / totalLessons) * 100) : 0;
  const activeCoursesCount = learner.account_status === 'Active' && learner.course_name ? 1 : 0;

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <PageHeader
        title={`Welcome back, ${learner.name}`}
        description="Track your driving lessons, learning progress and upcoming sessions."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-[#2D3A47]">
              <Calendar className="h-3.5 w-3.5 text-[#B46A72]" />
              {formattedToday}
            </span>
            <button
              type="button"
              onClick={() => setShowNotifPanel((p) => !p)}
              className="relative inline-flex items-center gap-1.5 rounded-lg border border-[#F7C8D3] bg-white px-3 py-2 text-xs font-semibold text-[#2D3A47] hover:bg-[#FFF7E6]"
            >
              <Bell className="h-3.5 w-3.5 text-[#B46A72]" />
              Notifications
              {notifications.length > 0 && (
                <span className="rounded-full bg-[#B46A72] px-1.5 py-0.5 text-[10px] font-bold text-white">
                  {notifications.length}
                </span>
              )}
            </button>
          </div>
        }
      />

      {showNotifPanel && (
        <ContentCard
          title="Notifications & Updates"
          subtitle="Live reminders and updates from your bookings, assessments, and payments."
        >
          {notifications.length === 0 ? (
            <p className="text-sm text-[#374151]">You are all caught up — no new notifications.</p>
          ) : (
            <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
              {notifications.map((n) => (
                <button
                  key={n.id}
                  type="button"
                  onClick={() => navigate(n.path)}
                  className="flex items-start justify-between gap-3 rounded-lg border border-slate-200 bg-[#FFF7E6]/60 p-3 text-left transition hover:border-[#B46A72]/50"
                >
                  <div>
                    <p className="text-xs font-semibold text-[#2D3A47]">{n.title}</p>
                    <p className="mt-0.5 text-xs text-[#374151]">{n.description}</p>
                    <p className="mt-1 text-[11px] font-medium text-[#B46A72]">
                      {n.section} · {n.timestamp}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          )}
        </ContentCard>
      )}

      {/* 4 Summary Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Enrolled Courses"
          value={learner.course_name ? 1 : 0}
          detail={`${activeCoursesCount} active · ${learner.course_name || 'Not assigned'}`}
          icon={BookOpen}
          tone="navy"
        />
        <StatCard
          label="Upcoming Bookings"
          value={upcomingBookings.length}
          detail={
            nextLesson
              ? `Next: ${nextLesson.booking_date} at ${nextLesson.start_time}`
              : 'No upcoming lessons scheduled'
          }
          icon={CalendarClock}
          tone="teal"
        />
        <StatCard
          label="Completed Lessons"
          value={`${completedLessons} / ${totalLessons}`}
          detail={`${remainingLessons} remaining lessons`}
          icon={CheckCircle2}
          tone="emerald"
        />
        <StatCard
          label="Overall Progress"
          value={`${progressPct}%`}
          detail={`Training access: ${learner.training_access}`}
          icon={TrendingUp}
          tone="amber"
        />
      </div>

      {/* Next Driving Lesson + Learning Progress */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <ContentCard
          title="Next Driving Lesson"
          subtitle="Your next scheduled session details."
          className="lg:col-span-2"
          headerAction={
            <button
              type="button"
              onClick={() => navigate('/my-bookings')}
              className="rounded-lg bg-[#B46A72] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#9E5961]"
            >
              View Booking
            </button>
          }
        >
          {!nextLesson ? (
            <EmptyState
              title="No upcoming lesson scheduled"
              description="Request a new lesson slot in My Bookings."
            />
          ) : (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-[#FFF7E6] p-4">
                <div>
                  <p className="text-xs font-medium text-[#374151]">
                    Booking ID: <span className="font-mono">{nextLesson.id.slice(0, 8).toUpperCase()}</span>
                  </p>
                  <p className="mt-1 text-base font-bold text-[#2D3A47]">
                    {nextLesson.lesson_type} · {learner.course_name}
                  </p>
                </div>
                <StatusBadge
                  label={nextLesson.status}
                  tone={BOOKING_TONE[nextLesson.status] ?? 'teal'}
                  dot
                />
              </div>

              <div className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-3">
                <div className="rounded-lg border border-slate-100 p-3">
                  <p className="flex items-center gap-1.5 text-xs text-[#374151]">
                    <Clock className="h-3.5 w-3.5 text-[#B46A72]" /> Date & Time
                  </p>
                  <p className="mt-1 font-semibold text-[#2D3A47]">{nextLesson.booking_date}</p>
                  <p className="text-xs text-[#374151]">
                    {nextLesson.start_time} – {nextLesson.end_time}
                  </p>
                </div>

                <div className="rounded-lg border border-slate-100 p-3">
                  <p className="flex items-center gap-1.5 text-xs text-[#374151]">
                    <UserCheck className="h-3.5 w-3.5 text-[#B46A72]" /> Instructor
                  </p>
                  <p className="mt-1 font-semibold text-[#2D3A47]">{nextLesson.instructor_name}</p>
                  {assignedInstructor?.phone && (
                    <p className="mt-0.5 flex items-center gap-1 text-xs text-[#374151]">
                      <Phone className="h-3 w-3" /> {assignedInstructor.phone}
                    </p>
                  )}
                  {assignedInstructor?.email && (
                    <p className="mt-0.5 flex items-center gap-1 truncate text-xs text-[#374151]">
                      <Mail className="h-3 w-3" /> {assignedInstructor.email}
                    </p>
                  )}
                </div>

                <div className="rounded-lg border border-slate-100 p-3">
                  <p className="flex items-center gap-1.5 text-xs text-[#374151]">
                    <Car className="h-3.5 w-3.5 text-[#B46A72]" /> Assigned Vehicle
                  </p>
                  <p className="mt-1 font-semibold text-[#2D3A47]">
                    {nextLesson.vehicle_model || 'Assigned at Dispatch'}
                  </p>
                  <p className="text-xs text-[#374151]">
                    {nextLesson.vehicle_registration || 'Registration pending'}
                  </p>
                </div>
              </div>
            </div>
          )}
        </ContentCard>

        <ContentCard
          title="Learning Progress"
          subtitle="Current course completion status."
          headerAction={
            <button
              type="button"
              onClick={() => navigate('/my-progress')}
              className="text-xs font-semibold text-[#B46A72] hover:underline"
            >
              Details
            </button>
          }
        >
          <div className="space-y-4">
            <div>
              <div className="flex items-center justify-between">
                <p className="text-sm font-semibold text-[#2D3A47]">
                  {learner.course_name || 'No Course'}
                </p>
                <StatusBadge
                  label={learner.training_access}
                  tone={learner.training_access === 'Allowed' ? 'emerald' : 'rose'}
                />
              </div>
              <div className="mt-3 h-3 w-full overflow-hidden rounded-full bg-[#FFF7E6]">
                <div
                  className="h-full rounded-full bg-[#B46A72] transition-all"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
              <p className="mt-1.5 text-right text-xs font-semibold text-[#B46A72]">
                {progressPct}% complete
              </p>
            </div>

            <div className="grid grid-cols-3 gap-2 rounded-lg bg-[#FFF7E6] p-3 text-center">
              <div>
                <p className="text-[11px] text-[#374151]">Completed</p>
                <p className="text-base font-bold text-[#2D3A47]">{completedLessons}</p>
              </div>
              <div>
                <p className="text-[11px] text-[#374151]">Total</p>
                <p className="text-base font-bold text-[#2D3A47]">{totalLessons}</p>
              </div>
              <div>
                <p className="text-[11px] text-[#374151]">Remaining</p>
                <p className="text-base font-bold text-[#B46A72]">{remainingLessons}</p>
              </div>
            </div>
          </div>
        </ContentCard>
      </div>

      {/* Upcoming Schedule + Recent Learning Activity */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <ContentCard
          title="Upcoming Schedule"
          subtitle="Your upcoming confirmed and rescheduled sessions."
        >
          {upcomingBookings.length === 0 ? (
            <EmptyState title="No upcoming sessions" />
          ) : (
            <div className="divide-y divide-slate-100">
              {upcomingBookings.slice(0, 5).map((b) => (
                <div key={b.id} className="flex items-center justify-between gap-3 py-3 text-sm">
                  <div>
                    <p className="font-semibold text-[#2D3A47]">{b.lesson_type}</p>
                    <p className="text-xs text-[#374151]">
                      {b.booking_date} · {b.start_time}–{b.end_time} · {b.instructor_name}
                    </p>
                  </div>
                  <StatusBadge
                    label={b.status}
                    tone={BOOKING_TONE[b.status] ?? 'teal'}
                  />
                </div>
              ))}
            </div>
          )}
        </ContentCard>

        <ContentCard
          title="Recent Learning Activity"
          subtitle="Latest completed lessons, attendance updates, and feedback."
        >
          {recentActivity.length === 0 ? (
            <EmptyState title="No recent activity recorded" />
          ) : (
            <div className="divide-y divide-slate-100">
              {recentActivity.map((item) => (
                <div key={item.id} className="flex items-start justify-between gap-3 py-3 text-sm">
                  <div>
                    <p className="font-medium text-[#2D3A47]">{item.title}</p>
                    <p className="text-xs text-[#374151]">
                      {item.date} · {item.detail}
                    </p>
                  </div>
                  <StatusBadge label={item.badge} tone={item.tone} />
                </div>
              ))}
            </div>
          )}
        </ContentCard>
      </div>

      {/* Quick Actions */}
      <ContentCard title="Quick Actions" subtitle="Jump directly to any part of your learning portal.">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {[
            { label: 'View Courses', path: '/my-courses', icon: BookOpen },
            { label: 'View Bookings', path: '/my-bookings', icon: CalendarClock },
            { label: 'Check Progress', path: '/my-progress', icon: TrendingUp },
            { label: 'View Payments', path: '/payments', icon: CreditCard },
            { label: 'Driver Readiness', path: '/driver-readiness', icon: Gauge },
          ].map((act) => (
            <button
              key={act.path}
              type="button"
              onClick={() => navigate(act.path)}
              className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-[#FFF7E6]/60 px-4 py-3 text-left text-xs font-semibold text-[#2D3A47] transition hover:border-[#B46A72] hover:bg-[#F7C8D3]/30"
            >
              <act.icon className="h-4 w-4 text-[#B46A72]" />
              <span>{act.label}</span>
            </button>
          ))}
        </div>
      </ContentCard>
    </div>
  );
}
