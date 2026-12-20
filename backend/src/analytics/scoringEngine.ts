export interface ScoringWeights {
  feedbackRating: number;
  lessonCompletionRate: number;
  licenceSuccessRate: number;
  skillImprovement: number;
  learnerEngagement: number;
  instructorReliability: number;
}

export const DEFAULT_SCORING_WEIGHTS: ScoringWeights = {
  feedbackRating: 0.28,
  lessonCompletionRate: 0.24,
  licenceSuccessRate: 0.20,
  skillImprovement: 0.14,
  learnerEngagement: 0.08,
  instructorReliability: 0.06,
};

export type PerformanceCategory =
  | 'Exemplary'
  | 'Strong'
  | 'Developing'
  | 'Needs Support'
  | 'Insufficient Data';

export type ConfidenceLevel = 'High' | 'Medium' | 'Low';

export interface RawInstructorMetrics {
  instructorId: string;
  name: string;
  email: string;
  status: string;
  courses: string[];
  totalBookings: number;
  completedBookings: number;
  cancelledBookings: number;
  assignedLearnersCount: number;
  feedbackCount: number;
  avgFeedbackRating: number | null; // 1..5
  testAttemptsCount: number;
  testPassedCount: number;
  avgSkillScore: number | null; // 0..100
  attendanceTotal: number;
  attendancePresent: number;
  recentScore: number | null;
  previousScore: number | null;
}

export interface NormalizedMetricBreakdown {
  feedbackRating: number | null;
  lessonCompletionRate: number | null;
  licenceSuccessRate: number | null;
  skillImprovement: number | null;
  learnerEngagement: number | null;
  instructorReliability: number | null;
}

export interface InstructorPerformanceResult {
  instructorId: string;
  name: string;
  email: string;
  status: string;
  courses: string[];
  rank: number | null;
  rawScore: number | null;
  performanceScore: number | null;
  category: PerformanceCategory;
  confidence: ConfidenceLevel;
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
  metrics: NormalizedMetricBreakdown;
  strengths: string[];
  improvements: string[];
}

export interface AnalyticsInsight {
  id: string;
  type: 'strength' | 'warning' | 'workload' | 'trend' | 'coaching';
  severity: 'positive' | 'info' | 'warning';
  title: string;
  description: string;
  instructorId?: string;
  instructorName?: string;
  metricValue?: string;
}

const CONFIDENCE_PRIOR_K = 5;
const SCHOOL_BASELINE_SCORE = 70;

function clamp0100(value: number): number {
  return Math.max(0, Math.min(100, Math.round(value * 10) / 10));
}

export function normalizeFeedbackRating(avgRating: number | null): number | null {
  if (avgRating === null || Number.isNaN(avgRating)) return null;
  // Map 1.0 - 5.0 scale to 0 - 100
  return clamp0100(((avgRating - 1) / 4) * 100);
}

export function categorizePerformance(
  score: number | null,
  confidence: ConfidenceLevel
): PerformanceCategory {
  if (score === null) return 'Insufficient Data';
  if (confidence === 'Low' && score < 55) return 'Developing';
  if (score >= 85) return 'Exemplary';
  if (score >= 72) return 'Strong';
  if (score >= 55) return 'Developing';
  return 'Needs Support';
}

export function computeConfidence(
  sampleSize: number,
  availableMetricsCount: number
): ConfidenceLevel {
  if (sampleSize >= 10 && availableMetricsCount >= 4) return 'High';
  if (sampleSize >= 3 && availableMetricsCount >= 2) return 'Medium';
  return 'Low';
}

