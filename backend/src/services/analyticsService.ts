import { query } from '../config/database';
import {
  DEFAULT_SCORING_WEIGHTS,
  generateInsights,
  rankInstructors,
  scoreInstructor,
  type AnalyticsInsight,
  type InstructorPerformanceResult,
  type RawInstructorMetrics,
  type ScoringWeights,
} from '../analytics/scoringEngine';

export interface EmployeeAnalyticsFilter {
  fromDate?: string;
  toDate?: string;
  instructorId?: string;
  category?: string;
  search?: string;
  sortBy?: 'rank' | 'score' | 'completion' | 'feedback' | 'lessons' | 'name';
  sortDir?: 'asc' | 'desc';
  page?: number;
  limit?: number;
  weights?: Partial<ScoringWeights>;
}

export interface AnalyticsTrendPoint {
  period: string;
  completedLessons: number;
  totalScheduled: number;
  completionRate: number | null;
  avgFeedback: number | null;
}

export interface FeedbackDistributionItem {
  rating: number;
  count: number;
}

export interface EmployeePerformanceResponse {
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
  leaderboard: InstructorPerformanceResult[];
  pagination: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
  trends: AnalyticsTrendPoint[];
  feedbackDistribution: FeedbackDistributionItem[];
  insights: AnalyticsInsight[];
  weightsUsed: ScoringWeights;
  generatedAt: string;
}

interface CacheEntry {
  expiresAt: number;
  data: EmployeePerformanceResponse;
}

const CACHE_TTL_MS = 15_000;
const cache = new Map<string, CacheEntry>();

export function clearAnalyticsCache(): void {
  cache.clear();
}

function buildWeights(partial?: Partial<ScoringWeights>): ScoringWeights {
  if (!partial) return DEFAULT_SCORING_WEIGHTS;
  return {
    feedbackRating: partial.feedbackRating ?? DEFAULT_SCORING_WEIGHTS.feedbackRating,
    lessonCompletionRate:
      partial.lessonCompletionRate ?? DEFAULT_SCORING_WEIGHTS.lessonCompletionRate,
    licenceSuccessRate:
      partial.licenceSuccessRate ?? DEFAULT_SCORING_WEIGHTS.licenceSuccessRate,
    skillImprovement: partial.skillImprovement ?? DEFAULT_SCORING_WEIGHTS.skillImprovement,
    learnerEngagement:
      partial.learnerEngagement ?? DEFAULT_SCORING_WEIGHTS.learnerEngagement,
    instructorReliability:
      partial.instructorReliability ?? DEFAULT_SCORING_WEIGHTS.instructorReliability,
  };
}

export async function resolveInstructorIdForUser(
  userId: string,
  email: string
): Promise<string | null> {
  const res = await query<{ id: string }>(
    `SELECT id FROM instructors WHERE user_id = $1 OR LOWER(email) = LOWER($2) LIMIT 1`,
    [userId, email]
  );
  return res.rows[0]?.id ?? null;
}

