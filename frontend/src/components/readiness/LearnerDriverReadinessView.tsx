import { useMemo, useState } from 'react';
import {
  AlertCircle,
  Award,
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  Gauge,
  Lightbulb,
  RefreshCw,
} from 'lucide-react';
import ContentCard from '../common/ContentCard';
import EmptyState from '../common/EmptyState';
import PageHeader from '../common/PageHeader';
import StatCard from '../common/StatCard';
import StatusBadge from '../common/StatusBadge';
import type { BadgeTone } from '../common/StatusBadge';
import { CBT_QUESTION_BANK } from '../../data/driverReadinessStore';
import { useLearnerPortalData } from '../../hooks/useLearnerPortalData';

const READINESS_SKILLS: Array<{
  key: string;
  aliases: string[];
  label: string;
}> = [
  { key: 'vehicleFamiliarity', aliases: ['vehicleFamiliarity', 'vehicleControl'], label: 'Vehicle Familiarity' },
  { key: 'vehicleControls', aliases: ['vehicleControls', 'vehicleControl'], label: 'Vehicle Controls' },
  { key: 'startingStopping', aliases: ['startingStopping', 'brakingStopping'], label: 'Starting and Stopping' },
  { key: 'steering', aliases: ['steering', 'steeringControl', 'steeringLane'], label: 'Steering' },
  { key: 'gearClutch', aliases: ['gearClutch', 'gearHandling'], label: 'Gear and Clutch Handling' },
  { key: 'roadPositioning', aliases: ['roadPositioning', 'roadAwareness'], label: 'Road Positioning' },
  { key: 'trafficSigns', aliases: ['trafficSigns'], label: 'Traffic Signs' },
  { key: 'laneChanging', aliases: ['laneChanging', 'laneDiscipline', 'steeringLane'], label: 'Lane Changing' },
  { key: 'junctionHandling', aliases: ['junctionHandling', 'roadAwareness'], label: 'Junction Handling' },
  { key: 'turning', aliases: ['turning'], label: 'Turning' },
  { key: 'parking', aliases: ['parking', 'parkingManoeuvring'], label: 'Parking' },
  { key: 'reversing', aliases: ['reversing', 'parkingManoeuvring'], label: 'Reversing' },
  { key: 'defensiveDriving', aliases: ['defensiveDriving'], label: 'Defensive Driving' },
  { key: 'hillStarts', aliases: ['hillStarts'], label: 'Hill Starts' },
  { key: 'emergencyAwareness', aliases: ['emergencyAwareness', 'brakingStopping'], label: 'Emergency Awareness' },
];

function mapScoreLevel(score: number | null): {
  label: string;
  tone: BadgeTone;
  pct: number;
} {
  if (score === null) return { label: 'Not Assessed', tone: 'slate', pct: 0 };
  const pct = score <= 5 ? Math.round(score * 20) : Math.round(score);
  if (pct >= 85) return { label: 'Proficient', tone: 'emerald', pct };
  if (pct >= 70) return { label: 'Competent', tone: 'teal', pct };
  if (pct >= 50) return { label: 'Developing', tone: 'amber', pct };
  return { label: 'Needs Improvement', tone: 'rose', pct };
}