export function scoreInstructor(
  raw: RawInstructorMetrics,
  weights: ScoringWeights = DEFAULT_SCORING_WEIGHTS
): InstructorPerformanceResult {
  const nonCancelled = Math.max(0, raw.totalBookings - raw.cancelledBookings);

  const lessonCompletionRate =
    nonCancelled > 0
      ? clamp0100((raw.completedBookings / nonCancelled) * 100)
      : null;

  const licenceSuccessRate =
    raw.testAttemptsCount > 0
      ? clamp0100((raw.testPassedCount / raw.testAttemptsCount) * 100)
      : null;

  const feedbackScore = normalizeFeedbackRating(raw.avgFeedbackRating);
  const skillImprovement =
    raw.avgSkillScore !== null ? clamp0100(raw.avgSkillScore) : null;
  const learnerEngagement =
    raw.attendanceTotal > 0
      ? clamp0100((raw.attendancePresent / raw.attendanceTotal) * 100)
      : null;
  const instructorReliability =
    raw.totalBookings > 0
      ? clamp0100((nonCancelled / raw.totalBookings) * 100)
      : null;

  const metrics: NormalizedMetricBreakdown = {
    feedbackRating: feedbackScore,
    lessonCompletionRate,
    licenceSuccessRate,
    skillImprovement,
    learnerEngagement,
    instructorReliability,
  };

  const pairs: Array<{ val: number | null; weight: number; label: string }> = [
    { val: metrics.feedbackRating, weight: weights.feedbackRating, label: 'Learner feedback' },
    { val: metrics.lessonCompletionRate, weight: weights.lessonCompletionRate, label: 'Lesson completion' },
    { val: metrics.licenceSuccessRate, weight: weights.licenceSuccessRate, label: 'Licence test pass rate' },
    { val: metrics.skillImprovement, weight: weights.skillImprovement, label: 'Skill progression' },
    { val: metrics.learnerEngagement, weight: weights.learnerEngagement, label: 'Learner engagement' },
    { val: metrics.instructorReliability, weight: weights.instructorReliability, label: 'Schedule reliability' },
  ];

  const available = pairs.filter((p) => p.val !== null && p.weight > 0);
  const availableMetricsCount = available.length;
  const totalAvailableWeight = available.reduce((acc, p) => acc + p.weight, 0);

  const rawScore =
    totalAvailableWeight > 0
      ? clamp0100(
          available.reduce((acc, p) => acc + (p.val as number) * p.weight, 0) /
            totalAvailableWeight
        )
      : null;

  const sampleSize = nonCancelled + raw.feedbackCount + raw.testAttemptsCount;
  const confidence = computeConfidence(sampleSize, availableMetricsCount);

  // Bayesian shrinkage prevents 1-lesson instructors from outranking experienced high performers
  const performanceScore =
    rawScore !== null
      ? clamp0100(
          (sampleSize / (sampleSize + CONFIDENCE_PRIOR_K)) * rawScore +
            (CONFIDENCE_PRIOR_K / (sampleSize + CONFIDENCE_PRIOR_K)) *
              SCHOOL_BASELINE_SCORE
        )
      : null;

  const category = categorizePerformance(performanceScore, confidence);

  const strengths = available
    .filter((p) => (p.val as number) >= 80)
    .map((p) => `${p.label} (${p.val}%)`);

  const improvements = available
    .filter((p) => (p.val as number) < 65)
    .map((p) => `${p.label} (${p.val}%)`);

  return {
    instructorId: raw.instructorId,
    name: raw.name,
    email: raw.email,
    status: raw.status,
    courses: raw.courses,
    rank: null,
    rawScore,
    performanceScore,
    category,
    confidence,
    sampleSize,
    availableMetricsCount,
    assignedLearnersCount: raw.assignedLearnersCount,
    totalBookings: raw.totalBookings,
    completedBookings: raw.completedBookings,
    cancelledBookings: raw.cancelledBookings,
    feedbackCount: raw.feedbackCount,
    avgFeedbackRating:
      raw.avgFeedbackRating !== null
        ? Math.round(raw.avgFeedbackRating * 100) / 100
        : null,
    testAttemptsCount: raw.testAttemptsCount,
    licenceSuccessRate,
    lessonCompletionRate,
    metrics,
    strengths,
    improvements,
  };
}

export function rankInstructors(
  items: InstructorPerformanceResult[]
): InstructorPerformanceResult[] {
  const sorted = [...items].sort((a, b) => {
    if (a.performanceScore === null && b.performanceScore === null) {
      return a.name.localeCompare(b.name);
    }
    if (a.performanceScore === null) return 1;
    if (b.performanceScore === null) return -1;
    if (b.performanceScore !== a.performanceScore) {
      return b.performanceScore - a.performanceScore;
    }
    return b.sampleSize - a.sampleSize;
  });

  let rank = 1;
  return sorted.map((item) => ({
    ...item,
    rank: item.performanceScore !== null ? rank++ : null,
  }));
}

