import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { AlertTriangle, ShieldCheck } from 'lucide-react';
import Modal from '../common/Modal';
import type {
  LearnerAccountStatus,
  LearnerLicenceStatus,
  LearnerPaymentStatus,
  LearnerRecord,
  TrainingAccess,
} from '../../types/admin';

export type LearnerActionPayload =
  | { type: 'training'; targetStatus: TrainingAccess; reason: string }
  | { type: 'payment'; paymentStatus: LearnerPaymentStatus }
  | { type: 'licence'; licenceStatus: LearnerLicenceStatus }
  | { type: 'account'; accountStatus: LearnerAccountStatus };

interface LearnerActionModalProps {
  isOpen: boolean;
  learner: LearnerRecord | null;
  actionType: 'training' | 'payment' | 'licence' | 'account' | null;
  onClose: () => void;
  onConfirm: (payload: LearnerActionPayload) => void;
}

export default function LearnerActionModal({
  isOpen,
  learner,
  actionType,
  onClose,
  onConfirm,
}: LearnerActionModalProps) {
  const [trainingTarget, setTrainingTarget] = useState<TrainingAccess>('Allowed');
  const [reason, setReason] = useState('');
  const [paymentStatus, setPaymentStatus] =
    useState<LearnerPaymentStatus>('Paid');
  const [licenceStatus, setLicenceStatus] =
    useState<LearnerLicenceStatus>('Not Applied');
  const [accountStatus, setAccountStatus] =
    useState<LearnerAccountStatus>('Active');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isOpen || !learner) return;
    setTrainingTarget(
      learner.trainingAccess === 'Allowed' ? 'On Hold' : 'Allowed'
    );
    setReason('');
    setPaymentStatus(learner.paymentStatus);
    setLicenceStatus(learner.licenceStatus);
    setAccountStatus(
      learner.accountStatus === 'Active' ? 'Inactive' : 'Active'
    );
    setError('');
  }, [isOpen, learner, actionType]);

  if (!isOpen || !learner || !actionType) return null;

  const titles: Record<NonNullable<typeof actionType>, string> = {
    training: 'Update Training Eligibility',
    payment: 'Update Payment Status',
    licence: 'Update Licence Status',
    account:
      learner.accountStatus === 'Active'
        ? 'Deactivate Learner Account'
        : 'Activate Learner Account',
  };

  const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (actionType === 'training') {
      if (!reason.trim()) {
        setError('Please provide a reason for this training eligibility change.');
        return;
      }
      onConfirm({
        type: 'training',
        targetStatus: trainingTarget,
        reason: reason.trim(),
      });
      return;
    }
    if (actionType === 'payment') {
      onConfirm({ type: 'payment', paymentStatus });
      return;
    }
    if (actionType === 'licence') {
      onConfirm({ type: 'licence', licenceStatus });
      return;
    }
    onConfirm({ type: 'account', accountStatus });
  };

  const isPartialOrUnpaidException =
    actionType === 'training' &&
    trainingTarget === 'Allowed' &&
    learner.paymentStatus !== 'Paid';

  return (
    <Modal
      isOpen={isOpen}
      title={titles[actionType]}
      subtitle={learner.name}
      onClose={onClose}
      maxWidthClass="max-w-md"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {actionType === 'training' && (
          <>
            <div>
              <label className="block text-sm font-medium text-[#2D3A47]">
                Training Eligibility
              </label>
              <select
                value={trainingTarget}
                onChange={(e) =>
                  setTrainingTarget(e.target.value as TrainingAccess)
                }
                className="mt-1.5 block w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-[#B46A72] focus:outline-none"
              >
                <option value="Allowed">Allowed</option>
                <option value="On Hold">On Hold</option>
              </select>
            </div>

            {isPartialOrUnpaidException && (
              <div className="flex items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50/70 p-3 text-xs text-amber-800">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                <span>
                  Payment status is <strong>{learner.paymentStatus}</strong>.
                  Approving training will be recorded as an Admin exception and
                  will not be overwritten by future payment updates.
                </span>
              </div>
            )}

            <div>
              <label className="block text-sm font-medium text-[#2D3A47]">
                Reason *
              </label>
              <textarea
                rows={3}
                value={reason}
                onChange={(e) => {
                  setReason(e.target.value);
                  if (error) setError('');
                }}
                placeholder={
                  trainingTarget === 'Allowed'
                    ? 'e.g. Installment plan approved by management...'
                    : 'e.g. Placed on hold pending document verification...'
                }
                className="mt-1.5 block w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#B46A72] focus:outline-none"
              />
              {error && <p className="mt-1 text-xs text-rose-600">{error}</p>}
            </div>
          </>
        )}

        {actionType === 'payment' && (
          <div className="space-y-3">
            <div>
              <label className="block text-sm font-medium text-[#2D3A47]">
                New Payment Status
              </label>
              <select
                value={paymentStatus}
                onChange={(e) =>
                  setPaymentStatus(e.target.value as LearnerPaymentStatus)
                }
                className="mt-1.5 block w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-[#B46A72] focus:outline-none"
              >
                <option value="Paid">Paid</option>
                <option value="Partial">Partial</option>
                <option value="Pending">Pending</option>
                <option value="Overdue">Overdue</option>
              </select>
            </div>
            {learner.trainingPermissionManualOverride && (
              <p className="rounded-lg bg-slate-50 p-3 text-xs text-[#2D3A47]">
                Note: This learner has a manually configured training
                permission ({learner.trainingAccess}). Updating payment status
                will not override it.
              </p>
            )}
          </div>
        )}

        {actionType === 'licence' && (
          <div>
            <label className="block text-sm font-medium text-[#2D3A47]">
              New Licence Status
            </label>
            <select
              value={licenceStatus}
              onChange={(e) =>
                setLicenceStatus(e.target.value as LearnerLicenceStatus)
              }
              className="mt-1.5 block w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-[#B46A72] focus:outline-none"
            >
              <option value="Not Applied">Not Applied</option>
              <option value="Applied">Applied</option>
              <option value="Test Scheduled">Test Scheduled</option>
              <option value="Passed">Passed</option>
              <option value="Failed">Failed</option>
              <option value="Issued">Issued</option>
            </select>
          </div>
        )}

        {actionType === 'account' && (
          <div className="flex items-start gap-3 rounded-lg border border-amber-200 bg-amber-50/70 p-3.5 text-sm text-amber-900">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
            <div>
              <p className="font-medium">
                Confirm setting account status to {accountStatus}?
              </p>
              <p className="mt-1 text-xs text-amber-800">
                Account status is independent of training eligibility and
                payment status.
              </p>
            </div>
          </div>
        )}

        <div className="flex justify-end gap-2.5 border-t border-slate-100 pt-4">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-[#2D3A47] hover:bg-slate-50 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="rounded-lg bg-[#B46A72] px-4 py-2 text-sm font-medium text-white hover:bg-[#9C565E] cursor-pointer"
          >
            Confirm Update
          </button>
        </div>
      </form>
    </Modal>
  );
}
