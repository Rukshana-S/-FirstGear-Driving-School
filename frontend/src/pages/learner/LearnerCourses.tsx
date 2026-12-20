import { useMemo, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  Calendar,
  Car,
  CheckCircle2,
  CreditCard,
  Eye,
  Mail,
  Phone,
  RefreshCw,
  Search,
  UserCheck,
} from 'lucide-react';
import EmptyState from '../../components/common/EmptyState';
import Modal from '../../components/common/Modal';
import PageHeader from '../../components/common/PageHeader';
import StatCard from '../../components/common/StatCard';
import StatusBadge from '../../components/common/StatusBadge';
import { useLearnerPortalData } from '../../hooks/useLearnerPortalData';

type CourseDetailTab = 'overview' | 'lessons' | 'instructor' | 'progress' | 'payments';

export default function LearnerCourses() {
  const {
    learner,
    enrolledCourse,
    assignedInstructor,
    bookings,
    lessonRecords,
    loading,
    error,
    refresh,
  } = useLearnerPortalData();

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'Active' | 'Completed'>('all');
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<CourseDetailTab>('overview');

  const courseItem = useMemo(() => {
    if (!learner || !learner.course_name) return null;
    const totalLessons = Math.max(
      learner.total_lessons,
      enrolledCourse?.lesson_package_count ?? 0,
      0
    );
    const completedLessons = Math.min(
      learner.lessons_completed,
      totalLessons || learner.lessons_completed
    );
    const remainingLessons = Math.max(0, totalLessons - completedLessons);
    const progressPct =
      totalLessons > 0 ? Math.round((completedLessons / totalLessons) * 100) : 0;
    const statusLabel =
      totalLessons > 0 && completedLessons >= totalLessons ? 'Completed' : 'Active';

    return {
      title: enrolledCourse?.title || learner.course_name,
      description:
        enrolledCourse?.description || 'Active driving training programme.',
      vehicleCategory: enrolledCourse?.vehicle_category || 'Standard',
      durationWeeks: enrolledCourse?.duration_weeks ?? 4,
      totalLessons,
      completedLessons,
      remainingLessons,
      progressPct,
      fee: enrolledCourse?.fee || learner.total_fee,
      enrolledDate: learner.enrolled_date || '—',
      status: statusLabel,
    };
  }, [enrolledCourse, learner]);

  const matchesFilter = useMemo(() => {
    if (!courseItem) return false;
    const q = search.trim().toLowerCase();
    const matchesSearch =
      !q ||
      courseItem.title.toLowerCase().includes(q) ||
      courseItem.description.toLowerCase().includes(q) ||
      courseItem.vehicleCategory.toLowerCase().includes(q);
    const matchesStatus =
      statusFilter === 'all' || courseItem.status === statusFilter;
    return matchesSearch && matchesStatus;
  }, [courseItem, search, statusFilter]);

  if (loading) {
    return (
      <div className="mx-auto max-w-6xl space-y-6">
        <PageHeader
          title="My Courses"
          description="View your enrolled driving course, lesson structure, instructor, and payment summary."
        />
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-[#374151]">
          Loading your enrolled course details...
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="mx-auto max-w-6xl space-y-4">
        <PageHeader
          title="My Courses"
          description="View your enrolled driving course, lesson structure, instructor, and payment summary."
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

  if (!learner || !courseItem) {
    return (
      <div className="mx-auto max-w-5xl space-y-6">
        <PageHeader
          title="My Courses"
          description="View your enrolled driving course, lesson structure, instructor, and payment summary."
        />
        <div className="rounded-xl border border-slate-200 bg-white p-6">
          <EmptyState
            title="No enrolled courses found"
            description="Once you are enrolled in a FirstGear driving course, it will appear here."
          />
        </div>
      </div>
    );
  }

  const outstanding = Math.max(0, learner.total_fee - learner.amount_paid);

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <PageHeader
        title="My Courses"
        description="View your enrolled driving course, lesson progress, assigned instructor, and fee summary."
      />

      {/* Summary Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Total Enrolled Courses" value={1} icon={BookOpen} tone="navy" />
        <StatCard
          label="Active Courses"
          value={courseItem.status === 'Active' ? 1 : 0}
          icon={CheckCircle2}
          tone="emerald"
        />
        <StatCard
          label="Completed Courses"
          value={courseItem.status === 'Completed' ? 1 : 0}
          icon={Car}
          tone="teal"
        />
        <StatCard
          label="Total Lessons Remaining"
          value={courseItem.remainingLessons}
          detail={`${courseItem.completedLessons} of ${courseItem.totalLessons} completed`}
          icon={Calendar}
          tone="amber"
        />
      </div>

      {/* Search & Filter */}
      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white p-4">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search enrolled course or category..."
            className="w-full rounded-lg border border-slate-200 bg-[#FFF7E6]/40 py-2 pl-9 pr-3 text-sm text-[#2D3A47] focus:border-[#B46A72] focus:outline-none"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as 'all' | 'Active' | 'Completed')}
          className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-[#2D3A47] focus:border-[#B46A72] focus:outline-none"
        >
          <option value="all">All Statuses</option>
          <option value="Active">Active</option>
          <option value="Completed">Completed</option>
        </select>
      </div>

      {!matchesFilter ? (
        <div className="rounded-xl border border-slate-200 bg-white p-6">
          <EmptyState
            title="No matching courses"
            description="Adjust your search or status filter."
          />
        </div>
      ) : (
        <div className="rounded-2xl border border-slate-200/90 bg-white p-6 shadow-xs">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-5">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-xl font-bold text-[#2D3A47]">{courseItem.title}</h3>
                <StatusBadge
                  label={courseItem.status}
                  tone={courseItem.status === 'Completed' ? 'emerald' : 'teal'}
                  dot
                />
                <span className="rounded-full bg-[#F7C8D3]/50 px-2.5 py-0.5 text-xs font-semibold text-[#2D3A47]">
                  {courseItem.vehicleCategory}
                </span>
              </div>
              <p className="text-sm text-[#374151]">{courseItem.description}</p>
            </div>
            <button
              type="button"
              onClick={() => {
                setActiveTab('overview');
                setDetailsOpen(true);
              }}
              className="inline-flex items-center gap-2 rounded-xl bg-[#B46A72] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#9E5961]"
            >
              <Eye className="h-4 w-4" />
              View Course Details
            </button>
          </div>

          <div className="mt-5 grid grid-cols-2 gap-4 text-sm sm:grid-cols-3 lg:grid-cols-6">
            <div>
              <p className="text-xs text-[#374151]">Duration</p>
              <p className="mt-0.5 font-semibold text-[#2D3A47]">
                {courseItem.durationWeeks} weeks
              </p>
            </div>
            <div>
              <p className="text-xs text-[#374151]">Lesson Package</p>
              <p className="mt-0.5 font-semibold text-[#2D3A47]">
                {courseItem.totalLessons} lessons
              </p>
            </div>
            <div>
              <p className="text-xs text-[#374151]">Course Fee</p>
              <p className="mt-0.5 font-semibold text-[#2D3A47]">
                ₹{courseItem.fee.toLocaleString()}
              </p>
            </div>
            <div>
              <p className="text-xs text-[#374151]">Enrolment Date</p>
              <p className="mt-0.5 font-semibold text-[#2D3A47]">{courseItem.enrolledDate}</p>
            </div>
            <div>
              <p className="text-xs text-[#374151]">Assigned Instructor</p>
              <p className="mt-0.5 font-semibold text-[#2D3A47]">
                {assignedInstructor?.name || 'Assigned at Scheduling'}
              </p>
            </div>
            <div>
              <p className="text-xs text-[#374151]">Remaining Lessons</p>
              <p className="mt-0.5 font-semibold text-[#B46A72]">
                {courseItem.remainingLessons}
              </p>
            </div>
          </div>

          <div className="mt-5">
            <div className="flex items-center justify-between text-xs font-semibold">
              <span className="text-[#374151]">
                Completed: {courseItem.completedLessons} / {courseItem.totalLessons} lessons
              </span>
              <span className="text-[#B46A72]">{courseItem.progressPct}%</span>
            </div>
            <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-[#FFF7E6]">
              <div
                className="h-full rounded-full bg-[#B46A72]"
                style={{ width: `${courseItem.progressPct}%` }}
              />
            </div>
          </div>
        </div>
      )}

      {/* Course Details Modal with 5 Tabs */}
      <Modal
        isOpen={detailsOpen}
        onClose={() => setDetailsOpen(false)}
        title={courseItem.title}
        subtitle="Read-only course, lesson schedule, instructor, progress, and fee information."
        maxWidthClass="max-w-3xl"
      >
        <div className="space-y-5">
          <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
            {(
              [
                ['overview', 'Course Overview'],
                ['lessons', 'Lesson Plan'],
                ['instructor', 'Instructor Info'],
                ['progress', 'Course Progress'],
                ['payments', 'Course Payments'],
              ] as Array<[CourseDetailTab, string]>
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setActiveTab(key)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  activeTab === key
                    ? 'bg-[#B46A72] text-white'
                    : 'bg-[#FFF7E6] text-[#2D3A47] hover:bg-[#F7C8D3]/50'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {activeTab === 'overview' && (
            <div className="space-y-4 text-sm">
              <p className="text-[#374151]">{courseItem.description}</p>
              <div className="grid grid-cols-2 gap-3 rounded-xl bg-[#FFF7E6] p-4 sm:grid-cols-3">
                <div>
                  <p className="text-xs text-[#374151]">Vehicle Category</p>
                  <p className="font-semibold text-[#2D3A47]">{courseItem.vehicleCategory}</p>
                </div>
                <div>
                  <p className="text-xs text-[#374151]">Duration</p>
                  <p className="font-semibold text-[#2D3A47]">{courseItem.durationWeeks} weeks</p>
                </div>
                <div>
                  <p className="text-xs text-[#374151]">Lesson Package</p>
                  <p className="font-semibold text-[#2D3A47]">{courseItem.totalLessons} lessons</p>
                </div>
                <div>
                  <p className="text-xs text-[#374151]">Enrolment Date</p>
                  <p className="font-semibold text-[#2D3A47]">{courseItem.enrolledDate}</p>
                </div>
                <div>
                  <p className="text-xs text-[#374151]">Course Status</p>
                  <p className="font-semibold text-[#2D3A47]">{courseItem.status}</p>
                </div>
                <div>
                  <p className="text-xs text-[#374151]">Training Access</p>
                  <p className="font-semibold text-[#2D3A47]">{learner.training_access}</p>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'lessons' && (
            <div className="space-y-3">
              {bookings.length === 0 ? (
                <EmptyState
                  title="No lessons scheduled yet"
                  description="Your recorded and scheduled driving lessons will appear here once booked."
                />
              ) : (
                <div className="divide-y divide-slate-100 rounded-xl border border-slate-200">
                  {bookings.map((b, idx) => (
                    <div
                      key={b.id}
                      className="flex flex-wrap items-center justify-between gap-3 p-3.5 text-sm"
                    >
                      <div>
                        <p className="font-semibold text-[#2D3A47]">
                          Lesson {bookings.length - idx}: {b.lesson_type}
                        </p>
                        <p className="text-xs text-[#374151]">
                          {b.booking_date} · {b.start_time}–{b.end_time} · Instructor:{' '}
                          {b.instructor_name}
                        </p>
                      </div>
                      <StatusBadge
                        label={b.status}
                        tone={
                          b.status === 'Completed'
                            ? 'emerald'
                            : b.status === 'Cancelled'
                            ? 'rose'
                            : 'teal'
                        }
                      />
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {activeTab === 'instructor' && (
            <div>
              {!assignedInstructor ? (
                <EmptyState
                  title="No primary instructor assigned yet"
                  description="An instructor will be assigned when your lessons are scheduled."
                />
              ) : (
                <div className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-[#FFF7E6]/50 p-5 sm:flex-row sm:items-center">
                  <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-[#B46A72] text-lg font-bold text-white">
                    {assignedInstructor.name
                      .split(' ')
                      .map((p) => p[0])
                      .join('')
                      .slice(0, 2)
                      .toUpperCase()}
                  </div>
                  <div className="space-y-1 text-sm">
                    <p className="flex items-center gap-1.5 text-base font-bold text-[#2D3A47]">
                      <UserCheck className="h-4 w-4 text-[#B46A72]" />
                      {assignedInstructor.name}
                    </p>
                    {assignedInstructor.qualification && (
                      <p className="text-xs font-medium text-[#374151]">
                        Qualification: {assignedInstructor.qualification}
                      </p>
                    )}
                    <div className="flex flex-wrap gap-4 pt-1 text-xs text-[#374151]">
                      {assignedInstructor.email && (
                        <span className="inline-flex items-center gap-1">
                          <Mail className="h-3.5 w-3.5 text-[#B46A72]" />
                          {assignedInstructor.email}
                        </span>
                      )}
                      {assignedInstructor.phone && (
                        <span className="inline-flex items-center gap-1">
                          <Phone className="h-3.5 w-3.5 text-[#B46A72]" />
                          {assignedInstructor.phone}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {activeTab === 'progress' && (
            <div className="space-y-4">
              <div className="grid grid-cols-3 gap-3 rounded-xl bg-[#FFF7E6] p-4 text-center">
                <div>
                  <p className="text-xs text-[#374151]">Completed</p>
                  <p className="text-lg font-bold text-[#2D3A47]">
                    {courseItem.completedLessons}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-[#374151]">Remaining</p>
                  <p className="text-lg font-bold text-[#B46A72]">
                    {courseItem.remainingLessons}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-[#374151]">Progress</p>
                  <p className="text-lg font-bold text-[#2D3A47]">
                    {courseItem.progressPct}%
                  </p>
                </div>
              </div>
              {lessonRecords.length === 0 ? (
                <EmptyState
                  title="No instructor assessments yet"
                  description="Feedback from completed lessons will appear here."
                />
              ) : (
                <div className="space-y-2.5">
                  {lessonRecords.map((rec) => (
                    <div
                      key={rec.id}
                      className="rounded-xl border border-slate-200 p-3.5 text-sm"
                    >
                      <div className="flex items-center justify-between">
                        <p className="font-semibold text-[#2D3A47]">{rec.topics}</p>
                        {rec.rating && (
                          <StatusBadge label={`Rating ${rec.rating}/5`} tone="emerald" />
                        )}
                      </div>
                      <p className="mt-1 text-xs text-[#374151]">
                        {rec.created_at} · {rec.instructor_name}
                      </p>
                      {rec.remarks && (
                        <p className="mt-1.5 text-xs text-[#2D3A47]">"{rec.remarks}"</p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {activeTab === 'payments' && (
            <div className="grid grid-cols-2 gap-4 rounded-xl bg-[#FFF7E6] p-4 text-sm sm:grid-cols-4">
              <div>
                <p className="flex items-center gap-1 text-xs text-[#374151]">
                  <CreditCard className="h-3.5 w-3.5 text-[#B46A72]" /> Total Fee
                </p>
                <p className="mt-1 text-base font-bold text-[#2D3A47]">
                  ₹{learner.total_fee.toLocaleString()}
                </p>
              </div>
              <div>
                <p className="text-xs text-[#374151]">Amount Paid</p>
                <p className="mt-1 text-base font-bold text-emerald-700">
                  ₹{learner.amount_paid.toLocaleString()}
                </p>
              </div>
              <div>
                <p className="text-xs text-[#374151]">Outstanding</p>
                <p className="mt-1 text-base font-bold text-[#B46A72]">
                  ₹{outstanding.toLocaleString()}
                </p>
              </div>
              <div>
                <p className="text-xs text-[#374151]">Payment Status</p>
                <div className="mt-1">
                  <StatusBadge
                    label={learner.payment_status}
                    tone={
                      learner.payment_status === 'Paid'
                        ? 'emerald'
                        : learner.payment_status === 'Partial'
                        ? 'amber'
                        : 'rose'
                    }
                  />
                </div>
              </div>
            </div>
          )}
        </div>
      </Modal>
    </div>
  );
}