export default function LearnerDriverReadinessView() {
  const {
    learner,
    enrolledCourse,
    attendance,
    lessonRecords,
    loading,
    error,
    refresh,
  } = useLearnerPortalData();

  const [activeTab, setActiveTab] = useState<'readiness' | 'cbt'>('readiness');
  const [cbtAnswers, setCbtAnswers] = useState<Record<string, number>>({});
  const [cbtResult, setCbtResult] = useState<{
    correct: number;
    total: number;
    pct: number;
    weakTopics: string[];
  } | null>(null);

  const skillChecklist = useMemo(() => {
    return READINESS_SKILLS.map((sk) => {
      let score: number | null = null;
      let assessedDate = '';
      let remarks = '';
      for (const rec of lessonRecords) {
        for (const alias of sk.aliases) {
          if (typeof rec.skill_scores[alias] === 'number') {
            score = rec.skill_scores[alias];
            assessedDate = rec.created_at;
            remarks = rec.remarks;
            break;
          }
        }
        if (score !== null) break;
      }
      const level = mapScoreLevel(score);
      return { ...sk, score, assessedDate, remarks, level };
    });
  }, [lessonRecords]);

  const readinessState = useMemo(() => {
    const assessed = skillChecklist.filter((s) => s.score !== null);
    const needsPractice = assessed.filter((s) => s.level.pct < 70);
    const completed = learner?.lessons_completed ?? 0;
    const total = Math.max(
      learner?.total_lessons ?? 0,
      enrolledCourse?.lesson_package_count ?? 0,
      0
    );
    const latestRecord = lessonRecords[0] ?? null;

    let statusLabel = 'Training Not Started';
    let tone: BadgeTone = 'slate';

    if (completed === 0 && assessed.length === 0) {
      statusLabel = 'Training Not Started';
      tone = 'slate';
    } else if (
      latestRecord?.rating &&
      latestRecord.rating >= 4 &&
      total > 0 &&
      completed / total >= 0.8 &&
      needsPractice.length === 0
    ) {
      statusLabel = 'Instructor Recommended for Test';
      tone = 'emerald';
    } else if (needsPractice.length > 0) {
      statusLabel = 'Needs More Practice';
      tone = 'amber';
    } else if (total > 0 && completed / total >= 0.7 && assessed.length > 0) {
      statusLabel = 'Ready for Instructor Review';
      tone = 'teal';
    } else {
      statusLabel = 'Training In Progress';
      tone = 'teal';
    }

    return {
      statusLabel,
      tone,
      assessedCount: assessed.length,
      needsPractice,
      completed,
      total,
      remaining: Math.max(0, total - completed),
      latestRecord,
    };
  }, [enrolledCourse, learner, lessonRecords, skillChecklist]);

  const attendanceSummary = useMemo(() => {
    const total = attendance.length;
    const present = attendance.filter(
      (a) => a.status === 'PRESENT' || a.status === 'LATE'
    ).length;
    return {
      total,
      present,
      pct: total > 0 ? Math.round((present / total) * 100) : null,
    };
  }, [attendance]);

  const handleSubmitCbt = () => {
    let correct = 0;
    const weak: string[] = [];
    for (const q of CBT_QUESTION_BANK) {
      if (cbtAnswers[q.id] === q.correctIndex) {
        correct += 1;
      } else {
        weak.push(q.topic);
      }
    }
    setCbtResult({
      correct,
      total: CBT_QUESTION_BANK.length,
      pct: Math.round((correct / CBT_QUESTION_BANK.length) * 100),
      weakTopics: Array.from(new Set(weak)),
    });
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-6xl space-y-6">
        <PageHeader
          title="Driver Readiness"
          description="Understand your driving skills and preparation for the driving test."
        />
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-[#374151]">
          Loading your driver readiness profile...
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="mx-auto max-w-6xl space-y-4">
        <PageHeader
          title="Driver Readiness"
          description="Understand your driving skills and preparation for the driving test."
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
    <div className="mx-auto max-w-6xl space-y-6">
      <PageHeader
        title="Driver Readiness"
        description="Understand your driving skills and preparation for the driving test."
        actions={
          <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1">
            <button
              type="button"
              onClick={() => setActiveTab('readiness')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold ${
                activeTab === 'readiness'
                  ? 'bg-[#2D3A47] text-white'
                  : 'text-[#2D3A47] hover:bg-[#FFF7E6]'
              }`}
            >
              <Gauge className="h-3.5 w-3.5" /> My Readiness
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('cbt')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold ${
                activeTab === 'cbt'
                  ? 'bg-[#2D3A47] text-white'
                  : 'text-[#2D3A47] hover:bg-[#FFF7E6]'
              }`}
            >
              <BookOpen className="h-3.5 w-3.5" /> CBT Practice
            </button>
          </div>
        }
      />

      {activeTab === 'cbt' ? (
        <ContentCard
          title="CBT Theory Practice"
          subtitle="Practise road signs, traffic rules, and safe driving theory."
        >
          <div className="space-y-4">
            {CBT_QUESTION_BANK.map((q, idx) => (
              <div
                key={q.id}
                className="rounded-xl border border-slate-200 bg-[#FFF7E6]/35 p-4"
              >
                <p className="text-sm font-semibold text-[#2D3A47]">
                  {idx + 1}. {q.question}
                </p>
                <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {q.options.map((opt, optIdx) => (
                    <button
                      key={opt}
                      type="button"
                      onClick={() =>
                        setCbtAnswers((prev) => ({ ...prev, [q.id]: optIdx }))
                      }
                      className={`rounded-lg border px-3 py-2 text-left text-xs font-medium transition ${
                        cbtAnswers[q.id] === optIdx
                          ? 'border-[#B46A72] bg-[#B46A72] text-white'
                          : 'border-slate-200 bg-white text-[#2D3A47] hover:border-[#B46A72]'
                      }`}
                    >
                      {opt}
                    </button>
                  ))}
                </div>
              </div>
            ))}

            <div className="flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                onClick={handleSubmitCbt}
                disabled={Object.keys(cbtAnswers).length < CBT_QUESTION_BANK.length}
                className="rounded-xl bg-[#B46A72] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#9E5961] disabled:opacity-50"
              >
                Check CBT Answers
              </button>
              {cbtResult && (
                <div className="rounded-xl border border-[#A8B58A] bg-[#A8B58A]/20 px-4 py-2 text-xs font-semibold text-[#2D3A47]">
                  Score: {cbtResult.correct}/{cbtResult.total} ({cbtResult.pct}%)
                  {cbtResult.weakTopics.length > 0 &&
                    ` · Review: ${cbtResult.weakTopics.join(', ')}`}
                </div>
              )}
            </div>
          </div>
        </ContentCard>
      ) : (
        <>
          {/* Summary Cards */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard
              label="Overall Readiness"
              value={readinessState.statusLabel}
              icon={Gauge}
              tone={readinessState.tone === 'slate' ? 'navy' : readinessState.tone}
            />
            <StatCard
              label="Skills Assessed"
              value={`${readinessState.assessedCount} / ${READINESS_SKILLS.length}`}
              icon={ClipboardCheck}
              tone="navy"
            />
            <StatCard
              label="Skills Requiring Practice"
              value={readinessState.needsPractice.length}
              icon={Lightbulb}
              tone="amber"
            />
            <StatCard
              label="Completed Training Lessons"
              value={`${readinessState.completed} / ${readinessState.total}`}
              detail={`${readinessState.remaining} remaining`}
              icon={CheckCircle2}
              tone="emerald"
            />
          </div>

          {/* Readiness Overview & Instructor Recommendation */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <ContentCard
              title="Readiness Overview & Training Requirements"
              subtitle="Provisional readiness status based on instructor evaluations and lesson completion."
            >
              <div className="space-y-4 text-sm">
                <div className="flex items-center justify-between rounded-xl bg-[#FFF7E6] p-4">
                  <div>
                    <p className="text-xs text-[#374151]">Current Readiness Status</p>
                    <p className="mt-0.5 text-base font-bold text-[#2D3A47]">
                      {readinessState.statusLabel}
                    </p>
                  </div>
                  <StatusBadge
                    label={readinessState.statusLabel}
                    tone={readinessState.tone}
                    dot
                  />
                </div>
                <div className="grid grid-cols-3 gap-3 rounded-xl border border-slate-200 p-3 text-center text-xs">
                  <div>
                    <p className="text-[#374151]">Required Lessons</p>
                    <p className="mt-0.5 text-base font-bold text-[#2D3A47]">
                      {readinessState.total}
                    </p>
                  </div>
                  <div>
                    <p className="text-[#374151]">Completed</p>
                    <p className="mt-0.5 text-base font-bold text-emerald-700">
                      {readinessState.completed}
                    </p>
                  </div>
                  <div>
                    <p className="text-[#374151]">Attendance</p>
                    <p className="mt-0.5 text-base font-bold text-[#2D3A47]">
                      {attendanceSummary.pct !== null ? `${attendanceSummary.pct}%` : '—'}
                    </p>
                  </div>
                </div>
              </div>
            </ContentCard>

            <ContentCard
              title="Instructor Recommendation & Areas to Improve"
              subtitle="Read-only guidance recorded by your driving instructors."
            >
              {!readinessState.latestRecord ? (
                <EmptyState
                  title="No instructor assessment recorded yet"
                  description="Your instructor's evaluation and recommendation will appear here after your lessons."
                />
              ) : (
                <div className="space-y-3 text-sm">
                  <div className="flex items-center justify-between rounded-xl bg-[#FFF7E6] p-3.5">
                    <div className="flex items-center gap-2">
                      <Award className="h-4 w-4 text-[#B46A72]" />
                      <span className="font-semibold text-[#2D3A47]">
                        {readinessState.latestRecord.instructor_name}
                      </span>
                    </div>
                    <span className="text-xs text-[#374151]">
                      {readinessState.latestRecord.created_at}
                    </span>
                  </div>
                  {readinessState.latestRecord.remarks && (
                    <p className="rounded-lg border border-slate-200 p-3 text-xs text-[#2D3A47]">
                      "{readinessState.latestRecord.remarks}"
                    </p>
                  )}
                  {readinessState.needsPractice.length > 0 && (
                    <div className="rounded-lg bg-[#F7C8D3]/30 p-3 text-xs text-[#2D3A47]">
                      <p className="font-semibold">Focus Areas Identified:</p>
                      <ul className="mt-1 list-disc pl-4">
                        {readinessState.needsPractice.map((sk) => (
                          <li key={sk.key}>
                            {sk.label} ({sk.level.label})
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}
            </ContentCard>
          </div>

          {/* 15-Skill Driving Checklist */}
          <ContentCard
            title="Driving Skill Checklist"
            subtitle="15 core driving competencies tracked from your instructor lesson evaluations."
          >
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {skillChecklist.map((sk, idx) => (
                <div
                  key={sk.key}
                  className="rounded-xl border border-slate-200 bg-[#FFF7E6]/35 p-3.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-[#2D3A47]">
                      {idx + 1}. {sk.label}
                    </p>
                    <StatusBadge label={sk.level.label} tone={sk.level.tone} />
                  </div>
                  <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-white">
                    <div
                      className="h-full rounded-full bg-[#B46A72]"
                      style={{ width: `${sk.level.pct}%` }}
                    />
                  </div>
                  <p className="mt-1.5 text-[11px] text-[#374151]">
                    {sk.assessedDate
                      ? `Assessed: ${sk.assessedDate}`
                      : 'Not yet assessed by instructor'}
                  </p>
                </div>
              ))}
            </div>
          </ContentCard>

          {/* Recent Assessments */}
          <ContentCard
            title="Recent Assessments"
            subtitle="Instructor-recorded lesson evaluations and ratings."
          >
            {lessonRecords.length === 0 ? (
              <EmptyState title="No assessments recorded yet" />
            ) : (
              <div className="divide-y divide-slate-100">
                {lessonRecords.map((rec) => (
                  <div
                    key={rec.id}
                    className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm"
                  >
                    <div>
                      <p className="font-semibold text-[#2D3A47]">{rec.topics}</p>
                      <p className="text-xs text-[#374151]">
                        {rec.created_at} · {rec.instructor_name}
                        {rec.remarks ? ` · "${rec.remarks}"` : ''}
                      </p>
                    </div>
                    {rec.rating !== null && (
                      <StatusBadge label={`Rating ${rec.rating}/5`} tone="emerald" />
                    )}
                  </div>
                ))}
              </div>
            )}
          </ContentCard>
        </>
      )}
    </div>
  );
}
