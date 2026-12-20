import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Award,
  BarChart3,
  CheckCircle2,
  Download,
  Filter,
  Lightbulb,
  Printer,
  RefreshCw,
  Search,
  Sliders,
  Sparkles,
  Star,
  TrendingUp,
  Users,
} from 'lucide-react';
import Modal from '../components/common/Modal';
import { ROLES } from '../config/roles';
import { useAuth } from '../context/AuthContext';
import { firstgearApi, getAuthToken } from '../services/apiClient';

interface NormalizedMetrics {
  feedbackRating: number | null;
  lessonCompletionRate: number | null;
  licenceSuccessRate: number | null;
  skillImprovement: number | null;
  learnerEngagement: number | null;
  instructorReliability: number | null;
}

interface InstructorPerformance {
  instructorId: string;
  name: string;
  email: string;
  status: string;
  courses: string[];
  rank: number | null;
  rawScore: number | null;
  performanceScore: number | null;
  category:
    | 'Exemplary'
    | 'Strong'
    | 'Developing'
    | 'Needs Support'
    | 'Insufficient Data';
  confidence: 'High' | 'Medium' | 'Low';
  sampleSize: number;
  availableMetricsCount: number;
  assignedLearnersCount: number;
  totalBookings: number;
  completedBookings: number;
  cancelledBookings: number;
  feedbackCount: number;
  avgFeedbackRating: number | null;
  testAttemptsCount: number;
  licenceSuccessRate: number | null;
  lessonCompletionRate: number | null;
  metrics: NormalizedMetrics;
  strengths: string[];
  improvements: string[];
}

interface TrendPoint {
  period: string;
  completedLessons: number;
  totalScheduled: number;
  completionRate: number | null;
  avgFeedback: number | null;
}

interface FeedbackDistItem {
  rating: number;
  count: number;
}

interface InsightItem {
  id: string;
  type: 'strength' | 'warning' | 'workload' | 'trend' | 'coaching';
  severity: 'positive' | 'info' | 'warning';
  title: string;
  description: string;
  instructorId?: string;
  instructorName?: string;
  metricValue?: string;
}

interface AnalyticsPayload {
  kpis: {
    totalInstructors: number;
    averagePerformanceScore: number | null;
    highestPerformingInstructor: {
      instructorId: string;
      name: string;
      score: number;
    } | null;
    overallLessonCompletionRate: number | null;
    averageFeedbackRating: number | null;
    licenceSuccessRate: number | null;
  };
  leaderboard: InstructorPerformance[];
  pagination: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
  trends: TrendPoint[];
  feedbackDistribution: FeedbackDistItem[];
  insights: InsightItem[];
  generatedAt: string;
}

const CATEGORY_BADGE: Record<InstructorPerformance['category'], string> = {
  Exemplary: 'bg-[#FBE4D8] text-[#190019] border-[#854F6C]',
  Strong: 'bg-[#F3EBF6] text-[#2B124C] border-[#522B5B]/40',
  Developing: 'bg-[#FFF5EE] text-[#522B5B] border-[#DFB6B2]',
  'Needs Support': 'bg-rose-50 text-rose-900 border-rose-200',
  'Insufficient Data': 'bg-slate-100 text-slate-700 border-slate-200',
};

