import { useState } from 'react';
import {
  CheckCircle2,
  Clock,
  ShieldCheck,
  UserCheck,
  UserX,
} from 'lucide-react';
import Modal from '../common/Modal';
import StatusBadge from '../common/StatusBadge';
import type { BadgeTone } from '../common/StatusBadge';
import { loadLearnerAttendance } from '../../data/attendanceStore';
import { loadBookings, loadPayments } from '../../data/firstgearStore';
import {
  loadLearnerAssignmentsMap,
  loadLearnerPrefsMap,
} from '../../data/learnerPreferencesStore';
import type {
  LearnerAccountStatus,
  LearnerLicenceStatus,
  LearnerPaymentStatus,
  LearnerRecord,
  TrainingAccess,
} from '../../types/admin';

type ProfileTab =
  | 'overview'
  | 'personal'
  | 'course'
  | 'bookings'
  | 'payments'
  | 'licence'
  | 'activity';

interface LearnerProfileModalProps {
  learner: LearnerRecord | null;
  canOverrideTraining?: boolean;
  canToggleAccount?: boolean;
  onClose: () => void;
  onRequestAction: (
    learner: LearnerRecord,
    action: 'training' | 'payment' | 'licence' | 'account'
  ) => void;
}

export const PAYMENT_TONES: Record<LearnerPaymentStatus, BadgeTone> = {
  Paid: 'emerald',
  Partial: 'amber',
  Pending: 'slate',
  Overdue: 'rose',
};

export const LICENCE_TONES: Record<LearnerLicenceStatus, BadgeTone> = {
  'Not Applied': 'slate',
  Applied: 'sky',
  'Test Scheduled': 'amber',
  Passed: 'emerald',
  Failed: 'rose',
  Issued: 'teal',
};

export const TRAINING_TONES: Record<TrainingAccess, BadgeTone> = {
  Allowed: 'emerald',
  'On Hold': 'amber',
};

export const ACCOUNT_TONES: Record<LearnerAccountStatus, BadgeTone> = {
  Active: 'teal',
  Inactive: 'slate',
};

