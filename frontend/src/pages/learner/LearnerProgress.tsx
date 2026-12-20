import { useMemo } from 'react';
import {
  AlertCircle,
  BookOpen,
  CalendarCheck2,
  CheckCircle2,
  Clock,
  RefreshCw,
  Star,
} from 'lucide-react';
import ContentCard from '../../components/common/ContentCard';
import EmptyState from '../../components/common/EmptyState';
import PageHeader from '../../components/common/PageHeader';
import StatCard from '../../components/common/StatCard';
import StatusBadge from '../../components/common/StatusBadge';
import { useLearnerPortalData } from '../../hooks/useLearnerPortalData';

const SKILL_CATALOG: Array<{ key: string; aliases: string[]; label: string }> = [
  { key: 'vehicleFamiliarity', aliases: ['vehicleFamiliarity', 'vehicleControl'], label: 'Vehicle Familiarity & Controls' },
  { key: 'startingStopping', aliases: ['startingStopping', 'brakingStopping'], label: 'Starting & Stopping' },
  { key: 'steeringControl', aliases: ['steeringControl', 'steeringLane'], label: 'Steering Control' },
  { key: 'gearClutch', aliases: ['gearClutch', 'gearHandling'], label: 'Gear & Clutch Control' },
  { key: 'roadAwareness', aliases: ['roadAwareness'], label: 'Road Awareness' },
  { key: 'trafficSigns', aliases: ['trafficSigns'], label: 'Traffic Signs & Rules' },
  { key: 'laneDiscipline', aliases: ['laneDiscipline', 'steeringLane'], label: 'Lane Discipline' },
  { key: 'turning', aliases: ['turning'], label: 'Turning & Junctions' },
  { key: 'parking', aliases: ['parking', 'parkingManoeuvring'], label: 'Parking & Reversing' },
  { key: 'defensiveDriving', aliases: ['defensiveDriving'], label: 'Defensive Driving' },
  { key: 'hillStarts', aliases: ['hillStarts'], label: 'Hill Starts' },
];

function scoreToLevel(score: number | null): {
  label: string;
  tone: 'slate' | 'rose' | 'amber' | 'teal' | 'emerald';
} {
  if (score === null) return { label: 'Not Assessed', tone: 'slate' };
  const pct = score <= 5 ? score * 20 : score;
  if (pct >= 85) return { label: 'Proficient', tone: 'emerald' };
  if (pct >= 70) return { label: 'Competent', tone: 'teal' };
  if (pct >= 50) return { label: 'Developing', tone: 'amber' };
  return { label: 'Needs Improvement', tone: 'rose' };
}

