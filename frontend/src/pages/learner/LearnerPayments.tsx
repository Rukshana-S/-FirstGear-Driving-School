import { useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  CreditCard,
  Eye,
  Info,
  Printer,
  Receipt,
  RefreshCw,
  Wallet,
} from 'lucide-react';
import ContentCard from '../../components/common/ContentCard';
import DataTable from '../../components/common/DataTable';
import type { TableColumn } from '../../components/common/DataTable';
import EmptyState from '../../components/common/EmptyState';
import Modal from '../../components/common/Modal';
import PageHeader from '../../components/common/PageHeader';
import StatCard from '../../components/common/StatCard';
import StatusBadge from '../../components/common/StatusBadge';
import type { BadgeTone } from '../../components/common/StatusBadge';
import {
  useLearnerPortalData,
  type LearnerDbPayment,
} from '../../hooks/useLearnerPortalData';

const PAY_TONE: Record<string, BadgeTone> = {
  Paid: 'emerald',
  Partial: 'amber',
  'Partially Paid': 'amber',
  Pending: 'slate',
  Failed: 'rose',
  Refunded: 'teal',
  'Partially Refunded': 'amber',
};

export default function LearnerPayments() {
  const { learner, payments, loading, error, refresh } = useLearnerPortalData();
  const [selectedPayment, setSelectedPayment] =
    useState<LearnerDbPayment | null>(null);

  const summary = useMemo(() => {
    const totalFee = learner?.total_fee ?? 0;
    const amountPaid = learner?.amount_paid ?? 0;
    const outstanding = Math.max(0, totalFee - amountPaid);
    const status =
      learner?.payment_status ||
      (totalFee > 0 && amountPaid >= totalFee
        ? 'Paid'
        : amountPaid > 0
        ? 'Partial'
        : 'Pending');
    return { totalFee, amountPaid, outstanding, status };
  }, [learner]);

  const columns: TableColumn<LearnerDbPayment>[] = [
    {
      key: 'id',
      header: 'Transaction ID',
      render: (p) => (
        <span className="font-mono text-xs font-semibold text-[#2D3A47]">
          {p.id.slice(0, 8).toUpperCase()}
        </span>
      ),
    },
    {
      key: 'date',
      header: 'Payment Date',
      render: (p) => (
        <span className="text-sm font-medium text-[#2D3A47]">
          {p.payment_date || '—'}
        </span>
      ),
    },
    {
      key: 'course',
      header: 'Course',
      render: (p) => (
        <span className="text-sm text-[#2D3A47]">
          {p.course_name || learner?.course_name || 'Driving Course'}
        </span>
      ),
    },
    {
      key: 'amount',
      header: 'Amount',
      render: (p) => (
        <span className="font-semibold text-[#2D3A47]">
          ₹{p.amount_paid.toLocaleString()}
        </span>
      ),
    },
    {
      key: 'method',
      header: 'Method',
      render: (p) => <span className="text-xs text-[#374151]">{p.method}</span>,
    },
    {
      key: 'status',
      header: 'Status',
      render: (p) => (
        <div className="flex flex-wrap items-center gap-1.5">
          <StatusBadge label={p.status} tone={PAY_TONE[p.status] ?? 'slate'} dot />
          {p.refund_status && p.refund_status !== 'None' && (
            <StatusBadge label={`Refund: ${p.refund_status}`} tone="teal" />
          )}
        </div>
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      render: (p) => (
        <button
          type="button"
          onClick={() => setSelectedPayment(p)}
          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-[#2D3A47] hover:border-[#B46A72] hover:bg-[#FFF7E6]"
        >
          <Eye className="h-3.5 w-3.5 text-[#B46A72]" />
          Receipt
        </button>
      ),
    },
  ];

  if (loading) {
    return (
      <div className="mx-auto max-w-6xl space-y-6">
        <PageHeader
          title="Payments"
          description="Track course fees, payments and outstanding balances."
        />
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-[#374151]">
          Loading your payment records...
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="mx-auto max-w-6xl space-y-4">
        <PageHeader
          title="Payments"
          description="Track course fees, payments and outstanding balances."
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

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <PageHeader
        title="Payments"
        description="Track your course fees, verified payments, receipts, and outstanding balances."
      />

      {/* 4 Summary Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Total Course Fees"
          value={`₹${summary.totalFee.toLocaleString()}`}
          icon={CreditCard}
          tone="navy"
        />
        <StatCard
          label="Total Amount Paid"
          value={`₹${summary.amountPaid.toLocaleString()}`}
          icon={CheckCircle2}
          tone="emerald"
        />
        <StatCard
          label="Outstanding Balance"
          value={`₹${summary.outstanding.toLocaleString()}`}
          icon={Wallet}
          tone={summary.outstanding > 0 ? 'amber' : 'teal'}
        />
        <StatCard
          label="Payment Status"
          value={summary.status}
          detail={`${payments.length} recorded transaction(s)`}
          icon={Receipt}
          tone={summary.status === 'Paid' ? 'emerald' : 'amber'}
        />
      </div>

      {/* Course Payment Overview */}
      <ContentCard
        title="Course Payment Overview"
        subtitle="Summary of your enrolled course fee and payment status."
      >
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl bg-[#FFF7E6] p-4 text-sm">
          <div>
            <p className="text-xs text-[#374151]">Enrolled Course</p>
            <p className="mt-0.5 text-base font-bold text-[#2D3A47]">
              {learner.course_name || 'Driving Course'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-6">
            <div>
              <p className="text-xs text-[#374151]">Total Fee</p>
              <p className="font-bold text-[#2D3A47]">
                ₹{summary.totalFee.toLocaleString()}
              </p>
            </div>
            <div>
              <p className="text-xs text-[#374151]">Paid</p>
              <p className="font-bold text-emerald-700">
                ₹{summary.amountPaid.toLocaleString()}
              </p>
            </div>
            <div>
              <p className="text-xs text-[#374151]">Outstanding</p>
              <p className="font-bold text-[#B46A72]">
                ₹{summary.outstanding.toLocaleString()}
              </p>
            </div>
            <StatusBadge
              label={summary.status}
              tone={PAY_TONE[summary.status] ?? 'amber'}
              dot
            />
          </div>
        </div>

        {summary.outstanding > 0 && (
          <div className="mt-3 flex items-start gap-2 rounded-xl border border-[#A9B7C6] bg-[#A9B7C6]/15 p-3.5 text-xs text-[#2D3A47]">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#2D3A47]" />
            <span>
              Online card/UPI checkout is not enabled in the learner portal. To settle your remaining{' '}
              <strong>₹{summary.outstanding.toLocaleString()}</strong> balance, please pay at the FirstGear office (Cash, Card, or UPI) and staff will record your receipt immediately.
            </span>
          </div>
        )}
      </ContentCard>

      {/* Payment History Table */}
      <ContentCard
        title="Payment History"
        subtitle="Official transactions recorded against your account."
      >
        {payments.length === 0 ? (
          <EmptyState
            title="No payment transactions recorded yet"
            description="Your confirmed fee payments and receipts will appear here."
          />
        ) : (
          <DataTable<LearnerDbPayment> columns={columns} data={payments} keyExtractor={(p) => p.id} />
        )}
      </ContentCard>

      {/* Payment Details & Receipt Modal */}
      <Modal
        isOpen={Boolean(selectedPayment)}
        onClose={() => setSelectedPayment(null)}
        title="Payment Receipt"
        subtitle={
          selectedPayment
            ? `Transaction ${selectedPayment.id.slice(0, 8).toUpperCase()}`
            : ''
        }
      >
        {selectedPayment && (
          <div className="space-y-4 text-sm">
            <div className="flex items-center justify-between rounded-xl bg-[#FFF7E6] p-4">
              <div>
                <p className="text-xs text-[#374151]">Amount Paid</p>
                <p className="text-2xl font-bold text-[#2D3A47]">
                  ₹{selectedPayment.amount_paid.toLocaleString()}
                </p>
              </div>
              <StatusBadge
                label={selectedPayment.status}
                tone={PAY_TONE[selectedPayment.status] ?? 'slate'}
                dot
              />
            </div>

            <div className="grid grid-cols-2 gap-3 rounded-xl border border-slate-200 p-4">
              <div>
                <p className="text-xs text-[#374151]">Learner Name</p>
                <p className="font-semibold text-[#2D3A47]">{learner.name}</p>
              </div>
              <div>
                <p className="text-xs text-[#374151]">Course</p>
                <p className="font-semibold text-[#2D3A47]">
                  {selectedPayment.course_name || learner.course_name}
                </p>
              </div>
              <div>
                <p className="text-xs text-[#374151]">Payment Date</p>
                <p className="font-semibold text-[#2D3A47]">
                  {selectedPayment.payment_date || '—'}
                </p>
              </div>
              <div>
                <p className="text-xs text-[#374151]">Payment Method</p>
                <p className="font-semibold text-[#2D3A47]">
                  {selectedPayment.method}
                </p>
              </div>
              <div>
                <p className="text-xs text-[#374151]">Refund Status</p>
                <p className="font-semibold text-[#2D3A47]">
                  {selectedPayment.refund_status || 'None'}
                </p>
              </div>
              <div>
                <p className="text-xs text-[#374151]">Transaction Reference</p>
                <p className="font-mono text-xs font-semibold text-[#2D3A47]">
                  {selectedPayment.id}
                </p>
              </div>
            </div>

            {selectedPayment.notes && (
              <div className="rounded-lg bg-slate-50 p-3 text-xs text-[#374151]">
                <span className="font-semibold text-[#2D3A47]">Notes: </span>
                {selectedPayment.notes}
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#B46A72] px-4 py-2 text-xs font-semibold text-white hover:bg-[#9E5961]"
              >
                <Printer className="h-3.5 w-3.5" /> Print Receipt
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