export function generateInsights(
  ranked: InstructorPerformanceResult[],
  rawMap: Map<string, RawInstructorMetrics>
): AnalyticsInsight[] {
  const insights: AnalyticsInsight[] = [];

  for (const ins of ranked) {
    if (ins.performanceScore !== null && ins.performanceScore >= 85 && ins.confidence !== 'Low') {
      insights.push({
        id: `top-${ins.instructorId}`,
        type: 'strength',
        severity: 'positive',
        title: `Consistent High Performer: ${ins.name}`,
        description: `${ins.name} achieved a ${ins.performanceScore}/100 weighted score (${ins.confidence} confidence) across ${ins.sampleSize} measured observations.`,
        instructorId: ins.instructorId,
        instructorName: ins.name,
        metricValue: `${ins.performanceScore}/100`,
      });
    }

    if (ins.lessonCompletionRate !== null && ins.lessonCompletionRate < 70 && ins.totalBookings >= 3) {
      insights.push({
        id: `completion-${ins.instructorId}`,
        type: 'warning',
        severity: 'warning',
        title: `Low Lesson Completion Rate: ${ins.name}`,
        description: `Only ${ins.completedBookings} of ${ins.totalBookings - ins.cancelledBookings} active scheduled lessons were completed (${ins.lessonCompletionRate}%). Review schedule adherence.`,
        instructorId: ins.instructorId,
        instructorName: ins.name,
        metricValue: `${ins.lessonCompletionRate}%`,
      });
    }

    if (ins.avgFeedbackRating !== null && ins.avgFeedbackRating < 3.5 && ins.feedbackCount >= 2) {
      insights.push({
        id: `feedback-${ins.instructorId}`,
        type: 'coaching',
        severity: 'warning',
        title: `Feedback Coaching Recommended: ${ins.name}`,
        description: `Average learner rating is ${ins.avgFeedbackRating}/5 across ${ins.feedbackCount} reviews. Consider targeted pedagogical coaching.`,
        instructorId: ins.instructorId,
        instructorName: ins.name,
        metricValue: `${ins.avgFeedbackRating}/5`,
      });
    }

    if (ins.licenceSuccessRate !== null && ins.licenceSuccessRate < 65 && ins.testAttemptsCount >= 2) {
      insights.push({
        id: `licence-${ins.instructorId}`,
        type: 'coaching',
        severity: 'warning',
        title: `Test Preparation Review: ${ins.name}`,
        description: `First-attempt licence pass rate is ${ins.licenceSuccessRate}% across ${ins.testAttemptsCount} recorded tests.`,
        instructorId: ins.instructorId,
        instructorName: ins.name,
        metricValue: `${ins.licenceSuccessRate}%`,
      });
    }

    const raw = rawMap.get(ins.instructorId);
    if (raw && raw.recentScore !== null && raw.previousScore !== null) {
      const delta = Math.round((raw.recentScore - raw.previousScore) * 10) / 10;
      if (delta >= 5) {
        insights.push({
          id: `trend-up-${ins.instructorId}`,
          type: 'trend',
          severity: 'positive',
          title: `Performance Improving: ${ins.name}`,
          description: `Recent rating/completion trend improved by +${delta} points compared to the prior period.`,
          instructorId: ins.instructorId,
          instructorName: ins.name,
          metricValue: `+${delta} pts`,
        });
      } else if (delta <= -5) {
        insights.push({
          id: `trend-down-${ins.instructorId}`,
          type: 'trend',
          severity: 'warning',
          title: `Performance Decline Detected: ${ins.name}`,
          description: `Recent performance trend dipped by ${delta} points compared to the prior period.`,
          instructorId: ins.instructorId,
          instructorName: ins.name,
          metricValue: `${delta} pts`,
        });
      }
    }
  }

  // Workload balance check across active instructors
  const active = ranked.filter((i) => i.status === 'Active');
  if (active.length >= 2) {
    const sortedByLoad = [...active].sort(
      (a, b) => b.assignedLearnersCount - a.assignedLearnersCount
    );
    const highest = sortedByLoad[0];
    const lowest = sortedByLoad[sortedByLoad.length - 1];
    const diff = highest.assignedLearnersCount - lowest.assignedLearnersCount;
    if (diff >= 3) {
      insights.push({
        id: 'workload-imbalance',
        type: 'workload',
        severity: 'info',
        title: 'Instructor Workload Imbalance Detected',
        description: `${highest.name} has ${highest.assignedLearnersCount} assigned learners while ${lowest.name} has ${lowest.assignedLearnersCount}. Consider redistributing new enrolments fairly.`,
        metricValue: `${highest.assignedLearnersCount} vs ${lowest.assignedLearnersCount}`,
      });
    }
  }

  return insights;
}