export default function LearnerProgress() {
  const {
    learner,
    enrolledCourse,
    bookings,
    attendance,
    lessonRecords,
    loading,
    error,
    refresh,
  } = useLearnerPortalData();

  const attendanceSummary = useMemo(() => {
    const total = attendance.length;
    const present = attendance.filter((a) => a.status === 'PRESENT').length;
    const late = attendance.filter((a) => a.status === 'LATE').length;
    const absent = attendance.filter((a) => a.status === 'ABSENT').length;
    const pct = total > 0 ? Math.round(((present + late) / total) * 100) : null;
    return { total, present, late, absent, pct };
  }, [attendance]);

  const skillEvaluations = useMemo(() => {
    return SKILL_CATALOG.map((skill) => {
      let latestScore: number | null = null;
      let assessedDate = '';
      for (const rec of lessonRecords) {
        for (const alias of skill.aliases) {
          if (typeof rec.skill_scores[alias] === 'number') {
            latestScore = rec.skill_scores[alias];
            assessedDate = rec.created_at;
            break;
          }
        }
        if (latestScore !== null) break;
      }
      const level = scoreToLevel(latestScore);
      const pct =
        latestScore === null
          ? 0
          : latestScore <= 5
          ? Math.round(latestScore * 20)
          : Math.round(latestScore);
      return {
        ...skill,
        latestScore,
        pct,
        assessedDate,
        level,
      };
    });
  }, [lessonRecords]);

  const timeline = useMemo(() => {
    const events: Array<{
      id: string;
      date: string;
      title: string;
      detail: string;
      tag: string;
    }> = [];

    if (learner?.enrolled_date) {
      events.push({
        id: `enr-${learner.id}`,
        date: learner.enrolled_date,
        title: `Enrolled in ${learner.course_name}`,
        detail: `${learner.total_lessons} lesson package activated`,
        tag: 'Enrolment',
      });
    }

    for (const b of bookings) {
      if (b.status === 'Completed') {
        events.push({
          id: `bk-${b.id}`,
          date: b.booking_date,
          title: `Completed ${b.lesson_type}`,
          detail: `${b.start_time}–${b.end_time} with ${b.instructor_name}`,
          tag: 'Lesson',
        });
      }
    }

    for (const rec of lessonRecords) {
      events.push({
        id: `rec-${rec.id}`,
        date: rec.created_at,
        title: `Assessment: ${rec.topics}`,
        detail: `${rec.instructor_name}${rec.remarks ? ` · "${rec.remarks}"` : ''}`,
        tag: rec.rating ? `${rec.rating}/5` : 'Feedback',
      });
    }

    return events.sort((a, b) => b.date.localeCompare(a.date)).slice(0, 12);
  }, [bookings, learner, lessonRecords]);

  if (loading) {
    return (
      <div className="mx-auto max-w-6xl space-y-6">
        <PageHeader
          title="My Progress"
          description="Track your driving training journey and performance."
        />
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-[#374151]">
          Loading your progress records...
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="mx-auto max-w-6xl space-y-4">
        <PageHeader
          title="My Progress"
          description="Track your driving training journey and performance."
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

  if (!learner) {
    return (
      <div className="mx-auto max-w-5xl rounded-xl border border-slate-200 bg-white p-6">
        <EmptyState title="Learner profile not found" />
      </div>
    );
  }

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

  const lastCompleted = bookings.find((b) => b.status === 'Completed');
  const todayStr = new Date().toISOString().slice(0, 10);
  const nextScheduled = bookings
    .filter(
      (b) =>
        b.booking_date >= todayStr &&
        (b.status === 'Scheduled' || b.status === 'Rescheduled')
    )
    .sort((a, b) => a.booking_date.localeCompare(b.booking_date))[0];

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <PageHeader
        title="My Progress"
        description="Track your driving training journey, skill assessments, attendance, and instructor feedback."
      />

      {/* Summary Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Total Lessons" value={totalLessons} icon={BookOpen} tone="navy" />
        <StatCard
          label="Completed Lessons"
          value={completedLessons}
          detail={`${progressPct}% completed`}
          icon={CheckCircle2}
          tone="emerald"
        />
        <StatCard
          label="Remaining Lessons"
          value={remainingLessons}
          icon={Clock}
          tone="amber"
        />
        <StatCard
          label="Attendance Percentage"
          value={attendanceSummary.pct !== null ? `${attendanceSummary.pct}%` : '—'}
          detail={
            attendanceSummary.total > 0
              ? `${attendanceSummary.present + attendanceSummary.late}/${attendanceSummary.total} attended`
              : 'No attendance marked yet'
          }
          icon={CalendarCheck2}
          tone="teal"
        />
      </div>

      {/* A & B: Overall + Course-wise Progress */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <ContentCard
          title="Overall Training Progress"
          subtitle="Calculated directly from your enrolled course and completed lessons."
        >
          <div className="space-y-4">
            <div className="flex items-center justify-between text-sm">
              <span className="font-semibold text-[#2D3A47]">
                {learner.course_name || 'Enrolled Course'}
              </span>
              <span className="font-bold text-[#B46A72]">{progressPct}%</span>
            </div>
            <div className="h-3 w-full overflow-hidden rounded-full bg-[#FFF7E6]">
              <div
                className="h-full rounded-full bg-[#B46A72]"
                style={{ width: `${progressPct}%` }}
              />
            </div>
            <div className="grid grid-cols-3 gap-3 rounded-xl bg-[#FFF7E6] p-3 text-center text-xs">
              <div>
                <p className="text-[#374151]">Completed</p>
                <p className="mt-0.5 text-base font-bold text-[#2D3A47]">
                  {completedLessons}
                </p>
              </div>
              <div>
                <p className="text-[#374151]">Remaining</p>
                <p className="mt-0.5 text-base font-bold text-[#B46A72]">
                  {remainingLessons}
                </p>
              </div>
              <div>
                <p className="text-[#374151]">Status</p>
                <p className="mt-0.5 text-sm font-bold text-[#2D3A47]">
                  {progressPct >= 100
                    ? 'Completed'
                    : completedLessons > 0
                    ? 'In Progress'
                    : 'Not Started'}
                </p>
              </div>
            </div>
          </div>
        </ContentCard>

        <ContentCard
          title="Course-wise Lesson Milestones"
          subtitle="Last completed lesson, next scheduled session, and attendance breakdown."
        >
          <div className="space-y-3 text-sm">
            <div className="rounded-lg border border-slate-100 p-3">
              <p className="text-xs text-[#374151]">Last Completed Lesson</p>
              <p className="mt-0.5 font-semibold text-[#2D3A47]">
                {lastCompleted
                  ? `${lastCompleted.lesson_type} (${lastCompleted.booking_date})`
                  : 'No completed lesson recorded yet'}
              </p>
            </div>
            <div className="rounded-lg border border-slate-100 p-3">
              <p className="text-xs text-[#374151]">Next Scheduled Lesson</p>
              <p className="mt-0.5 font-semibold text-[#2D3A47]">
                {nextScheduled
                  ? `${nextScheduled.lesson_type} on ${nextScheduled.booking_date} at ${nextScheduled.start_time}`
                  : 'No upcoming lesson scheduled'}
              </p>
            </div>
            <div className="grid grid-cols-4 gap-2 rounded-lg bg-[#FFF7E6] p-3 text-center text-xs">
              <div>
                <p className="text-[#374151]">Marked</p>
                <p className="font-bold text-[#2D3A47]">{attendanceSummary.total}</p>
              </div>
              <div>
                <p className="text-[#374151]">Present</p>
                <p className="font-bold text-emerald-700">{attendanceSummary.present}</p>
              </div>
              <div>
                <p className="text-[#374151]">Late</p>
                <p className="font-bold text-amber-700">{attendanceSummary.late}</p>
              </div>
              <div>
                <p className="text-[#374151]">Absent</p>
                <p className="font-bold text-rose-700">{attendanceSummary.absent}</p>
              </div>
            </div>
          </div>
        </ContentCard>
      </div>

      {/* D: Driving Skill Progress */}
      <ContentCard
        title="Driving Skill Progress"
        subtitle="Based strictly on recorded instructor lesson evaluations (unassessed skills remain marked Not Assessed)."
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {skillEvaluations.map((s) => (
            <div
              key={s.key}
              className="rounded-xl border border-slate-200 bg-[#FFF7E6]/35 p-3.5"
            >
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold text-[#2D3A47]">{s.label}</p>
                <StatusBadge label={s.level.label} tone={s.level.tone} />
              </div>
              <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-white">
                <div
                  className="h-full rounded-full bg-[#B46A72]"
                  style={{ width: `${s.pct}%` }}
                />
              </div>
              <p className="mt-1.5 text-[11px] text-[#374151]">
                {s.assessedDate ? `Last assessed: ${s.assessedDate}` : 'Awaiting instructor assessment'}
              </p>
            </div>
          ))}
        </div>
      </ContentCard>

      {/* C & E: Learning Timeline + Instructor Feedback */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <ContentCard
          title="Learning Timeline"
          subtitle="Chronological milestones from enrolment, lessons, and assessments."
        >
          {timeline.length === 0 ? (
            <EmptyState title="No timeline events yet" />
          ) : (
            <div className="space-y-3">
              {timeline.map((ev) => (
                <div
                  key={ev.id}
                  className="flex items-start justify-between gap-3 border-l-2 border-[#B46A72] pl-3 text-sm"
                >
                  <div>
                    <p className="font-semibold text-[#2D3A47]">{ev.title}</p>
                    <p className="text-xs text-[#374151]">
                      {ev.date} · {ev.detail}
                    </p>
                  </div>
                  <StatusBadge label={ev.tag} tone="slate" />
                </div>
              ))}
            </div>
          )}
        </ContentCard>

        <ContentCard
          title="Instructor Feedback"
          subtitle="Lesson evaluations and recommendations recorded by your instructors."
        >
          {lessonRecords.length === 0 ? (
            <EmptyState
              title="No instructor feedback yet"
              description="Feedback appears here after your instructor saves a lesson record."
            />
          ) : (
            <div className="space-y-3">
              {lessonRecords.map((rec) => (
                <div
                  key={rec.id}
                  className="rounded-xl border border-slate-200 p-3.5 text-sm"
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-semibold text-[#2D3A47]">{rec.topics}</p>
                    {rec.rating !== null && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#A8B58A]/25 px-2.5 py-0.5 text-xs font-semibold text-[#2D3A47]">
                        <Star className="h-3 w-3 fill-[#B46A72] text-[#B46A72]" />
                        {rec.rating}/5
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-xs text-[#374151]">
                    {rec.created_at} · Instructor: {rec.instructor_name}
                  </p>
                  {rec.remarks && (
                    <p className="mt-2 rounded-lg bg-[#FFF7E6] p-2.5 text-xs text-[#2D3A47]">
                      {rec.remarks}
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
        </ContentCard>
      </div>
    </div>
  );
}