export default function LearnerProfileModal({
  learner,
  canOverrideTraining = false,
  canToggleAccount = false,
  onClose,
  onRequestAction,
}: LearnerProfileModalProps) {
  const [activeTab, setActiveTab] = useState<ProfileTab>('overview');

  if (!learner) return null;

  const progressPct = Math.round(
    (learner.lessonsCompleted / Math.max(learner.totalLessons, 1)) * 100
  );
  const outstandingBalance = Math.max(learner.totalFee - learner.amountPaid, 0);

  const learnerBookings = loadBookings().filter(
    (b) => b.learnerName === learner.name
  );
  const learnerPayments = loadPayments().filter(
    (p) => p.learnerName === learner.name
  );
  const learnerAttendanceRecords = loadLearnerAttendance().filter(
    (att) =>
      att.learnerId === learner.id ||
      att.learnerName.toLowerCase() === learner.name.toLowerCase()
  );

  const tabs: { id: ProfileTab; label: string }[] = [
    { id: 'overview', label: 'Overview' },
    { id: 'personal', label: 'Personal Info' },
    { id: 'course', label: 'Course & Enrolment' },
    { id: 'bookings', label: 'Bookings & Lessons' },
    { id: 'payments', label: 'Payments' },
    { id: 'licence', label: 'Licence & Documents' },
    { id: 'activity', label: 'Activity History' },
  ];

  return (
    <Modal
      isOpen={Boolean(learner)}
      title={learner.name}
      subtitle={`Enrolled ${learner.enrolledDate}`}
      onClose={onClose}
      maxWidthClass="max-w-3xl"
    >
      <div className="space-y-5">
        {/* Tabs */}
        <div className="flex flex-wrap gap-1.5 border-b border-slate-100 pb-3">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                activeTab === tab.id
                  ? 'bg-[#2D3A47] text-white'
                  : 'bg-slate-100 text-[#2D3A47] hover:bg-slate-200/70'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* 1. Overview */}
        {activeTab === 'overview' && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-xl border border-slate-200/80 bg-[#FFF7E6] p-3.5">
                <p className="text-xs text-[#374151]">Course Progress</p>
                <p className="mt-1 text-lg font-semibold text-[#2D3A47]">
                  {learner.lessonsCompleted} / {learner.totalLessons}
                </p>
                <p className="text-[11px] text-[#374151]">
                  {progressPct}% completed
                </p>
              </div>

              <div className="rounded-xl border border-slate-200/80 bg-[#FFF7E6] p-3.5">
                <p className="text-xs text-[#374151]">Outstanding Balance</p>
                <p className="mt-1 text-lg font-semibold text-[#2D3A47]">
                  ₹{outstandingBalance.toLocaleString()}
                </p>
                <div className="mt-1">
                  <StatusBadge
                    label={learner.paymentStatus}
                    tone={PAYMENT_TONES[learner.paymentStatus]}
                  />
                </div>
              </div>

              <div className="rounded-xl border border-slate-200/80 bg-[#FFF7E6] p-3.5">
                <p className="text-xs text-[#374151]">Training Eligibility</p>
                <div className="mt-1.5">
                  <StatusBadge
                    label={learner.trainingAccess}
                    tone={TRAINING_TONES[learner.trainingAccess]}
                    dot
                  />
                </div>
                <p className="mt-1.5 text-[11px] text-[#374151]">
                  {learner.trainingPermissionManualOverride
                    ? 'Manual Admin override'
                    : 'Rule-based'}
                </p>
              </div>

              <div className="rounded-xl border border-slate-200/80 bg-[#FFF7E6] p-3.5">
                <p className="text-xs text-[#374151]">Account &amp; Licence</p>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  <StatusBadge
                    label={learner.accountStatus}
                    tone={ACCOUNT_TONES[learner.accountStatus]}
                  />
                  <StatusBadge
                    label={learner.licenceStatus}
                    tone={LICENCE_TONES[learner.licenceStatus]}
                  />
                </div>
              </div>
            </div>

            {/* Primary Instructor & Training Preferences */}
            {(() => {
              const prefs =
                learner.trainingPreferences ||
                loadLearnerPrefsMap()[learner.id];
              const assignment = loadLearnerAssignmentsMap()[learner.id];
              const primaryName =
                learner.primaryInstructorName ||
                assignment?.instructorName ||
                'Not assigned yet';
              return (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 rounded-xl border border-slate-200/80 bg-[#FFF7E6]/60 p-4 text-xs text-[#2D3A47]">
                  <div>
                    <p className="font-bold uppercase tracking-wider text-[#B46A72]">
                      Primary Instructor
                    </p>
                    <p className="mt-1 font-semibold text-sm">{primaryName}</p>
                  </div>
                  <div>
                    <p className="font-bold uppercase tracking-wider text-[#B46A72]">
                      Training Preferences
                    </p>
                    {prefs ? (
                      <p className="mt-1">
                        {prefs.preferredDays.join(', ')} ·{' '}
                        {prefs.preferredTimePeriods.join(', ')} ·{' '}
                        {prefs.lessonsPerWeek}/wk
                      </p>
                    ) : (
                      <p className="mt-1 text-[#2D3A47]/70">Not specified</p>
                    )}
                  </div>
                </div>
              );
            })()}

            {/* Training Eligibility Detail Box */}
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-start gap-2.5">
                  <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#B46A72]" />
                  <div>
                    <p className="text-sm font-semibold text-[#2D3A47]">
                      Training Permission: {learner.trainingAccess}
                    </p>
                    {learner.trainingApproval ? (
                      <p className="mt-0.5 text-xs text-[#2D3A47]">
                        {learner.trainingApproval.reason} —{' '}
                        <span className="text-[#374151]">
                          {learner.trainingApproval.approvedBy} on{' '}
                          {learner.trainingApproval.approvedAt}
                        </span>
                      </p>
                    ) : (
                      <p className="mt-0.5 text-xs text-[#374151]">
                        {learner.paymentStatus === 'Paid'
                          ? 'Eligible based on full payment.'
                          : 'Placed On Hold until full payment or Admin approval.'}
                      </p>
                    )}
                  </div>
                </div>

                {canOverrideTraining && (
                  <button
                    type="button"
                    onClick={() => onRequestAction(learner, 'training')}
                    className="shrink-0 rounded-lg border border-slate-200 bg-[#FFF7E6] px-3 py-1.5 text-xs font-medium text-[#2D3A47] hover:border-[#B46A72] cursor-pointer"
                  >
                    Change Eligibility
                  </button>
                )}
              </div>
            </div>

            {/* Quick Actions */}
            <div className="flex flex-wrap gap-2 border-t border-slate-100 pt-3">
              <button
                type="button"
                onClick={() => onRequestAction(learner, 'payment')}
                className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Update Payment Status
              </button>
              <button
                type="button"
                onClick={() => onRequestAction(learner, 'licence')}
                className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Update Licence Status
              </button>
              {canToggleAccount && (
                <button
                  type="button"
                  onClick={() => onRequestAction(learner, 'account')}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  {learner.accountStatus === 'Active' ? (
                    <>
                      <UserX className="h-3.5 w-3.5 text-rose-600" />
                      <span>Deactivate Account</span>
                    </>
                  ) : (
                    <>
                      <UserCheck className="h-3.5 w-3.5 text-[#B46A72]" />
                      <span>Activate Account</span>
                    </>
                  )}
                </button>
              )}
            </div>
          </div>
        )}

        {/* 2. Personal Information */}
        {activeTab === 'personal' && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-4 rounded-xl bg-[#FFF7E6] p-4 sm:grid-cols-2">
              <div>
                <p className="text-xs text-[#374151]">Full Name</p>
                <p className="text-sm font-medium text-[#2D3A47]">
                  {learner.name}
                </p>
              </div>
              <div>
                <p className="text-xs text-[#374151]">Learner ID</p>
                <p className="text-sm font-medium text-[#2D3A47]">
                  {learner.id}
                </p>
              </div>
              <div>
                <p className="text-xs text-[#374151]">Email</p>
                <p className="text-sm font-medium text-[#2D3A47]">
                  {learner.email}
                </p>
              </div>
              <div>
                <p className="text-xs text-[#374151]">Phone</p>
                <p className="text-sm font-medium text-[#2D3A47]">
                  {learner.phone}
                </p>
              </div>
              <div className="sm:col-span-2">
                <p className="text-xs text-[#374151]">Address</p>
                <p className="text-sm font-medium text-[#2D3A47]">
                  {learner.address || 'Not provided'}
                </p>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 p-4">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#374151]">
                Emergency Contact
              </p>
              <div className="mt-2.5 grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <p className="text-xs text-[#374151]">Name</p>
                  <p className="text-sm font-medium text-[#2D3A47]">
                    {learner.emergencyContact.name || 'Not provided'}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-[#374151]">Relationship</p>
                  <p className="text-sm font-medium text-[#2D3A47]">
                    {learner.emergencyContact.relation || '—'}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-[#374151]">Phone</p>
                  <p className="text-sm font-medium text-[#2D3A47]">
                    {learner.emergencyContact.phone || '—'}
                  </p>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* 3. Course & Enrolment */}
        {activeTab === 'course' && (
          <div className="space-y-4 rounded-xl bg-[#FFF7E6] p-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <p className="text-xs text-[#374151]">Enrolled Course</p>
                <p className="text-sm font-semibold text-[#2D3A47]">
                  {learner.courseName}
                </p>
              </div>
              <div>
                <p className="text-xs text-[#374151]">Enrolment Date</p>
                <p className="text-sm font-medium text-[#2D3A47]">
                  {learner.enrolledDate}
                </p>
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-[#2D3A47]">
                  Lesson Progress
                </span>
                <span className="font-semibold text-[#B46A72]">
                  {learner.lessonsCompleted} / {learner.totalLessons} lessons (
                  {progressPct}%)
                </span>
              </div>
              <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-slate-200">
                <div
                  className="h-full rounded-full bg-[#B46A72]"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            </div>
          </div>
        )}

        {/* 4. Bookings & Lessons */}
        {activeTab === 'bookings' && (
          <div className="space-y-2.5">
            {learnerBookings.length === 0 ? (
              <p className="text-sm text-[#374151]">
                No bookings recorded for this learner yet.
              </p>
            ) : (
              learnerBookings.map((b) => (
                <div
                  key={b.id}
                  className="flex items-center justify-between rounded-lg border border-slate-200 p-3 text-sm"
                >
                  <div>
                    <p className="font-medium text-[#2D3A47]">{b.lessonType}</p>
                    <p className="text-xs text-[#374151]">
                      {b.date} at {b.time} · {b.instructorName} ({b.vehicleLabel})
                    </p>
                  </div>
                  <StatusBadge label={b.status} tone="teal" />
                </div>
              ))
            )}

            <div className="pt-2">
              <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-[#374151]">
                Lesson Attendance History ({learnerAttendanceRecords.length})
              </p>
              {learnerAttendanceRecords.length === 0 ? (
                <p className="text-xs text-[#374151]">
                  No lesson attendance records marked yet.
                </p>
              ) : (
                <div className="space-y-2">
                  {learnerAttendanceRecords.map((att) => (
                    <div
                      key={att.id}
                      className="flex items-center justify-between rounded-lg border border-slate-200 bg-[#FFF7E6]/50 p-2.5 text-xs"
                    >
                      <div>
                        <p className="font-medium text-[#2D3A47]">
                          {att.courseName} · {att.lessonTime}
                        </p>
                        <p className="text-[#374151]">
                          {att.attendanceDate}
                          {att.remarks ? ` · ${att.remarks}` : ''}
                        </p>
                      </div>
                      <StatusBadge
                        label={att.status}
                        tone={
                          att.status === 'PRESENT'
                            ? 'emerald'
                            : att.status === 'LATE'
                              ? 'amber'
                              : 'rose'
                        }
                      />
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* 5. Payments */}
        {activeTab === 'payments' && (
          <div className="space-y-4">
            <div className="grid grid-cols-3 gap-3 rounded-xl bg-[#FFF7E6] p-4 text-sm">
              <div>
                <p className="text-xs text-[#374151]">Total Fee</p>
                <p className="font-semibold text-[#2D3A47]">
                  ₹{learner.totalFee}
                </p>
              </div>
              <div>
                <p className="text-xs text-[#374151]">Amount Paid</p>
                <p className="font-semibold text-emerald-700">
                  ₹{learner.amountPaid}
                </p>
              </div>
              <div>
                <p className="text-xs text-[#374151]">Outstanding</p>
                <p className="font-semibold text-rose-700">
                  ₹{outstandingBalance}
                </p>
              </div>
            </div>

            <div className="space-y-2">
              {learnerPayments.length === 0 ? (
                <p className="text-sm text-[#374151]">
                  No individual payment transactions logged yet.
                </p>
              ) : (
                learnerPayments.map((p) => (
                  <div
                    key={p.id}
                    className="flex items-center justify-between rounded-lg border border-slate-200 p-3 text-sm"
                  >
                    <div>
                      <p className="font-medium text-[#2D3A47]">
                        ₹{p.amountPaid} paid ({p.method})
                      </p>
                      <p className="text-xs text-[#374151]">
                        {p.date} · {p.id}
                      </p>
                    </div>
                    <StatusBadge label={p.status} tone="amber" />
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {/* 6. Licence & Documents */}
        {activeTab === 'licence' && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-4 rounded-xl bg-[#FFF7E6] p-4 sm:grid-cols-3">
              <div>
                <p className="text-xs text-[#374151]">Licence Status</p>
                <div className="mt-1">
                  <StatusBadge
                    label={learner.licenceStatus}
                    tone={LICENCE_TONES[learner.licenceStatus]}
                  />
                </div>
              </div>
              <div>
                <p className="text-xs text-[#374151]">Permit / Licence #</p>
                <p className="mt-1 text-sm font-medium text-[#2D3A47]">
                  {learner.licenceNumber || 'Not yet issued'}
                </p>
              </div>
              <div>
                <p className="text-xs text-[#374151]">Scheduled Test</p>
                <p className="mt-1 text-sm font-medium text-[#2D3A47]">
                  {learner.testDate || 'Not scheduled'}
                </p>
              </div>
            </div>

            <div className="space-y-2">
              {learner.documents.map((doc) => (
                <div
                  key={doc.name}
                  className="flex items-center justify-between rounded-lg border border-slate-200 p-3 text-sm"
                >
                  <span className="font-medium text-[#2D3A47]">{doc.name}</span>
                  {doc.verified ? (
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
                      <CheckCircle2 className="h-4 w-4" />
                      Verified
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-700">
                      <Clock className="h-4 w-4" />
                      Pending
                    </span>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* 7. Activity History */}
        {activeTab === 'activity' && (
          <div className="space-y-2">
            {learner.activityHistory.length === 0 ? (
              <p className="text-sm text-[#374151]">
                No activity recorded yet.
              </p>
            ) : (
              learner.activityHistory.map((act) => (
                <div
                  key={act.id}
                  className="flex items-start justify-between gap-4 rounded-lg border border-slate-200 bg-[#FFF7E6] p-3 text-sm"
                >
                  <div>
                    <p className="font-medium text-[#2D3A47]">{act.action}</p>
                    <p className="text-xs text-[#374151]">By {act.actor}</p>
                  </div>
                  <span className="shrink-0 text-xs text-[#374151]">
                    {act.date}
                  </span>
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </Modal>
  );
}
