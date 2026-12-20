import { useEffect, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import {
  Award,
  BookOpen,
  Car,
  CheckCircle2,
  ClipboardCheck,
  Eye,
  Gauge,
  Lightbulb,
  Search,
  Users,
} from 'lucide-react';
import Modal from '../components/common/Modal';
import PageHeader from '../components/common/PageHeader';
import StatCard from '../components/common/StatCard';
import LearnerDriverReadinessView from '../components/readiness/LearnerDriverReadinessView';
import { hasPermission } from '../config/permissions';
import { ROLES } from '../config/roles';
import { useAuth } from '../context/AuthContext';
import {
  CBT_QUESTION_BANK,
  SKILL_LABELS,
  calculateSkillTotals,
  computeDriverReadiness,
  loadReadinessStore,
  saveReadinessStore,
  type CbtPracticeAttempt,
  type DrivingSkillScores,
  type MockDrivingAssessment,
  type ReadinessCategory,
} from '../data/driverReadinessStore';
import { loadCourses, loadLearners } from '../data/firstgearStore';

const CATEGORY_BADGE: Record<ReadinessCategory, string> = {
  'Ready for Instructor Review':
    'bg-[#A8B58A]/25 text-[#2D3A47] border-[#A8B58A]',
  'Almost Ready': 'bg-[#A9B7C6]/30 text-[#2D3A47] border-[#A9B7C6]',
  'Needs More Practice': 'bg-[#F7C8D3]/50 text-[#2D3A47] border-[#B46A72]/40',
  'Additional Training Required':
    'bg-rose-50 text-rose-900 border-rose-200',
};

const DEFAULT_SKILLS: DrivingSkillScores = {
  vehicleControl: 3,
  steeringLane: 3,
  gearClutch: 3,
  brakingStopping: 3,
  roadAwareness: 3,
  parkingManoeuvring: 3,
};

interface CombinedLearnerReadiness {
  learnerId: string;
  name: string;
  email: string;
  courseName: string;
  latestCbt: CbtPracticeAttempt | null;
  latestMock: MockDrivingAssessment | null;
  cbtScore: number | null;
  mockScore: number | null;
  readinessScore: number | null;
  category: ReadinessCategory;
}

export default function DriverReadiness() {
  const { user } = useAuth();
  const role = user?.role;
  const canAssess = hasPermission(role, 'readiness:assess');

  const [store, setStore] = useState(loadReadinessStore);
  const learners = useMemo(() => loadLearners(), []);
  const courses = useMemo(() => loadCourses(), []);

  useEffect(() => {
    saveReadinessStore(store);
  }, [store]);

  // Combined learner readiness rows (used by Admin, Staff, Instructor)
  const combinedRows = useMemo<CombinedLearnerReadiness[]>(() => {
    return learners.map((lrn) => {
      const cbtList = store.cbtAttempts.filter(
        (c) => c.learnerEmail.toLowerCase() === lrn.email.toLowerCase()
      );
      const mockList = store.mockAssessments.filter(
        (m) => m.learnerEmail.toLowerCase() === lrn.email.toLowerCase()
      );
      const latestCbt = cbtList[0] ?? null;
      const latestMock = mockList[0] ?? null;
      const cbtScore = latestCbt ? latestCbt.percentageScore : null;
      const mockScore = latestMock ? latestMock.percentageScore : null;
      const { readinessScore, category } = computeDriverReadiness(
        cbtScore,
        mockScore
      );
      return {
        learnerId: lrn.id,
        name: lrn.name,
        email: lrn.email,
        courseName: lrn.courseName,
        latestCbt,
        latestMock,
        cbtScore,
        mockScore,
        readinessScore,
        category,
      };
    });
  }, [learners, store]);

  // Admin / Staff filter state
  const [search, setSearch] = useState('');
  const [courseFilter, setCourseFilter] = useState('all');
  const [readinessFilter, setReadinessFilter] = useState('all');
  const [staffTab, setStaffTab] = useState<'progress' | 'attention'>('progress');
  const [viewingLearner, setViewingLearner] =
    useState<CombinedLearnerReadiness | null>(null);

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return combinedRows.filter((row) => {
      const matchesSearch =
        !q ||
        row.name.toLowerCase().includes(q) ||
        row.email.toLowerCase().includes(q);
      const matchesCourse =
        courseFilter === 'all' || row.courseName === courseFilter;
      const matchesReadiness =
        readinessFilter === 'all' || row.category === readinessFilter;
      return matchesSearch && matchesCourse && matchesReadiness;
    });
  }, [combinedRows, search, courseFilter, readinessFilter]);

  // Instructor assessment state
  const [instructorTab, setInstructorTab] = useState<'assess' | 'history'>(
    'assess'
  );
  const [selectedLearnerEmail, setSelectedLearnerEmail] = useState<string>(
    () => learners[0]?.email || ''
  );
  const [skills, setSkills] = useState<DrivingSkillScores>(DEFAULT_SKILLS);
  const [remarks, setRemarks] = useState('');
  const [saveSuccess, setSaveSuccess] = useState('');

  const selectedLearnerObj = useMemo(
    () =>
      learners.find((l) => l.email === selectedLearnerEmail) || learners[0],
    [learners, selectedLearnerEmail]
  );

  const liveSkillTotals = useMemo(() => calculateSkillTotals(skills), [skills]);

  const handleSaveAssessment = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!canAssess || !selectedLearnerObj) return;

    const newAssessment: MockDrivingAssessment = {
      id: `MOCK-${Date.now()}`,
      learnerEmail: selectedLearnerObj.email,
      learnerName: selectedLearnerObj.name,
      courseName: selectedLearnerObj.courseName,
      instructorName: user?.name || 'Instructor',
      testDate: new Date().toISOString().slice(0, 10),
      skills: { ...skills },
      totalPoints: liveSkillTotals.totalPoints,
      percentageScore: liveSkillTotals.percentageScore,
      remarks: remarks.trim() || 'Assessment recorded.',
    };

    setStore((prev) => ({
      ...prev,
      mockAssessments: [newAssessment, ...prev.mockAssessments],
    }));
    setRemarks('');
    setSaveSuccess(
      `Mock driving test saved for ${selectedLearnerObj.name} (${liveSkillTotals.percentageScore}%).`
    );
    window.setTimeout(() => setSaveSuccess(''), 4000);
  };

  // Learner CBT Practice state
  const [learnerTab, setLearnerTab] = useState<'readiness' | 'cbt' | 'mock'>(
    'readiness'
  );
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [cbtSubmitted, setCbtSubmitted] = useState<CbtPracticeAttempt | null>(
    null
  );

  const myRow = useMemo(
    () =>
      combinedRows.find(
        (r) => r.email.toLowerCase() === (user?.email || '').toLowerCase()
      ) || {
        learnerId: user?.id || 'self',
        name: user?.name || 'Learner',
        email: user?.email || '',
        courseName: 'Car Learner',
        latestCbt:
          store.cbtAttempts.find(
            (c) => c.learnerEmail.toLowerCase() === (user?.email || '').toLowerCase()
          ) ?? null,
        latestMock:
          store.mockAssessments.find(
            (m) => m.learnerEmail.toLowerCase() === (user?.email || '').toLowerCase()
          ) ?? null,
        cbtScore: null,
        mockScore: null,
        readinessScore: null,
        category: 'Additional Training Required' as ReadinessCategory,
      },
    [combinedRows, user, store]
  );

  const myMockHistory = useMemo(
    () =>
      store.mockAssessments.filter(
        (m) => m.learnerEmail.toLowerCase() === (user?.email || '').toLowerCase()
      ),
    [store.mockAssessments, user]
  );

  const handleSubmitCbt = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    let correct = 0;
    const weakTopics: string[] = [];

    for (const q of CBT_QUESTION_BANK) {
      if (answers[q.id] === q.correctIndex) {
        correct++;
      } else {
        weakTopics.push(q.topic);
      }
    }

    const percentageScore = Math.round((correct / CBT_QUESTION_BANK.length) * 100);
    const attempt: CbtPracticeAttempt = {
      id: `CBT-${Date.now()}`,
      learnerEmail: user?.email || '',
      learnerName: user?.name || 'Learner',
      date: new Date().toISOString().slice(0, 10),
      correctCount: correct,
      totalQuestions: CBT_QUESTION_BANK.length,
      percentageScore,
      weakTopics: Array.from(new Set(weakTopics)),
    };

    setStore((prev) => ({
      ...prev,
      cbtAttempts: [attempt, ...prev.cbtAttempts],
    }));
    setCbtSubmitted(attempt);
  };

  // ============================================================================
  // LEARNER VIEW
  // ============================================================================
  if (role === ROLES.LEARNER) {
    return <LearnerDriverReadinessView />;
  }

  // Legacy unused learner block replaced by LearnerDriverReadinessView above
  if (false) {
    const myCbtScore = myRow.latestCbt?.percentageScore ?? null;
    const myMockScore = myRow.latestMock?.percentageScore ?? null;
    const myReadiness = computeDriverReadiness(myCbtScore, myMockScore);

    const weakSkillRecommendations = myRow.latestMock
      ? SKILL_LABELS.filter((s) => myRow.latestMock!.skills[s.key] <= 3).map(
          (s) => `Practise ${s.label.toLowerCase()} (scored ${myRow.latestMock!.skills[s.key]}/5)`
        )
      : [];
    const weakCbtRecommendations = (myRow.latestCbt?.weakTopics || []).map(
      (t) => `Review ${t} in CBT Practice`
    );
    const allRecommendations = [
      ...weakSkillRecommendations,
      ...weakCbtRecommendations,
    ];

    return (
      <div className="mx-auto max-w-6xl space-y-6">
        <PageHeader
          title="Driver Readiness"
          description="Practise CBT theory questions, review instructor mock driving assessments, and track your Driver Readiness score."
        />

        {/* 3 Role Section Cards */}
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <button
            type="button"
            onClick={() => setLearnerTab('cbt')}
            className={`rounded-2xl border p-4 text-left transition cursor-pointer ${
              learnerTab === 'cbt'
                ? 'border-[#B46A72] bg-[#F7C8D3]/35 shadow-sm'
                : 'border-slate-200 bg-white hover:bg-[#FFF7E6]/60'
            }`}
          >
            <div className="flex items-center gap-2.5">
              <BookOpen className="h-5 w-5 text-[#B46A72]" />
              <span className="font-semibold text-[#2D3A47]">CBT Practice</span>
            </div>
            <p className="mt-1 text-xs text-[#374151]">
              Practise theory questions, road signs & traffic rules.
            </p>
          </button>

          <button
            type="button"
            onClick={() => setLearnerTab('mock')}
            className={`rounded-2xl border p-4 text-left transition cursor-pointer ${
              learnerTab === 'mock'
                ? 'border-[#B46A72] bg-[#F7C8D3]/35 shadow-sm'
                : 'border-slate-200 bg-white hover:bg-[#FFF7E6]/60'
            }`}
          >
            <div className="flex items-center gap-2.5">
              <Car className="h-5 w-5 text-[#2D3A47]" />
              <span className="font-semibold text-[#2D3A47]">Mock Test Results</span>
            </div>
            <p className="mt-1 text-xs text-[#374151]">
              View your practical instructor assessments & remarks.
            </p>
          </button>

          <button
            type="button"
            onClick={() => setLearnerTab('readiness')}
            className={`rounded-2xl border p-4 text-left transition cursor-pointer ${
              learnerTab === 'readiness'
                ? 'border-[#B46A72] bg-[#A8B58A]/25 shadow-sm'
                : 'border-slate-200 bg-white hover:bg-[#FFF7E6]/60'
            }`}
          >
            <div className="flex items-center gap-2.5">
              <Gauge className="h-5 w-5 text-[#2D3A47]" />
              <span className="font-semibold text-[#2D3A47]">My Readiness</span>
            </div>
            <p className="mt-1 text-xs text-[#374151]">
              View your overall readiness score and recommendations.
            </p>
          </button>
        </div>

        {/* Section 1: My Readiness */}
        {learnerTab === 'readiness' && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <h2 className="text-base font-bold text-[#2D3A47]">My Progress</h2>
              <p className="mt-0.5 text-xs text-[#374151]">
                Weighted Driver Readiness Score: CBT (40%) + Mock Driving Test (60%)
              </p>

              <div className="mt-5 space-y-4">
                <div>
                  <div className="flex justify-between text-sm">
                    <span className="font-medium text-[#2D3A47]">CBT Practice Score</span>
                    <span className="font-bold text-[#2D3A47]">
                      {myCbtScore !== null ? `${myCbtScore}%` : 'Not Attempted'}
                    </span>
                  </div>
                  <div className="mt-1.5 h-3 w-full overflow-hidden rounded-full bg-[#FFF7E6]">
                    <div
                      className="h-full rounded-full bg-[#A8B58A]"
                      style={{ width: `${myCbtScore ?? 0}%` }}
                    />
                  </div>
                </div>

                <div>
                  <div className="flex justify-between text-sm">
                    <span className="font-medium text-[#2D3A47]">Mock Driving Test Score</span>
                    <span className="font-bold text-[#2D3A47]">
                      {myMockScore !== null ? `${myMockScore}%` : 'Pending Assessment'}
                    </span>
                  </div>
                  <div className="mt-1.5 h-3 w-full overflow-hidden rounded-full bg-[#FFF7E6]">
                    <div
                      className="h-full rounded-full bg-[#B46A72]"
                      style={{ width: `${myMockScore ?? 0}%` }}
                    />
                  </div>
                </div>
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <h2 className="text-base font-bold text-[#2D3A47]">
                Driver Readiness Score
              </h2>
              <p className="mt-0.5 text-xs text-[#374151]">
                Provisional internal readiness indicator (not an official test pass probability).
              </p>

              <div className="mt-5 flex items-center gap-6">
                <div className="flex h-24 w-24 shrink-0 items-center justify-center rounded-full border-8 border-[#A8B58A] bg-[#FFF7E6]">
                  <span className="text-2xl font-bold text-[#2D3A47]">
                    {myReadiness.readinessScore !== null
                      ? `${myReadiness.readinessScore}%`
                      : '—'}
                  </span>
                </div>
                <div>
                  <span
                    className={`inline-block rounded-full border px-3 py-1 text-xs font-semibold ${
                      CATEGORY_BADGE[myReadiness.category]
                    }`}
                  >
                    {myReadiness.category}
                  </span>
                  <p className="mt-2 text-xs text-[#374151]">
                    {myReadiness.category === 'Ready for Instructor Review'
                      ? 'You are well prepared. Ask your instructor for a final readiness review.'
                      : 'Continue practising both theory questions and practical driving skills.'}
                  </p>
                </div>
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-2">
              <div className="flex items-center gap-2">
                <Lightbulb className="h-4 w-4 text-[#B46A72]" />
                <h2 className="text-base font-bold text-[#2D3A47]">
                  Weak Areas & Recommendations
                </h2>
              </div>
              {allRecommendations.length === 0 ? (
                <p className="mt-3 text-sm text-[#374151]">
                  No weak areas flagged yet. Complete CBT Practice and an Instructor Mock Driving Test for tailored recommendations.
                </p>
              ) : (
                <ul className="mt-3 space-y-2 text-sm text-[#2D3A47]">
                  {allRecommendations.map((rec) => (
                    <li key={rec} className="flex items-center gap-2">
                      <CheckCircle2 className="h-4 w-4 text-[#A8B58A]" />
                      <span>{rec}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}

        {/* Section 2: CBT Practice */}
        {learnerTab === 'cbt' && (
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <div>
                <h2 className="text-base font-bold text-[#2D3A47]">
                  CBT Practice Quiz ({CBT_QUESTION_BANK.length} Questions)
                </h2>
                <p className="text-xs text-[#374151]">
                  Practice theory questions covering road signs, right of way, and safe driving.
                </p>
              </div>
              {cbtSubmitted && (
                <span className="rounded-full bg-[#A8B58A]/25 px-3 py-1 text-xs font-bold text-[#2D3A47]">
                  Score: {cbtSubmitted?.correctCount}/{cbtSubmitted?.totalQuestions} (
                  {cbtSubmitted?.percentageScore}%)
                </span>
              )}
            </div>

            <form onSubmit={handleSubmitCbt} className="mt-5 space-y-5">
              {CBT_QUESTION_BANK.map((q, idx) => (
                <div
                  key={q.id}
                  className="rounded-xl border border-slate-200 bg-[#FFF7E6]/40 p-4"
                >
                  <p className="text-sm font-semibold text-[#2D3A47]">
                    {idx + 1}. {q.question}{' '}
                    <span className="ml-1 text-xs font-normal text-[#374151]">
                      ({q.topic})
                    </span>
                  </p>
                  <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {q.options.map((opt, optIdx) => {
                      const isSelected = answers[q.id] === optIdx;
                      const isCorrect = cbtSubmitted && optIdx === q.correctIndex;
                      return (
                        <label
                          key={opt}
                          className={`flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-xs transition ${
                            isCorrect
                              ? 'border-[#A8B58A] bg-[#A8B58A]/25 font-semibold text-[#2D3A47]'
                              : isSelected
                                ? 'border-[#B46A72] bg-[#F7C8D3]/35 text-[#2D3A47]'
                                : 'border-slate-200 bg-white text-[#2D3A47]'
                          }`}
                        >
                          <input
                            type="radio"
                            name={q.id}
                            checked={isSelected}
                            onChange={() =>
                              setAnswers((prev) => ({ ...prev, [q.id]: optIdx }))
                            }
                            className="accent-[#B46A72]"
                          />
                          <span>{opt}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              ))}

              <div className="flex justify-end">
                <button
                  type="submit"
                  className="rounded-xl bg-[#B46A72] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#9C565E] cursor-pointer"
                >
                  Submit Practice Answers
                </button>
              </div>
            </form>
          </div>
        )}

        {/* Section 3: Mock Test Results */}
        {learnerTab === 'mock' && (
          <div className="space-y-4">
            {myMockHistory.length === 0 ? (
              <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-[#374151]">
                No instructor mock driving test assessments recorded yet.
              </div>
            ) : (
              myMockHistory.map((m) => (
                <div
                  key={m.id}
                  className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                    <div>
                      <h3 className="text-base font-bold text-[#2D3A47]">
                        Mock Driving Test — {m.testDate}
                      </h3>
                      <p className="text-xs text-[#374151]">
                        Assessed by {m.instructorName} · Course: {m.courseName}
                      </p>
                    </div>
                    <span className="rounded-full bg-[#A8B58A]/25 px-3 py-1 text-sm font-bold text-[#2D3A47]">
                      {m.totalPoints} / 30 ({m.percentageScore}%)
                    </span>
                  </div>

                  <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {SKILL_LABELS.map((s) => (
                      <div
                        key={s.key}
                        className="flex items-center justify-between rounded-xl bg-[#FFF7E6] px-3 py-2 text-xs"
                      >
                        <span className="font-medium text-[#2D3A47]">{s.label}</span>
                        <span className="font-bold text-[#B46A72]">
                          {m.skills[s.key]} / 5
                        </span>
                      </div>
                    ))}
                  </div>

                  <p className="mt-4 rounded-xl border border-slate-100 bg-slate-50 px-3.5 py-2.5 text-xs text-[#2D3A47]">
                    <strong>Instructor Remarks:</strong> {m.remarks}
                  </p>
                </div>
              ))
            )}
          </div>
        )}
      </div>
    );
  }

  // ============================================================================
  // INSTRUCTOR VIEW
  // ============================================================================
  if (role === ROLES.INSTRUCTOR) {
    return (
      <div className="mx-auto max-w-6xl space-y-6">
        <PageHeader
          title="Driver Readiness"
          description="Conduct mock driving test assessments for assigned learners and review previous assessment history."
        />

        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setInstructorTab('assess')}
            className={`rounded-xl px-4 py-2 text-sm font-semibold transition cursor-pointer ${
              instructorTab === 'assess'
                ? 'bg-[#B46A72] text-white'
                : 'border border-slate-200 bg-white text-[#2D3A47]'
            }`}
          >
            Mock Driving Test
          </button>
          <button
            type="button"
            onClick={() => setInstructorTab('history')}
            className={`rounded-xl px-4 py-2 text-sm font-semibold transition cursor-pointer ${
              instructorTab === 'history'
                ? 'bg-[#B46A72] text-white'
                : 'border border-slate-200 bg-white text-[#2D3A47]'
            }`}
          >
            Previous Assessments ({store.mockAssessments.length})
          </button>
        </div>

        {instructorTab === 'assess' ? (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            {/* Learner selector */}
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <h2 className="text-sm font-bold text-[#2D3A47]">
                Assigned Learners ({learners.length})
              </h2>
              <div className="mt-3 space-y-2">
                {learners.map((l) => (
                  <button
                    key={l.id}
                    type="button"
                    onClick={() => setSelectedLearnerEmail(l.email)}
                    className={`w-full rounded-xl border px-3.5 py-2.5 text-left transition cursor-pointer ${
                      selectedLearnerObj?.email === l.email
                        ? 'border-[#B46A72] bg-[#F7C8D3]/35'
                        : 'border-slate-200 bg-[#FFF7E6]/40 hover:bg-[#FFF7E6]'
                    }`}
                  >
                    <p className="text-sm font-semibold text-[#2D3A47]">{l.name}</p>
                    <p className="text-xs text-[#374151]">{l.courseName}</p>
                  </button>
                ))}
              </div>
            </div>

            {/* Skill Assessment Form */}
            <form
              onSubmit={handleSaveAssessment}
              className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-2"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                <div>
                  <h2 className="text-base font-bold text-[#2D3A47]">
                    Mock Driving Test — {selectedLearnerObj?.name || 'Select Learner'}
                  </h2>
                  <p className="text-xs text-[#374151]">
                    Course: {selectedLearnerObj?.courseName || '—'} · Rate each skill from 1 to 5
                  </p>
                </div>
                <span className="rounded-xl bg-[#FFF7E6] px-3 py-1.5 text-xs font-bold text-[#2D3A47]">
                  Total: {liveSkillTotals.totalPoints} / 30 ({liveSkillTotals.percentageScore}%)
                </span>
              </div>

              {saveSuccess && (
                <div className="mt-4 rounded-xl border border-[#A8B58A] bg-[#A8B58A]/20 px-3.5 py-2.5 text-xs font-medium text-[#2D3A47]">
                  {saveSuccess}
                </div>
              )}

              <div className="mt-4 space-y-3">
                {SKILL_LABELS.map((skill) => (
                  <div
                    key={skill.key}
                    className="flex flex-col justify-between gap-2 rounded-xl border border-slate-100 bg-[#FFF7E6]/40 px-4 py-2.5 sm:flex-row sm:items-center"
                  >
                    <span className="text-sm font-medium text-[#2D3A47]">
                      {skill.label}
                    </span>
                    <div className="flex gap-1.5">
                      {[1, 2, 3, 4, 5].map((score) => (
                        <button
                          key={score}
                          type="button"
                          onClick={() =>
                            setSkills((prev) => ({ ...prev, [skill.key]: score }))
                          }
                          className={`h-8 w-8 rounded-full text-xs font-bold transition cursor-pointer ${
                            skills[skill.key] === score
                              ? 'bg-[#A8B58A] text-[#2D3A47] ring-2 ring-[#2D3A47]/20'
                              : 'border border-slate-200 bg-white text-[#374151] hover:bg-slate-50'
                          }`}
                        >
                          {score}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>

              <div className="mt-4">
                <label className="block text-sm font-medium text-[#2D3A47]">
                  Remarks
                </label>
                <textarea
                  rows={3}
                  value={remarks}
                  onChange={(e) => setRemarks(e.target.value)}
                  placeholder="Add strengths, observations, and areas needing practice..."
                  className="mt-1.5 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-[#2D3A47] focus:border-[#B46A72] focus:outline-none"
                />
              </div>

              <div className="mt-4 flex justify-end">
                <button
                  type="submit"
                  className="rounded-xl bg-[#B46A72] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#9C565E] cursor-pointer"
                >
                  Save Assessment
                </button>
              </div>
            </form>
          </div>
        ) : (
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-[#FFF7E6] text-[#2D3A47]">
                    <th className="px-3 py-2.5 font-semibold">Learner</th>
                    <th className="px-3 py-2.5 font-semibold">Course</th>
                    <th className="px-3 py-2.5 font-semibold">Date</th>
                    <th className="px-3 py-2.5 font-semibold">Score</th>
                    <th className="px-3 py-2.5 font-semibold">Remarks</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {store.mockAssessments.map((m) => (
                    <tr key={m.id}>
                      <td className="px-3 py-3 font-medium text-[#2D3A47]">
                        {m.learnerName}
                      </td>
                      <td className="px-3 py-3 text-[#374151]">{m.courseName}</td>
                      <td className="px-3 py-3 text-[#374151]">{m.testDate}</td>
                      <td className="px-3 py-3 font-bold text-[#2D3A47]">
                        {m.totalPoints}/30 ({m.percentageScore}%)
                      </td>
                      <td className="px-3 py-3 text-[#374151]">{m.remarks}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    );
  }

  // ============================================================================
  // ADMIN & STAFF VIEW
  // ============================================================================
  const completedCbtCount = combinedRows.filter((r) => r.cbtScore !== null).length;
  const completedMockCount = combinedRows.filter((r) => r.mockScore !== null).length;
  const readyCount = combinedRows.filter(
    (r) => r.category === 'Ready for Instructor Review'
  ).length;
  const needsTrainingRows = combinedRows.filter(
    (r) =>
      r.category === 'Needs More Practice' ||
      r.category === 'Additional Training Required'
  );
  const displayedRows =
    role === ROLES.STAFF && staffTab === 'attention'
      ? filteredRows.filter(
          (r) =>
            r.category === 'Needs More Practice' ||
            r.category === 'Additional Training Required'
        )
      : filteredRows;

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <PageHeader
        title="Driver Readiness"
        description={
          role === ROLES.ADMIN
            ? 'Monitor learners’ CBT practice scores, mock driving tests, and overall Driver Readiness.'
            : 'Track learner readiness progress and monitor learners who need additional training.'
        }
      />

      {/* Summary Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Total Learners"
          value={combinedRows.length}
          detail="Active directory"
          icon={Users}
          tone="navy"
        />
        <StatCard
          label="Completed CBT"
          value={completedCbtCount}
          detail="Theory practice attempted"
          icon={BookOpen}
          tone="teal"
        />
        <StatCard
          label="Completed Mock Test"
          value={completedMockCount}
          detail="Instructor assessments"
          icon={ClipboardCheck}
          tone="amber"
        />
        <StatCard
          label="Ready for Review"
          value={readyCount}
          detail="Score 85–100"
          icon={Award}
          tone="emerald"
        />
      </div>

      {role === ROLES.STAFF && (
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setStaffTab('progress')}
            className={`rounded-xl px-4 py-2 text-xs font-semibold cursor-pointer ${
              staffTab === 'progress'
                ? 'bg-[#B46A72] text-white'
                : 'border border-slate-200 bg-white text-[#2D3A47]'
            }`}
          >
            All Learner Progress ({filteredRows.length})
          </button>
          <button
            type="button"
            onClick={() => setStaffTab('attention')}
            className={`rounded-xl px-4 py-2 text-xs font-semibold cursor-pointer ${
              staffTab === 'attention'
                ? 'bg-[#B46A72] text-white'
                : 'border border-slate-200 bg-white text-[#2D3A47]'
            }`}
          >
            Needs Additional Training ({needsTrainingRows.length})
          </button>
        </div>
      )}

      {/* Search & Filters */}
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:flex-row">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search learner name or email..."
            className="w-full rounded-xl border border-slate-200 py-2 pl-9 pr-3 text-sm text-[#2D3A47] focus:border-[#B46A72] focus:outline-none"
          />
        </div>
        <select
          value={courseFilter}
          onChange={(e) => setCourseFilter(e.target.value)}
          className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-[#2D3A47]"
        >
          <option value="all">All Courses</option>
          {courses.map((c) => (
            <option key={c.id} value={c.title}>
              {c.title}
            </option>
          ))}
        </select>
        <select
          value={readinessFilter}
          onChange={(e) => setReadinessFilter(e.target.value)}
          className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-[#2D3A47]"
        >
          <option value="all">All Readiness</option>
          <option value="Ready for Instructor Review">Ready for Instructor Review</option>
          <option value="Almost Ready">Almost Ready</option>
          <option value="Needs More Practice">Needs More Practice</option>
          <option value="Additional Training Required">Additional Training Required</option>
        </select>
      </div>

      {/* Table */}
      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-slate-200 bg-[#FFF7E6] text-xs uppercase text-[#2D3A47]">
              <th className="px-4 py-3 font-semibold">Learner</th>
              <th className="px-4 py-3 font-semibold">Course</th>
              <th className="px-4 py-3 font-semibold">CBT Score</th>
              <th className="px-4 py-3 font-semibold">Mock Test Score</th>
              <th className="px-4 py-3 font-semibold">Driver Readiness</th>
              <th className="px-4 py-3 font-semibold">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {displayedRows.map((row) => (
              <tr key={row.learnerId} className="hover:bg-[#FFF7E6]/40">
                <td className="px-4 py-3">
                  <p className="font-medium text-[#2D3A47]">{row.name}</p>
                  <p className="text-xs text-[#374151]">{row.email}</p>
                </td>
                <td className="px-4 py-3 text-xs font-medium text-[#2D3A47]">
                  {row.courseName}
                </td>
                <td className="px-4 py-3 text-xs font-semibold text-[#2D3A47]">
                  {row.cbtScore !== null ? `${row.cbtScore}%` : 'Not Attempted'}
                </td>
                <td className="px-4 py-3 text-xs font-semibold text-[#2D3A47]">
                  {row.mockScore !== null ? `${row.mockScore}%` : 'Not Assessed'}
                </td>
                <td className="px-4 py-3">
                  <span
                    className={`inline-block rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
                      CATEGORY_BADGE[row.category]
                    }`}
                  >
                    {row.readinessScore !== null ? `${row.readinessScore}% · ` : ''}
                    {row.category}
                  </span>
                </td>
                <td className="px-4 py-3">
                  <button
                    type="button"
                    onClick={() => setViewingLearner(row)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-[#2D3A47] hover:bg-slate-50 cursor-pointer"
                  >
                    <Eye className="h-3.5 w-3.5" />
                    <span>View</span>
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Learner Readiness Detail Modal */}
      <Modal
        isOpen={Boolean(viewingLearner)}
        onClose={() => setViewingLearner(null)}
        title={viewingLearner ? `${viewingLearner.name} — Driver Readiness` : ''}
        subtitle={viewingLearner ? `${viewingLearner.courseName} · ${viewingLearner.email}` : undefined}
        maxWidthClass="max-w-2xl"
      >
        {viewingLearner && (
          <div className="space-y-4 text-sm text-[#2D3A47]">
            <div className="grid grid-cols-3 gap-3 rounded-xl bg-[#FFF7E6] p-4">
              <div>
                <p className="text-xs text-[#374151]">CBT Score (40%)</p>
                <p className="text-lg font-bold">
                  {viewingLearner.cbtScore !== null ? `${viewingLearner.cbtScore}%` : '—'}
                </p>
              </div>
              <div>
                <p className="text-xs text-[#374151]">Mock Test (60%)</p>
                <p className="text-lg font-bold">
                  {viewingLearner.mockScore !== null ? `${viewingLearner.mockScore}%` : '—'}
                </p>
              </div>
              <div>
                <p className="text-xs text-[#374151]">Driver Readiness</p>
                <p className="text-lg font-bold text-[#B46A72]">
                  {viewingLearner.readinessScore !== null
                    ? `${viewingLearner.readinessScore}%`
                    : '—'}
                </p>
              </div>
            </div>

            {viewingLearner.latestMock ? (
              <div className="space-y-2 rounded-xl border border-slate-200 p-4">
                <p className="text-xs font-semibold uppercase text-[#374151]">
                  Latest Instructor Mock Test ({viewingLearner.latestMock.testDate} ·{' '}
                  {viewingLearner.latestMock.instructorName})
                </p>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  {SKILL_LABELS.map((s) => (
                    <div key={s.key} className="flex justify-between rounded-lg bg-slate-50 px-2.5 py-1.5">
                      <span>{s.label}</span>
                      <span className="font-bold">{viewingLearner.latestMock!.skills[s.key]}/5</span>
                    </div>
                  ))}
                </div>
                <p className="pt-1 text-xs text-[#374151]">
                  <strong>Remarks:</strong> {viewingLearner.latestMock.remarks}
                </p>
              </div>
            ) : (
              <p className="text-xs text-[#374151]">
                No mock driving test recorded for this learner yet.
              </p>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
