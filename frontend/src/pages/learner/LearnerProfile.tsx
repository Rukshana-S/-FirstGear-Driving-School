import { useEffect, useState } from 'react';
import EmptyState from '../../components/common/EmptyState';
import PageHeader from '../../components/common/PageHeader';
import StatusBadge from '../../components/common/StatusBadge';
import { useAuth } from '../../context/AuthContext';
import { getLearnerByUserId, getUserById } from '../../data/csvQueries';
import { FIRSTGEAR_SYNC_EVENT, loadLearners } from '../../data/firstgearStore';

export default function LearnerProfile() {
  const { user } = useAuth();
  const [liveLearners, setLiveLearners] = useState(() => loadLearners());

  useEffect(() => {
    const onSync = () => setLiveLearners(loadLearners());
    window.addEventListener(FIRSTGEAR_SYNC_EVENT, onSync);
    return () => window.removeEventListener(FIRSTGEAR_SYNC_EVENT, onSync);
  }, []);

  const liveLearner = user
    ? liveLearners.find((l) => l.email.toLowerCase() === user.email.toLowerCase())
    : null;
  const csvLearner = user ? getLearnerByUserId(user.id) : null;
  const csvUser = user ? getUserById(user.id) : null;

  if (!liveLearner && !csvLearner && !user) {
    return (
      <div className="mx-auto max-w-3xl rounded-xl border border-slate-200 bg-white p-6">
        <EmptyState title="Learner profile not found" />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader
        title="My Profile"
        description="Your personal and emergency contact details from your FirstGear account."
      />

      <div className="space-y-5 rounded-xl border border-slate-200/90 bg-white p-6 shadow-xs">
        <div className="flex items-center justify-between border-b border-slate-100 pb-4">
          <div>
            <h3 className="text-lg font-semibold text-[#2D3A47]">
              {liveLearner?.name || csvUser?.name || user?.name}
            </h3>
            <p className="text-xs text-[#374151]">
              {liveLearner?.email || csvUser?.email || user?.email}
            </p>
          </div>
          <StatusBadge
            label={liveLearner?.accountStatus || 'Active'}
            tone="emerald"
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <p className="text-xs text-[#374151]">Email</p>
            <p className="mt-0.5 text-sm font-medium text-[#2D3A47]">
              {liveLearner?.email || csvUser?.email || user?.email}
            </p>
          </div>
          <div>
            <p className="text-xs text-[#374151]">Phone</p>
            <p className="mt-0.5 text-sm font-medium text-[#2D3A47]">
              {liveLearner?.phone || csvUser?.phone || user?.phone || '—'}
            </p>
          </div>
          <div>
            <p className="text-xs text-[#374151]">Enrolled Course</p>
            <p className="mt-0.5 text-sm font-medium text-[#2D3A47]">
              {liveLearner?.courseName || '—'}
            </p>
          </div>
          <div>
            <p className="text-xs text-[#374151]">Address</p>
            <p className="mt-0.5 text-sm font-medium text-[#2D3A47]">
              {liveLearner?.address || csvLearner?.address || '—'}
            </p>
          </div>
          <div>
            <p className="text-xs text-[#374151]">Emergency / Guardian Name</p>
            <p className="mt-0.5 text-sm font-medium text-[#2D3A47]">
              {liveLearner?.emergencyContact?.name || csvLearner?.guardian_name || '—'}
            </p>
          </div>
          <div>
            <p className="text-xs text-[#374151]">Emergency / Guardian Phone</p>
            <p className="mt-0.5 text-sm font-medium text-[#2D3A47]">
              {liveLearner?.emergencyContact?.phone || csvLearner?.guardian_phone || '—'}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