function RadarChartSvg({
  metrics,
  compareMetrics,
}: {
  metrics: NormalizedMetrics;
  compareMetrics?: NormalizedMetrics;
}) {
  const axes = [
    { key: 'feedbackRating' as const, label: 'Feedback' },
    { key: 'lessonCompletionRate' as const, label: 'Completion' },
    { key: 'licenceSuccessRate' as const, label: 'Licence' },
    { key: 'skillImprovement' as const, label: 'Skills' },
    { key: 'learnerEngagement' as const, label: 'Engagement' },
    { key: 'instructorReliability' as const, label: 'Reliability' },
  ];

  const cx = 130;
  const cy = 120;
  const radius = 80;

  const toPoint = (idx: number, val: number | null) => {
    const angle = (Math.PI * 2 * idx) / axes.length - Math.PI / 2;
    const r = ((val ?? 0) / 100) * radius;
    return `${cx + r * Math.cos(angle)},${cy + r * Math.sin(angle)}`;
  };

  const polygonPoints = axes
    .map((a, idx) => toPoint(idx, metrics[a.key]))
    .join(' ');

  const comparePoints = compareMetrics
    ? axes.map((a, idx) => toPoint(idx, compareMetrics[a.key])).join(' ')
    : null;

  return (
    <svg viewBox="0 0 260 240" className="h-56 w-full">
      {[25, 50, 75, 100].map((ring) => (
        <polygon
          key={ring}
          points={axes.map((_, idx) => toPoint(idx, ring)).join(' ')}
          fill="none"
          stroke="#DFB6B2"
          strokeOpacity="0.6"
          strokeWidth="1"
        />
      ))}
      {axes.map((a, idx) => {
        const angle = (Math.PI * 2 * idx) / axes.length - Math.PI / 2;
        const lx = cx + (radius + 20) * Math.cos(angle);
        const ly = cy + (radius + 16) * Math.sin(angle);
        return (
          <g key={a.key}>
            <line
              x1={cx}
              y1={cy}
              x2={cx + radius * Math.cos(angle)}
              y2={cy + radius * Math.sin(angle)}
              stroke="#DFB6B2"
              strokeWidth="1"
            />
            <text
              x={lx}
              y={ly}
              textAnchor="middle"
              dominantBaseline="middle"
              className="fill-[#190019] text-[10px] font-medium"
            >
              {a.label}
            </text>
          </g>
        );
      })}
      {comparePoints && (
        <polygon
          points={comparePoints}
          fill="#854F6C"
          fillOpacity="0.18"
          stroke="#854F6C"
          strokeWidth="1.5"
          strokeDasharray="3 3"
        />
      )}
      <polygon
        points={polygonPoints}
        fill="#2B124C"
        fillOpacity="0.24"
        stroke="#2B124C"
        strokeWidth="2"
      />
    </svg>
  );
}

