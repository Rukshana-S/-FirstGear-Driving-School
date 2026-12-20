import { useEffect, useMemo, useState } from 'react';
import EmptyState from '../../components/common/EmptyState';
import PageHeader from '../../components/common/PageHeader';
import StatusBadge from '../../components/common/StatusBadge';
import type { BadgeTone } from '../../components/common/StatusBadge';
import { useAuth } from '../../context/AuthContext';
import {
  getLearnerByUserId,
  getLicencesForLearner,
} from '../../data/csvQueries';
import {
  FIRSTGEAR_SYNC_EVENT,
  loadLearners,
  loadLicences,
} from '../../data/firstgearStore';
import type { CsvTestResult } from '../../types/csv';

const RESULT_TONE: Record<CsvTestResult, BadgeTone> = {
  PASS: 'emerald',
  PENDING: 'amber',
  NOT_BOOKED: 'slate',
  FAIL: 'rose',
};

export default function LearnerLicences() {
  const { user } = useAuth();
  const [liveLearners, setLiveLearners] = useState(() => loadLearners());
  const [liveLicences, setLiveLicences] = useState(() => loadLicences());

  useEffect(() => {
    const onSync = () => {
      setLiveLearners(loadLearners());
      setLiveLicences(loadLicences());
    };
    window.addEventListener(FIRSTGEAR_SYNC_EVENT, onSync);
    return () => window.removeEventListener(FIRSTGEAR_SYNC_EVENT, onSync);
  }, []);

  const liveLearner = user
    ? liveLearners.find((l) => l.email.toLowerCase() === user.email.toLowerCase())
    : null;
  const learner = user ? getLearnerByUserId(user.id) : null;

  const licences = useMemo(
    () => (learner ? getLicencesForLearner(learner.id) : []),
    [learner]
  );

  if (liveLearner) {
    const myLics = liveLicences.filter(
      (lic) => lic.learnerName.toLowerCase() === liveLearner.name.toLowerCase()
    );
    return (
      <div className="mx-auto max-w-5xl space-y-6">
        <PageHeader
          title="Licence Details"
          description="Your driving licence application and test schedule status."
        />
        <div className="rounded-xl border border-slate-200 bg-white p-6">
          <div className="grid grid-cols-1 gap-4 text-sm sm:grid-cols-3">
            <div>
              <p className="text-xs text-[#374151]">Licence Status</p>
              <p className="mt-1 font-semibold text-[#2D3A47]">{liveLearner.licenceStatus}</p>
            </div>
            <div>
              <p className="text-xs text-[#374151]">Licence / Permit Number</p>
              <p className="mt-1 font-semibold text-[#2D3A47]">
                {liveLearner.licenceNumber || 'Not Assigned'}
              </p>
            </div>
            <div>
              <p className="text-xs text-[#374151]">Scheduled Test Date</p>
              <p className="mt-1 font-semibold text-[#2D3A47]">
                {liveLearner.testDate || myLics[0]?.testDate || 'Not Scheduled'}
              </p>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (!learner) {
    return (
      <div className="mx-auto max-w-4xl rounded-xl border border-slate-200 bg-white p-6">
        <EmptyState title="Learner profile not found" />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <PageHeader
        title="Licence Details"
        description="Your learner licence numbers, validity dates, and test results."
      />

      {licences.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white">
          <EmptyState
            title="No licence records found"
            description="No licence record is currently linked to your profile."
          />
        </div>
      ) : (
        <div className="space-y-4">
          {licences.map((lic) => (
            <div
              key={lic.id}
              className="rounded-xl border border-slate-200/90 bg-white p-6 shadow-xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
                <div>
                  <p className="text-xs text-[#374151]">Licence Number</p>
                  <h3 className="text-lg font-semibold text-[#2D3A47]">
                    {lic.licence_number}
                  </h3>
                </div>
                <StatusBadge
                  label={`Test Result: ${lic.test_result}`}
                  tone={RESULT_TONE[lic.test_result]}
                  dot
                />
              </div>

              <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <p className="text-xs text-[#374151]">Issue Date</p>
                  <p className="mt-0.5 text-sm font-medium text-[#2D3A47]">
                    {lic.issue_date || '—'}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-[#374151]">Expiry Date</p>
                  <p className="mt-0.5 text-sm font-medium text-[#2D3A47]">
                    {lic.expiry_date || '—'}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-[#374151]">Test Date</p>
                  <p className="mt-0.5 text-sm font-medium text-[#2D3A47]">
                    {lic.test_date || '—'}
                  </p>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
