import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  RefreshCw,
  Search,
  UserCheck,
  Users,
} from 'lucide-react';
import EmptyState from '../../components/common/EmptyState';
import Modal from '../../components/common/Modal';
import PageHeader from '../../components/common/PageHeader';
import StatCard from '../../components/common/StatCard';
import StatusBadge from '../../components/common/StatusBadge';
import { firstgearApi } from '../../services/apiClient';

interface DbLearner {
  id: string;
  name: string;
  email: string;
  phone: string;
  address: string;
  emergency_contact_name: string;
  emergency_contact_phone: string;
  enrolled_date: string;
  course_name: string;
  lessons_completed: number;
  total_lessons: number;
  training_access: string;
  licence_status: string;
  account_status: string;
}

interface DbAttendance {
  id: string;
  learner_id: string;
  attendance_date: string;
  status: string;
  remarks: string;
}

interface DbLessonRecord {
  id: string;
  learner_id: string;
  topics: string;
  remarks: string;
  rating: number;
  created_at: string;
}

type LearnerTab = 'overview' | 'progress' | 'attendance' | 'lessons' | 'licence';

export default function InstructorLearners() {
  const [learners, setLearners] = useState<DbLearner[]>([]);
  const [attendance, setAttendance] = useState<DbAttendance[]>([]);
  const [lessonRecords, setLessonRecords] = useState<DbLessonRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [search, setSearch] = useState('');
  const [courseFilter, setCourseFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');

  const [viewing, setViewing] = useState<DbLearner | null>(null);
  const [activeTab, setActiveTab] = useState<LearnerTab>('overview');

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [lRes, aRes, lrRes] = await Promise.all([
        firstgearApi.learners.list(),
        firstgearApi.attendance.list(),
        firstgearApi.lessonRecords.list(),
      ]);
      setLearners(lRes as DbLearner[]);
      setAttendance(aRes as DbAttendance[]);
      setLessonRecords(lrRes as DbLessonRecord[]);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to load assigned learners.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const courses = useMemo(
    () => Array.from(new Set(learners.map((l) => l.course_name).filter(Boolean))),
    [learners]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return learners.filter((l) => {
      const matchesSearch =
        !q ||
        l.name.toLowerCase().includes(q) ||
        l.email.toLowerCase().includes(q) ||
        l.phone.toLowerCase().includes(q);
      const matchesCourse =
        courseFilter === 'all' || l.course_name === courseFilter;
      const matchesStatus =
        statusFilter === 'all' || l.training_access === statusFilter;
      return matchesSearch && matchesCourse && matchesStatus;
    });
  }, [learners, search, courseFilter, statusFilter]);

  const activeCount = learners.filter((l) => l.training_access === 'Allowed').length;
  const completedCount = learners.filter(
    (l) => l.lessons_completed >= l.total_lessons && l.total_lessons > 0
  ).length;
  const attentionCount = learners.filter((l) => l.training_access === 'On Hold').length;

  const getAttendancePct = (learnerId: string) => {
    const list = attendance.filter((a) => a.learner_id === learnerId);
    if (list.length === 0) return 'N/A';
    const present = list.filter(
      (a) => a.status === 'PRESENT' || a.status === 'LATE'
    ).length;
    return `${Math.round((present / list.length) * 100)}%`;
  };

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <PageHeader
          title="My Learners"
          description="Monitor assigned learners’ lesson progress, attendance, and training status."
        />
        <button
          type="button"
          onClick={() => void loadData()}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-[#2D3A47] cursor-pointer"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Assigned Learners" value={learners.length} detail="Under your instruction" icon={Users} tone="navy" />
        <StatCard label="Active Training" value={activeCount} detail="Training allowed" icon={UserCheck} tone="teal" />
        <StatCard label="Completed Course" value={completedCount} detail="All lessons finished" icon={CheckCircle2} tone="emerald" />
        <StatCard label="Requires Attention" value={attentionCount} detail="Training on hold" icon={AlertCircle} tone="amber" />
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs text-rose-800">
          {error}
        </div>
      )}

      {/* Search & Filters */}
      <div className="grid grid-cols-1 gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:grid-cols-3">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search learner name, email, phone..."
            className="w-full rounded-xl border border-slate-200 py-2 pl-9 pr-3 text-xs text-[#2D3A47] focus:border-[#B46A72] focus:outline-none"
          />
        </div>
        <select
          value={courseFilter}
          onChange={(e) => setCourseFilter(e.target.value)}
          className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-[#2D3A47]"
        >
          <option value="all">All Courses</option>
          {courses.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-[#2D3A47]"
        >
          <option value="all">All Training Statuses</option>
          <option value="Allowed">Allowed</option>
          <option value="On Hold">On Hold</option>
        </select>
      </div>

      {/* Table */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white">
          <EmptyState
            title="No assigned learners found"
            description="Learners assigned to you or booked with you will appear here."
          />
        </div>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-xs">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-[#FFF7E6] text-xs uppercase text-[#2D3A47]">
                <th className="px-4 py-3 font-semibold">Learner</th>
                <th className="px-4 py-3 font-semibold">Course</th>
                <th className="px-4 py-3 font-semibold">Progress</th>
                <th className="px-4 py-3 font-semibold">Attendance</th>
                <th className="px-4 py-3 font-semibold">Training</th>
                <th className="px-4 py-3 font-semibold">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((l) => {
                const pct = Math.round(
                  (l.lessons_completed / Math.max(l.total_lessons, 1)) * 100
                );
                return (
                  <tr key={l.id} className="hover:bg-[#FFF7E6]/40">
                    <td className="px-4 py-3">
                      <p className="font-medium text-[#2D3A47]">{l.name}</p>
                      <p className="text-xs text-[#374151]">
                        {l.email} · {l.phone}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-xs font-medium text-[#2D3A47]">
                      {l.course_name}
                    </td>
                    <td className="px-4 py-3 text-xs">
                      <span className="font-semibold text-[#2D3A47]">
                        {l.lessons_completed}/{l.total_lessons} ({pct}%)
                      </span>
                    </td>
                    <td className="px-4 py-3 text-xs font-medium text-[#2D3A47]">
                      {getAttendancePct(l.id)}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge
                        label={l.training_access}
                        tone={l.training_access === 'Allowed' ? 'emerald' : 'amber'}
                      />
                    </td>
                    <td className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() => {
                          setViewing(l);
                          setActiveTab('overview');
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-[#2D3A47] hover:bg-slate-50 cursor-pointer"
                      >
                        <Eye className="h-3.5 w-3.5" /> Profile
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Learner Profile Modal with Tabs */}
      <Modal
        isOpen={Boolean(viewing)}
        onClose={() => setViewing(null)}
        title={viewing ? viewing.name : 'Learner Profile'}
        subtitle={viewing ? `${viewing.course_name} · ${viewing.email}` : undefined}
        maxWidthClass="max-w-2xl"
      >
        {viewing && (
          <div className="space-y-4 text-sm text-[#2D3A47]">
            <div className="flex flex-wrap gap-1.5 border-b border-slate-200 pb-2">
              {(
                [
                  ['overview', 'Overview'],
                  ['progress', 'Training Progress'],
                  ['attendance', 'Attendance'],
                  ['lessons', 'Lesson History'],
                  ['licence', 'Licence'],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setActiveTab(key)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                    activeTab === key
                      ? 'bg-[#2D3A47] text-white'
                      : 'bg-[#FFF7E6] text-[#2D3A47]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {activeTab === 'overview' && (
              <div className="grid grid-cols-1 gap-3 rounded-xl bg-[#FFF7E6] p-4 sm:grid-cols-2">
                <div>
                  <p className="text-xs text-[#374151]">Phone</p>
                  <p className="font-medium">{viewing.phone}</p>
                </div>
                <div>
                  <p className="text-xs text-[#374151]">Enrolled Date</p>
                  <p className="font-medium">
                    {String(viewing.enrolled_date || '').slice(0, 10) || '—'}
                  </p>
                </div>
                <div className="sm:col-span-2">
                  <p className="text-xs text-[#374151]">Address</p>
                  <p className="font-medium">{viewing.address || '—'}</p>
                </div>
                <div>
                  <p className="text-xs text-[#374151]">Emergency Contact</p>
                  <p className="font-medium">{viewing.emergency_contact_name || '—'}</p>
                </div>
                <div>
                  <p className="text-xs text-[#374151]">Emergency Phone</p>
                  <p className="font-medium">{viewing.emergency_contact_phone || '—'}</p>
                </div>
              </div>
            )}

            {activeTab === 'progress' && (
              <div className="space-y-3 rounded-xl border border-slate-200 p-4">
                <p>
                  <strong>Completed:</strong> {viewing.lessons_completed} /{' '}
                  {viewing.total_lessons} lessons
                </p>
                <p>
                  <strong>Remaining:</strong>{' '}
                  {Math.max(0, viewing.total_lessons - viewing.lessons_completed)} lessons
                </p>
                <p>
                  <strong>Training Status:</strong> {viewing.training_access}
                </p>
              </div>
            )}

            {activeTab === 'attendance' && (
              <div className="space-y-2">
                {attendance.filter((a) => a.learner_id === viewing.id).length === 0 ? (
                  <p className="text-xs text-[#374151]">No attendance records yet.</p>
                ) : (
                  attendance
                    .filter((a) => a.learner_id === viewing.id)
                    .map((a) => (
                      <div
                        key={a.id}
                        className="flex justify-between rounded-lg border border-slate-200 p-2.5 text-xs"
                      >
                        <span>
                          {String(a.attendance_date).slice(0, 10)}{' '}
                          {a.remarks ? `· ${a.remarks}` : ''}
                        </span>
                        <StatusBadge label={a.status} tone="teal" />
                      </div>
                    ))
                )}
              </div>
            )}

            {activeTab === 'lessons' && (
              <div className="space-y-2">
                {lessonRecords.filter((lr) => lr.learner_id === viewing.id).length ===
                0 ? (
                  <p className="text-xs text-[#374151]">No lesson records yet.</p>
                ) : (
                  lessonRecords
                    .filter((lr) => lr.learner_id === viewing.id)
                    .map((lr) => (
                      <div
                        key={lr.id}
                        className="rounded-lg border border-slate-200 p-3 text-xs"
                      >
                        <div className="flex justify-between font-semibold">
                          <span>{lr.topics}</span>
                          <span>Rating: {lr.rating}/5</span>
                        </div>
                        {lr.remarks && (
                          <p className="mt-1 text-[#374151]">{lr.remarks}</p>
                        )}
                      </div>
                    ))
                )}
              </div>
            )}

            {activeTab === 'licence' && (
              <div className="rounded-xl bg-[#FFF7E6] p-4">
                <p className="text-xs text-[#374151]">Licence Application Status</p>
                <p className="mt-1 font-semibold">{viewing.licence_status}</p>
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