export default function FirstGearIntelligence() {
  const { user } = useAuth();
  const isAdmin = user?.role === ROLES.ADMIN;

  const [activeModule, setActiveModule] = useState<
    'employee' | 'learner' | 'fleet' | 'financial'
  >('employee');
  const [data, setData] = useState<AnalyticsPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Filters
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('all');
  const [sortBy, setSortBy] = useState<
    'rank' | 'score' | 'completion' | 'feedback' | 'lessons' | 'name'
  >('rank');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [page, setPage] = useState(1);

  // Configurable weights (Admin)
  const [showWeights, setShowWeights] = useState(false);
  const [weights, setWeights] = useState({
    wFeedback: 0.28,
    wCompletion: 0.24,
    wLicence: 0.2,
    wSkill: 0.14,
    wEngagement: 0.08,
    wReliability: 0.06,
  });

  const [selectedInstructor, setSelectedInstructor] =
    useState<InstructorPerformance | null>(null);
  const [isProfileModalOpen, setIsProfileModalOpen] = useState(false);
  const [compareId, setCompareId] = useState<string>('');

  const fetchAnalytics = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = (await firstgearApi.analytics.employeePerformance({
        fromDate,
        toDate,
        category,
        search,
        sortBy,
        sortDir,
        page,
        limit: 10,
        ...(isAdmin ? weights : {}),
      })) as AnalyticsPayload;
      setData(res);
      if (res.leaderboard.length > 0 && !selectedInstructor) {
        setSelectedInstructor(res.leaderboard[0]);
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to load FirstGear Intelligence analytics.'
      );
    } finally {
      setLoading(false);
    }
  }, [fromDate, toDate, category, search, sortBy, sortDir, page, isAdmin, weights]);

  useEffect(() => {
    void fetchAnalytics();
  }, [fetchAnalytics]);

  const handleExportCsv = async () => {
    const token = getAuthToken();
    const url = firstgearApi.analytics.exportCsvUrl({
      fromDate,
      toDate,
      category,
      search,
      sortBy,
      sortDir,
    });
    try {
      const res = await fetch(url, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok) throw new Error('Failed to export CSV report.');
      const blob = await res.blob();
      const dlUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = dlUrl;
      a.download = 'firstgear-intelligence-report.csv';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(dlUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Export failed.');
    }
  };

  const activeDetail = useMemo(
    () =>
      selectedInstructor ||
      (data && data.leaderboard.length > 0 ? data.leaderboard[0] : null),
    [selectedInstructor, data]
  );

  const compareInstructor = useMemo(
    () =>
      data?.leaderboard.find((i) => i.instructorId === compareId) || undefined,
    [data, compareId]
  );

  const maxFeedbackCount = useMemo(
    () =>
      Math.max(1, ...(data?.feedbackDistribution.map((d) => d.count) || [1])),
    [data]
  );

  return (
    <div className="mx-auto max-w-7xl space-y-6 rounded-2xl bg-[#FFFDFB] p-4 text-[#190019] sm:p-6">
      {/* Header */}
      <div className="flex flex-col gap-4 border-b border-[#DFB6B2]/60 pb-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full border border-[#DFB6B2] bg-[#FBE4D8] px-3 py-1 text-xs font-semibold text-[#2B124C]">
            <Sparkles className="h-3.5 w-3.5" />
            <span>FirstGear Intelligence</span>
          </div>
          <h1 className="mt-2 text-2xl font-bold tracking-tight text-[#190019]">
            {isAdmin
              ? 'Employee Performance Analytics'
              : 'My Performance Intelligence'}
          </h1>
          <p className="mt-1 text-sm text-[#522B5B]">
            {isAdmin
              ? 'Live PostgreSQL-backed instructor scoring, weighted rankings, trend diagnostics, and actionable coaching insights.'
              : 'Your personal teaching performance, lesson completion trends, and learner feedback metrics.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isAdmin && (
            <>
              <button
                type="button"
                onClick={() => setShowWeights((v) => !v)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#DFB6B2] bg-white px-3.5 py-2 text-xs font-semibold text-[#2B124C] hover:bg-[#FBE4D8]/60 cursor-pointer"
              >
                <Sliders className="h-3.5 w-3.5" />
                <span>Weights</span>
              </button>
              <button
                type="button"
                onClick={() => void handleExportCsv()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#DFB6B2] bg-white px-3.5 py-2 text-xs font-semibold text-[#2B124C] hover:bg-[#FBE4D8]/60 cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Export CSV</span>
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#2B124C] px-4 py-2 text-xs font-semibold text-white hover:bg-[#522B5B] cursor-pointer"
              >
                <Printer className="h-3.5 w-3.5" />
                <span>Print / PDF</span>
              </button>
            </>
          )}
          <button
            type="button"
            onClick={() => void fetchAnalytics()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#DFB6B2] bg-[#FBE4D8]/60 px-3 py-2 text-xs font-semibold text-[#190019] hover:bg-[#FBE4D8] cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Modular Analytics Switcher */}
      <div className="flex flex-wrap gap-2">
        {[
          { key: 'employee' as const, label: 'Employee Performance', active: true },
          { key: 'learner' as const, label: 'Learner Analytics (Modular)', active: false },
          { key: 'fleet' as const, label: 'Fleet Analytics (Modular)', active: false },
          { key: 'financial' as const, label: 'Financial Analytics (Modular)', active: false },
        ].map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setActiveModule(tab.key)}
            className={`rounded-xl border px-3.5 py-1.5 text-xs font-semibold transition cursor-pointer ${
              activeModule === tab.key
                ? 'border-[#2B124C] bg-[#2B124C] text-white'
                : 'border-[#DFB6B2] bg-white text-[#522B5B] hover:bg-[#FBE4D8]/50'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {activeModule !== 'employee' ? (
        <div className="rounded-2xl border border-[#DFB6B2] bg-[#FBE4D8]/40 p-8 text-center">
          <BarChart3 className="mx-auto h-10 w-10 text-[#522B5B]" />
          <h2 className="mt-3 text-lg font-bold text-[#190019]">
            Modular Analytics Slot Ready
          </h2>
          <p className="mx-auto mt-1 max-w-lg text-sm text-[#522B5B]">
            FirstGear Intelligence is architected for modular expansion. Employee Performance Analytics is active on live PostgreSQL data; this module can be plugged in without refactoring the shell.
          </p>
        </div>
      ) : (
        <>
          {/* Filters */}
          <div className="rounded-2xl border border-[#DFB6B2]/70 bg-white p-4 shadow-sm">
            <div className="grid grid-cols-1 gap-3 md:grid-cols-6">
              <div className="relative md:col-span-2">
                <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#854F6C]" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setPage(1);
                  }}
                  placeholder="Search instructor or course..."
                  className="w-full rounded-xl border border-[#DFB6B2] bg-[#FFFDFB] py-2 pl-9 pr-3 text-xs text-[#190019] focus:border-[#2B124C] focus:outline-none"
                />
              </div>
              <div>
                <input
                  type="date"
                  value={fromDate}
                  onChange={(e) => {
                    setFromDate(e.target.value);
                    setPage(1);
                  }}
                  aria-label="From Date"
                  className="w-full rounded-xl border border-[#DFB6B2] bg-[#FFFDFB] px-3 py-2 text-xs text-[#190019] focus:border-[#2B124C] focus:outline-none"
                />
              </div>
              <div>
                <input
                  type="date"
                  value={toDate}
                  onChange={(e) => {
                    setToDate(e.target.value);
                    setPage(1);
                  }}
                  aria-label="To Date"
                  className="w-full rounded-xl border border-[#DFB6B2] bg-[#FFFDFB] px-3 py-2 text-xs text-[#190019] focus:border-[#2B124C] focus:outline-none"
                />
              </div>
              <div>
                <select
                  value={category}
                  onChange={(e) => {
                    setCategory(e.target.value);
                    setPage(1);
                  }}
                  className="w-full rounded-xl border border-[#DFB6B2] bg-[#FFFDFB] px-3 py-2 text-xs text-[#190019] focus:border-[#2B124C] focus:outline-none"
                >
                  <option value="all">All Categories</option>
                  <option value="Exemplary">Exemplary</option>
                  <option value="Strong">Strong</option>
                  <option value="Developing">Developing</option>
                  <option value="Needs Support">Needs Support</option>
                  <option value="Insufficient Data">Insufficient Data</option>
                </select>
              </div>
              <div className="flex gap-2">
                <select
                  value={`${sortBy}:${sortDir}`}
                  onChange={(e) => {
                    const [by, dir] = e.target.value.split(':') as [
                      typeof sortBy,
                      typeof sortDir,
                    ];
                    setSortBy(by);
                    setSortDir(dir);
                  }}
                  className="w-full rounded-xl border border-[#DFB6B2] bg-[#FFFDFB] px-3 py-2 text-xs text-[#190019] focus:border-[#2B124C] focus:outline-none"
                >
                  <option value="rank:asc">Sort: Rank</option>
                  <option value="score:desc">Sort: Score (High)</option>
                  <option value="completion:desc">Sort: Completion</option>
                  <option value="feedback:desc">Sort: Feedback</option>
                  <option value="lessons:desc">Sort: Lessons</option>
                  <option value="name:asc">Sort: Name</option>
                </select>
              </div>
            </div>

            {showWeights && isAdmin && (
              <div className="mt-4 border-t border-[#DFB6B2]/50 pt-4">
                <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-[#2B124C]">
                  <Filter className="h-3.5 w-3.5" />
                  <span>Configurable Scoring Weights (auto-normalized across available metrics)</span>
                </p>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
                  {[
                    { key: 'wFeedback' as const, label: 'Feedback' },
                    { key: 'wCompletion' as const, label: 'Completion' },
                    { key: 'wLicence' as const, label: 'Licence Pass' },
                    { key: 'wSkill' as const, label: 'Skills' },
                    { key: 'wEngagement' as const, label: 'Engagement' },
                    { key: 'wReliability' as const, label: 'Reliability' },
                  ].map((w) => (
                    <label key={w.key} className="block text-[11px] text-[#522B5B]">
                      <span>
                        {w.label}: {Math.round(weights[w.key] * 100)}%
                      </span>
                      <input
                        type="range"
                        min={0}
                        max={0.5}
                        step={0.02}
                        value={weights[w.key]}
                        onChange={(e) =>
                          setWeights((prev) => ({
                            ...prev,
                            [w.key]: Number(e.target.value),
                          }))
                        }
                        className="mt-1 w-full accent-[#2B124C]"
                      />
                    </label>
                  ))}
                </div>
              </div>
            )}
          </div>

          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-900">
              {error}
            </div>
          )}

          {/* KPI Cards */}
          {data && (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
              <div className="rounded-2xl border border-[#DFB6B2]/70 bg-white p-4 shadow-sm">
                <p className="text-xs font-medium text-[#522B5B]">Instructors</p>
                <p className="mt-2 text-2xl font-bold text-[#190019]">
                  {data.kpis.totalInstructors}
                </p>
                <p className="mt-1 flex items-center gap-1 text-[11px] text-[#854F6C]">
                  <Users className="h-3 w-3" /> In scope
                </p>
              </div>

              <div className="rounded-2xl border border-[#DFB6B2]/70 bg-[#FBE4D8]/50 p-4 shadow-sm">
                <p className="text-xs font-medium text-[#522B5B]">Avg Score</p>
                <p className="mt-2 text-2xl font-bold text-[#190019]">
                  {data.kpis.averagePerformanceScore !== null
                    ? `${data.kpis.averagePerformanceScore}/100`
                    : 'N/A'}
                </p>
                <p className="mt-1 flex items-center gap-1 text-[11px] text-[#2B124C]">
                  <TrendingUp className="h-3 w-3" /> Confidence-weighted
                </p>
              </div>

              <div className="rounded-2xl border border-[#DFB6B2]/70 bg-white p-4 shadow-sm">
                <p className="text-xs font-medium text-[#522B5B]">Top Performer</p>
                <p className="mt-2 truncate text-base font-bold text-[#190019]">
                  {data.kpis.highestPerformingInstructor?.name || 'N/A'}
                </p>
                <p className="mt-1 flex items-center gap-1 text-[11px] text-[#854F6C]">
                  <Award className="h-3 w-3" />
                  {data.kpis.highestPerformingInstructor
                    ? `${data.kpis.highestPerformingInstructor.score}/100`
                    : 'No scored lessons'}
                </p>
              </div>

              <div className="rounded-2xl border border-[#DFB6B2]/70 bg-white p-4 shadow-sm">
                <p className="text-xs font-medium text-[#522B5B]">Completion Rate</p>
                <p className="mt-2 text-2xl font-bold text-[#190019]">
                  {data.kpis.overallLessonCompletionRate !== null
                    ? `${data.kpis.overallLessonCompletionRate}%`
                    : 'N/A'}
                </p>
                <p className="mt-1 text-[11px] text-[#854F6C]">
                  Excludes cancelled
                </p>
              </div>

              <div className="rounded-2xl border border-[#DFB6B2]/70 bg-white p-4 shadow-sm">
                <p className="text-xs font-medium text-[#522B5B]">Avg Feedback</p>
                <p className="mt-2 text-2xl font-bold text-[#190019]">
                  {data.kpis.averageFeedbackRating !== null
                    ? `${data.kpis.averageFeedbackRating}/5`
                    : 'N/A'}
                </p>
                <p className="mt-1 flex items-center gap-1 text-[11px] text-[#854F6C]">
                  <Star className="h-3 w-3" /> Learner reviews
                </p>
              </div>

              <div className="rounded-2xl border border-[#DFB6B2]/70 bg-white p-4 shadow-sm">
                <p className="text-xs font-medium text-[#522B5B]">Licence Pass Rate</p>
                <p className="mt-2 text-2xl font-bold text-[#190019]">
                  {data.kpis.licenceSuccessRate !== null
                    ? `${data.kpis.licenceSuccessRate}%`
                    : 'N/A'}
                </p>
                <p className="mt-1 text-[11px] text-[#854F6C]">
                  Recorded test results
                </p>
              </div>
            </div>
          )}

          {/* Leaderboard + Visualizations */}
          {data && (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
              {/* Leaderboard */}
              <div className="rounded-2xl border border-[#DFB6B2]/70 bg-white p-5 shadow-sm lg:col-span-2">
                <div className="mb-4 flex items-center justify-between">
                  <div>
                    <h2 className="text-base font-bold text-[#190019]">
                      {isAdmin ? 'Instructor Leaderboard' : 'My Performance Summary'}
                    </h2>
                    <p className="text-xs text-[#522B5B]">
                      Normalized 0–100 score with sample-size fairness adjustment. Click any row for breakdown.
                    </p>
                  </div>
                  <span className="text-xs font-medium text-[#854F6C]">
                    {data.pagination.total} instructor(s)
                  </span>
                </div>

                {data.leaderboard.length === 0 ? (
                  <p className="py-8 text-center text-sm text-[#522B5B]">
                    No instructor performance records match the current filters.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-[#DFB6B2]/60 bg-[#FBE4D8]/40 text-[#522B5B]">
                          <th className="px-3 py-2.5 font-semibold">Rank</th>
                          <th className="px-3 py-2.5 font-semibold">Instructor</th>
                          <th className="px-3 py-2.5 font-semibold">Score</th>
                          <th className="px-3 py-2.5 font-semibold">Category</th>
                          <th className="px-3 py-2.5 font-semibold">Completion</th>
                          <th className="px-3 py-2.5 font-semibold">Feedback</th>
                          <th className="px-3 py-2.5 font-semibold">Confidence</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#DFB6B2]/30">
                        {data.leaderboard.map((ins) => (
                          <tr
                            key={ins.instructorId}
                            onClick={() => setSelectedInstructor(ins)}
                            className={`cursor-pointer transition hover:bg-[#FBE4D8]/40 ${
                              activeDetail?.instructorId === ins.instructorId
                                ? 'bg-[#FBE4D8]/60'
                                : ''
                            }`}
                          >
                            <td className="px-3 py-3 font-bold text-[#2B124C]">
                              {ins.rank ? `#${ins.rank}` : '—'}
                            </td>
                            <td className="px-3 py-3">
                              <p className="font-semibold text-[#190019]">
                                {ins.name}
                              </p>
                              <p className="text-[11px] text-[#854F6C]">
                                {ins.courses.join(', ') || 'General'} · {ins.sampleSize} obs
                              </p>
                            </td>
                            <td className="px-3 py-3 font-bold text-[#190019]">
                              {ins.performanceScore !== null
                                ? `${ins.performanceScore}`
                                : 'N/A'}
                            </td>
                            <td className="px-3 py-3">
                              <span
                                className={`inline-block rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                                  CATEGORY_BADGE[ins.category]
                                }`}
                              >
                                {ins.category}
                              </span>
                            </td>
                            <td className="px-3 py-3 text-[#190019]">
                              {ins.lessonCompletionRate !== null
                                ? `${ins.lessonCompletionRate}%`
                                : 'N/A'}
                            </td>
                            <td className="px-3 py-3 text-[#190019]">
                              {ins.avgFeedbackRating !== null
                                ? `${ins.avgFeedbackRating}/5`
                                : 'N/A'}
                            </td>
                            <td className="px-3 py-3">
                              <span className="rounded-md bg-[#FBE4D8] px-2 py-0.5 text-[11px] font-medium text-[#2B124C]">
                                {ins.confidence}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                {data.pagination.totalPages > 1 && (
                  <div className="mt-4 flex items-center justify-between border-t border-[#DFB6B2]/40 pt-3 text-xs">
                    <span className="text-[#522B5B]">
                      Page {data.pagination.page} of {data.pagination.totalPages}
                    </span>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        disabled={page <= 1}
                        onClick={() => setPage((p) => Math.max(1, p - 1))}
                        className="rounded-lg border border-[#DFB6B2] px-3 py-1 disabled:opacity-40 cursor-pointer"
                      >
                        Previous
                      </button>
                      <button
                        type="button"
                        disabled={page >= data.pagination.totalPages}
                        onClick={() => setPage((p) => p + 1)}
                        className="rounded-lg border border-[#DFB6B2] px-3 py-1 disabled:opacity-40 cursor-pointer"
                      >
                        Next
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Radar Comparison */}
              <div className="rounded-2xl border border-[#DFB6B2]/70 bg-white p-5 shadow-sm">
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-bold text-[#190019]">
                    Metric Breakdown
                  </h2>
                  {isAdmin && data.leaderboard.length > 1 && (
                    <select
                      value={compareId}
                      onChange={(e) => setCompareId(e.target.value)}
                      className="rounded-lg border border-[#DFB6B2] bg-[#FFFDFB] px-2 py-1 text-[11px] text-[#2B124C]"
                    >
                      <option value="">Compare with...</option>
                      {data.leaderboard
                        .filter((i) => i.instructorId !== activeDetail?.instructorId)
                        .map((i) => (
                          <option key={i.instructorId} value={i.instructorId}>
                            {i.name}
                          </option>
                        ))}
                    </select>
                  )}
                </div>
                {activeDetail ? (
                  <>
                    <p className="mt-1 text-xs font-medium text-[#854F6C]">
                      {activeDetail.name}{' '}
                      {compareInstructor ? `vs ${compareInstructor.name}` : ''}
                    </p>
                    <RadarChartSvg
                      metrics={activeDetail.metrics}
                      compareMetrics={compareInstructor?.metrics}
                    />
                    <div className="mt-2 space-y-1.5 text-xs">
                      <p className="font-semibold text-[#2B124C]">Strengths</p>
                      {activeDetail.strengths.length > 0 ? (
                        <ul className="space-y-1 text-[#190019]">
                          {activeDetail.strengths.map((s) => (
                            <li key={s} className="flex items-center gap-1.5">
                              <CheckCircle2 className="h-3.5 w-3.5 text-[#522B5B]" />
                              <span>{s}</span>
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p className="text-[#854F6C]">No ≥80% metrics yet.</p>
                      )}
                      <button
                        type="button"
                        onClick={() => setIsProfileModalOpen(true)}
                        className="mt-3 w-full rounded-xl border border-[#DFB6B2] bg-[#FBE4D8]/60 px-3 py-1.5 text-xs font-semibold text-[#2B124C] hover:bg-[#FBE4D8] cursor-pointer"
                      >
                        View Detailed Profile
                      </button>
                    </div>
                  </>
                ) : (
                  <p className="py-12 text-center text-xs text-[#854F6C]">
                    Select an instructor to view metrics.
                  </p>
                )}
              </div>
            </div>
          )}

          {/* Trends + Feedback Distribution + Insights */}
          {data && (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
              {/* Completion Trend */}
              <div className="rounded-2xl border border-[#DFB6B2]/70 bg-white p-5 shadow-sm">
                <h2 className="text-base font-bold text-[#190019]">
                  Lesson Completion Trend
                </h2>
                <p className="mt-0.5 text-xs text-[#522B5B]">
                  Monthly completed vs scheduled lessons
                </p>
                <div className="mt-4 space-y-3">
                  {data.trends.length === 0 ? (
                    <p className="py-6 text-center text-xs text-[#854F6C]">
                      No lesson bookings recorded in this period.
                    </p>
                  ) : (
                    data.trends.map((t) => (
                      <div key={t.period}>
                        <div className="flex justify-between text-xs">
                          <span className="font-medium text-[#190019]">
                            {t.period}
                          </span>
                          <span className="text-[#522B5B]">
                            {t.completedLessons}/{t.totalScheduled} (
                            {t.completionRate ?? 0}%)
                          </span>
                        </div>
                        <div className="mt-1 h-2.5 w-full overflow-hidden rounded-full bg-[#FBE4D8]">
                          <div
                            className="h-full rounded-full bg-[#2B124C]"
                            style={{ width: `${t.completionRate ?? 0}%` }}
                          />
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>

              {/* Feedback Distribution */}
              <div className="rounded-2xl border border-[#DFB6B2]/70 bg-white p-5 shadow-sm">
                <h2 className="text-base font-bold text-[#190019]">
                  Learner Feedback Distribution
                </h2>
                <p className="mt-0.5 text-xs text-[#522B5B]">
                  Ratings from recorded lessons & learner feedback
                </p>
                <div className="mt-4 space-y-2.5">
                  {[...data.feedbackDistribution].reverse().map((item) => (
                    <div key={item.rating} className="flex items-center gap-3 text-xs">
                      <span className="w-10 font-semibold text-[#2B124C]">
                        {item.rating} ★
                      </span>
                      <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-[#FBE4D8]">
                        <div
                          className="h-full rounded-full bg-[#854F6C]"
                          style={{
                            width: `${(item.count / maxFeedbackCount) * 100}%`,
                          }}
                        />
                      </div>
                      <span className="w-6 text-right font-medium text-[#190019]">
                        {item.count}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Intelligent Insights */}
              <div className="rounded-2xl border border-[#DFB6B2]/70 bg-[#FBE4D8]/40 p-5 shadow-sm">
                <div className="flex items-center gap-2">
                  <Lightbulb className="h-4 w-4 text-[#2B124C]" />
                  <h2 className="text-base font-bold text-[#190019]">
                    Intelligent Insights
                  </h2>
                </div>
                <p className="mt-0.5 text-xs text-[#522B5B]">
                  Data-backed recommendations (requires sufficient sample size)
                </p>
                <div className="mt-4 space-y-3">
                  {data.insights.length === 0 ? (
                    <p className="rounded-xl border border-[#DFB6B2] bg-white p-3 text-xs text-[#522B5B]">
                      Not enough completed lessons, feedback, or test records yet to generate reliable recommendations.
                    </p>
                  ) : (
                    data.insights.map((ins) => (
                      <div
                        key={ins.id}
                        className="rounded-xl border border-[#DFB6B2] bg-white p-3 text-xs"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <span className="flex items-center gap-1.5 font-bold text-[#190019]">
                            {ins.severity === 'warning' ? (
                              <AlertTriangle className="h-3.5 w-3.5 text-[#854F6C]" />
                            ) : (
                              <Sparkles className="h-3.5 w-3.5 text-[#2B124C]" />
                            )}
                            {ins.title}
                          </span>
                          {ins.metricValue && (
                            <span className="shrink-0 rounded-md bg-[#FBE4D8] px-2 py-0.5 text-[10px] font-bold text-[#2B124C]">
                              {ins.metricValue}
                            </span>
                          )}
                        </div>
                        <p className="mt-1 text-[#522B5B]">{ins.description}</p>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          )}
        </>
      )}

      {/* Instructor Detail Modal */}
      <Modal
        isOpen={isProfileModalOpen && Boolean(activeDetail)}
        onClose={() => setIsProfileModalOpen(false)}
        title={activeDetail ? `${activeDetail.name} — Performance Profile` : 'Instructor Profile'}
      >
        {activeDetail && (
          <div className="space-y-4 text-xs text-[#190019]">
            <div className="grid grid-cols-2 gap-3 rounded-xl bg-[#FBE4D8]/50 p-3 sm:grid-cols-4">
              <div>
                <p className="text-[#522B5B]">Rank</p>
                <p className="text-base font-bold text-[#2B124C]">
                  {activeDetail.rank ? `#${activeDetail.rank}` : '—'}
                </p>
              </div>
              <div>
                <p className="text-[#522B5B]">Score</p>
                <p className="text-base font-bold">
                  {activeDetail.performanceScore !== null
                    ? `${activeDetail.performanceScore}/100`
                    : 'N/A'}
                </p>
              </div>
              <div>
                <p className="text-[#522B5B]">Learners</p>
                <p className="text-base font-bold">{activeDetail.assignedLearnersCount}</p>
              </div>
              <div>
                <p className="text-[#522B5B]">Completed</p>
                <p className="text-base font-bold">{activeDetail.completedBookings}</p>
              </div>
            </div>
            <div>
              <p className="font-semibold text-[#2B124C]">Areas for Improvement</p>
              {activeDetail.improvements.length > 0 ? (
                <ul className="mt-1 list-disc space-y-1 pl-4 text-[#522B5B]">
                  {activeDetail.improvements.map((imp) => (
                    <li key={imp}>{imp}</li>
                  ))}
                </ul>
              ) : (
                <p className="mt-1 text-[#854F6C]">No metrics below 65%.</p>
              )}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