export async function getEmployeePerformanceAnalytics(
  filter: EmployeeAnalyticsFilter,
  scopeInstructorId?: string
): Promise<EmployeePerformanceResponse> {
  const weights = buildWeights(filter.weights);
  const targetInstructorId = scopeInstructorId || filter.instructorId || null;

  const cacheKey = JSON.stringify({ filter, targetInstructorId, weights });
  const cached = cache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.data;
  }

  const fromDate = filter.fromDate || null;
  const toDate = filter.toDate || null;

  // Single aggregated query avoiding N+1 lookups
  const aggRes = await query<{
    instructor_id: string;
    name: string;
    email: string;
    status: string;
    courses: string[];
    total_bookings: number;
    completed_bookings: number;
    cancelled_bookings: number;
    assigned_learners_count: number;
    feedback_count: number;
    avg_feedback_rating: string | null;
    test_attempts_count: number;
    test_passed_count: number;
    avg_skill_score: string | null;
    attendance_total: number;
    attendance_present: number;
  }>(
    `WITH booking_agg AS (
       SELECT b.instructor_id,
              COUNT(*)::int AS total_bookings,
              COUNT(*) FILTER (WHERE b.status = 'Completed')::int AS completed_bookings,
              COUNT(*) FILTER (WHERE b.status = 'Cancelled')::int AS cancelled_bookings
       FROM bookings b
       WHERE ($1::date IS NULL OR b.booking_date >= $1::date)
         AND ($2::date IS NULL OR b.booking_date <= $2::date)
       GROUP BY b.instructor_id
     ),
     learner_agg AS (
       SELECT primary_instructor_id AS instructor_id,
              COUNT(*)::int AS assigned_learners_count
       FROM learners
       WHERE primary_instructor_id IS NOT NULL
       GROUP BY primary_instructor_id
     ),
     feedback_combined AS (
       SELECT lr.instructor_id, lr.rating::numeric AS rating, lr.created_at
       FROM lesson_records lr
       WHERE ($1::date IS NULL OR lr.created_at::date >= $1::date)
         AND ($2::date IS NULL OR lr.created_at::date <= $2::date)
       UNION ALL
       SELECT lf.instructor_id, lf.rating::numeric AS rating, lf.created_at
       FROM learner_feedback lf
       WHERE ($1::date IS NULL OR lf.created_at::date >= $1::date)
         AND ($2::date IS NULL OR lf.created_at::date <= $2::date)
     ),
     feedback_agg AS (
       SELECT instructor_id,
              COUNT(*)::int AS feedback_count,
              AVG(rating) AS avg_feedback_rating
       FROM feedback_combined
       GROUP BY instructor_id
     ),
     skill_agg AS (
       SELECT lr.instructor_id,
              AVG(val.value::numeric) AS avg_skill_score
       FROM lesson_records lr,
            LATERAL jsonb_each_text(lr.skill_scores) AS val(key, value)
       WHERE ($1::date IS NULL OR lr.created_at::date >= $1::date)
         AND ($2::date IS NULL OR lr.created_at::date <= $2::date)
         AND val.value ~ '^[0-9]+(\\.[0-9]+)?$'
       GROUP BY lr.instructor_id
     ),
     licence_agg AS (
       SELECT b_ins.instructor_id,
              COUNT(*) FILTER (WHERE lic.test_result IN ('Passed', 'Failed'))::int AS test_attempts_count,
              COUNT(*) FILTER (WHERE lic.test_result = 'Passed')::int AS test_passed_count
       FROM licence_records lic
       JOIN (
         SELECT DISTINCT learner_id, instructor_id FROM bookings
       ) b_ins ON b_ins.learner_id = lic.learner_id
       WHERE ($1::date IS NULL OR lic.test_date >= $1::date)
         AND ($2::date IS NULL OR lic.test_date <= $2::date)
       GROUP BY b_ins.instructor_id
     ),
     attendance_agg AS (
       SELECT a.instructor_id,
              COUNT(*)::int AS attendance_total,
              COUNT(*) FILTER (WHERE a.status IN ('PRESENT', 'LATE'))::int AS attendance_present
       FROM attendance_records a
       WHERE a.attendance_scope = 'LEARNER'
         AND a.instructor_id IS NOT NULL
         AND ($1::date IS NULL OR a.attendance_date >= $1::date)
         AND ($2::date IS NULL OR a.attendance_date <= $2::date)
       GROUP BY a.instructor_id
     )
     SELECT i.id AS instructor_id,
            i.name,
            i.email,
            i.status,
            i.courses,
            COALESCE(ba.total_bookings, 0)::int AS total_bookings,
            COALESCE(ba.completed_bookings, 0)::int AS completed_bookings,
            COALESCE(ba.cancelled_bookings, 0)::int AS cancelled_bookings,
            COALESCE(la.assigned_learners_count, 0)::int AS assigned_learners_count,
            COALESCE(fa.feedback_count, 0)::int AS feedback_count,
            fa.avg_feedback_rating::text,
            COALESCE(lica.test_attempts_count, 0)::int AS test_attempts_count,
            COALESCE(lica.test_passed_count, 0)::int AS test_passed_count,
            sa.avg_skill_score::text,
            COALESCE(aa.attendance_total, 0)::int AS attendance_total,
            COALESCE(aa.attendance_present, 0)::int AS attendance_present
     FROM instructors i
     LEFT JOIN booking_agg ba ON ba.instructor_id = i.id
     LEFT JOIN learner_agg la ON la.instructor_id = i.id
     LEFT JOIN feedback_agg fa ON fa.instructor_id = i.id
     LEFT JOIN skill_agg sa ON sa.instructor_id = i.id
     LEFT JOIN licence_agg lica ON lica.instructor_id = i.id
     LEFT JOIN attendance_agg aa ON aa.instructor_id = i.id
     WHERE ($3::uuid IS NULL OR i.id = $3::uuid)
     ORDER BY i.name ASC`,
    [fromDate, toDate, targetInstructorId]
  );

  const rawMap = new Map<string, RawInstructorMetrics>();
  const scoredList: InstructorPerformanceResult[] = aggRes.rows.map((r) => {
    const raw: RawInstructorMetrics = {
      instructorId: r.instructor_id,
      name: r.name,
      email: r.email,
      status: r.status,
      courses: Array.isArray(r.courses) ? r.courses : [],
      totalBookings: r.total_bookings,
      completedBookings: r.completed_bookings,
      cancelledBookings: r.cancelled_bookings,
      assignedLearnersCount: r.assigned_learners_count,
      feedbackCount: r.feedback_count,
      avgFeedbackRating:
        r.avg_feedback_rating !== null ? Number(r.avg_feedback_rating) : null,
      testAttemptsCount: r.test_attempts_count,
      testPassedCount: r.test_passed_count,
      avgSkillScore: r.avg_skill_score !== null ? Number(r.avg_skill_score) : null,
      attendanceTotal: r.attendance_total,
      attendancePresent: r.attendance_present,
      recentScore: null,
      previousScore: null,
    };
    rawMap.set(raw.instructorId, raw);
    return scoreInstructor(raw, weights);
  });

  const rankedAll = rankInstructors(scoredList);

  // Organization-wide (or scoped) KPIs from actual records
  const scoredWithValues = rankedAll.filter((i) => i.performanceScore !== null);
  const averagePerformanceScore =
    scoredWithValues.length > 0
      ? Math.round(
          (scoredWithValues.reduce((s, i) => s + (i.performanceScore || 0), 0) /
            scoredWithValues.length) *
            10
        ) / 10
      : null;

  const topInstructor = scoredWithValues[0]
    ? {
        instructorId: scoredWithValues[0].instructorId,
        name: scoredWithValues[0].name,
        score: scoredWithValues[0].performanceScore as number,
      }
    : null;

  const totalNonCancelled = rankedAll.reduce(
    (s, i) => s + Math.max(0, i.totalBookings - i.cancelledBookings),
    0
  );
  const totalCompleted = rankedAll.reduce((s, i) => s + i.completedBookings, 0);
  const overallLessonCompletionRate =
    totalNonCancelled > 0
      ? Math.round((totalCompleted / totalNonCancelled) * 1000) / 10
      : null;

  const withFeedback = rankedAll.filter((i) => i.avgFeedbackRating !== null && i.feedbackCount > 0);
  const totalFeedbackWeight = withFeedback.reduce((s, i) => s + i.feedbackCount, 0);
  const averageFeedbackRating =
    totalFeedbackWeight > 0
      ? Math.round(
          (withFeedback.reduce(
            (s, i) => s + (i.avgFeedbackRating as number) * i.feedbackCount,
            0
          ) /
            totalFeedbackWeight) *
            100
        ) / 100
      : null;

  const totalTests = aggRes.rows.reduce((s, r) => s + r.test_attempts_count, 0);
  const totalPassed = aggRes.rows.reduce((s, r) => s + r.test_passed_count, 0);
  const licenceSuccessRate =
    totalTests > 0 ? Math.round((totalPassed / totalTests) * 1000) / 10 : null;

  // Trend series by month
  const trendRes = await query<{
    period: string;
    total_scheduled: number;
    completed_lessons: number;
  }>(
    `SELECT TO_CHAR(b.booking_date, 'YYYY-MM') AS period,
            COUNT(*) FILTER (WHERE b.status <> 'Cancelled')::int AS total_scheduled,
            COUNT(*) FILTER (WHERE b.status = 'Completed')::int AS completed_lessons
     FROM bookings b
     WHERE ($1::date IS NULL OR b.booking_date >= $1::date)
       AND ($2::date IS NULL OR b.booking_date <= $2::date)
       AND ($3::uuid IS NULL OR b.instructor_id = $3::uuid)
     GROUP BY TO_CHAR(b.booking_date, 'YYYY-MM')
     ORDER BY period ASC`,
    [fromDate, toDate, targetInstructorId]
  );

  const trends: AnalyticsTrendPoint[] = trendRes.rows.map((t) => ({
    period: t.period,
    completedLessons: t.completed_lessons,
    totalScheduled: t.total_scheduled,
    completionRate:
      t.total_scheduled > 0
        ? Math.round((t.completed_lessons / t.total_scheduled) * 1000) / 10
        : null,
    avgFeedback: averageFeedbackRating,
  }));

  // Feedback distribution (1..5 stars)
  const distRes = await query<{ rating: number; count: number }>(
    `SELECT rating::int AS rating, COUNT(*)::int AS count
     FROM (
       SELECT instructor_id, rating, created_at FROM lesson_records
       UNION ALL
       SELECT instructor_id, rating, created_at FROM learner_feedback
     ) f
     WHERE ($1::date IS NULL OR f.created_at::date >= $1::date)
       AND ($2::date IS NULL OR f.created_at::date <= $2::date)
       AND ($3::uuid IS NULL OR f.instructor_id = $3::uuid)
     GROUP BY rating
     ORDER BY rating ASC`,
    [fromDate, toDate, targetInstructorId]
  );
  const distMap = new Map(distRes.rows.map((r) => [r.rating, r.count]));
  const feedbackDistribution: FeedbackDistributionItem[] = [1, 2, 3, 4, 5].map(
    (rating) => ({
      rating,
      count: distMap.get(rating) ?? 0,
    })
  );

  // Filter, sort & paginate leaderboard
  let filtered = [...rankedAll];
  if (filter.category && filter.category !== 'all') {
    filtered = filtered.filter((i) => i.category === filter.category);
  }
  if (filter.search && filter.search.trim()) {
    const q = filter.search.trim().toLowerCase();
    filtered = filtered.filter(
      (i) =>
        i.name.toLowerCase().includes(q) ||
        i.email.toLowerCase().includes(q) ||
        i.courses.some((c) => c.toLowerCase().includes(q))
    );
  }

  const sortBy = filter.sortBy || 'rank';
  const sortDir = filter.sortDir || 'asc';
  filtered.sort((a, b) => {
    let cmp = 0;
    if (sortBy === 'name') cmp = a.name.localeCompare(b.name);
    else if (sortBy === 'score')
      cmp = (a.performanceScore ?? -1) - (b.performanceScore ?? -1);
    else if (sortBy === 'completion')
      cmp = (a.lessonCompletionRate ?? -1) - (b.lessonCompletionRate ?? -1);
    else if (sortBy === 'feedback')
      cmp = (a.avgFeedbackRating ?? -1) - (b.avgFeedbackRating ?? -1);
    else if (sortBy === 'lessons') cmp = a.completedBookings - b.completedBookings;
    else cmp = (a.rank ?? 9999) - (b.rank ?? 9999);
    return sortDir === 'desc' ? -cmp : cmp;
  });

  const page = Math.max(1, filter.page || 1);
  const limit = Math.max(1, Math.min(50, filter.limit || 10));
  const total = filtered.length;
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const paged = filtered.slice((page - 1) * limit, page * limit);

  const insights = generateInsights(rankedAll, rawMap);

  const response: EmployeePerformanceResponse = {
    kpis: {
      totalInstructors: rankedAll.length,
      averagePerformanceScore,
      highestPerformingInstructor: topInstructor,
      overallLessonCompletionRate,
      averageFeedbackRating,
      licenceSuccessRate,
    },
    leaderboard: paged,
    pagination: { total, page, limit, totalPages },
    trends,
    feedbackDistribution,
    insights,
    weightsUsed: weights,
    generatedAt: new Date().toISOString(),
  };

  cache.set(cacheKey, { expiresAt: Date.now() + CACHE_TTL_MS, data: response });
  return response;
}

export function formatAnalyticsCsv(data: EmployeePerformanceResponse): string {
  const headers = [
    'Rank',
    'Instructor Name',
    'Email',
    'Status',
    'Performance Score',
    'Raw Score',
    'Category',
    'Confidence',
    'Sample Size',
    'Assigned Learners',
    'Total Bookings',
    'Completed Lessons',
    'Cancelled Lessons',
    'Completion Rate (%)',
    'Avg Feedback (1-5)',
    'Licence Pass Rate (%)',
  ];

  const escapeCsv = (val: string | number | null | undefined) => {
    const str = val === null || val === undefined ? 'N/A' : String(val);
    return `"${str.replace(/"/g, '""')}"`;
  };

  const rows = data.leaderboard.map((ins) => [
    ins.rank,
    ins.name,
    ins.email,
    ins.status,
    ins.performanceScore,
    ins.rawScore,
    ins.category,
    ins.confidence,
    ins.sampleSize,
    ins.assignedLearnersCount,
    ins.totalBookings,
    ins.completedBookings,
    ins.cancelledBookings,
    ins.lessonCompletionRate,
    ins.avgFeedbackRating,
    ins.licenceSuccessRate,
  ]);

  return [headers.map(escapeCsv).join(','), ...rows.map((r) => r.map(escapeCsv).join(','))].join(
    '\n'
  );
}
