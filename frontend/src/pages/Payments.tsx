import { useEffect, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import { CreditCard, IndianRupee, Plus, Receipt, RotateCcw } from 'lucide-react';
import DataTable from '../components/common/DataTable';
import type { TableColumn } from '../components/common/DataTable';
import Modal from '../components/common/Modal';
import PageHeader from '../components/common/PageHeader';
import SearchFilterBar from '../components/common/SearchFilterBar';
import StatCard from '../components/common/StatCard';
import StatusBadge from '../components/common/StatusBadge';
import type { BadgeTone } from '../components/common/StatusBadge';
import { hasPermission } from '../config/permissions';
import { useAuth } from '../context/AuthContext';
import {
  FIRSTGEAR_SYNC_EVENT,
  loadCourses,
  loadLearners,
  loadPayments,
  savePayments,
  syncFromBackend,
  syncLearnerAfterPayment,
} from '../data/firstgearStore';
import { firstgearApi, getAuthToken } from '../services/apiClient';
import type {
  PaymentMethod,
  PaymentRecord,
  PaymentStatus,
  RefundStatus,
} from '../types/admin';

const PAYMENT_TONE: Record<PaymentStatus, BadgeTone> = {
  Paid: 'emerald',
  Partial: 'amber',
  Pending: 'rose',
  Refunded: 'slate',
};

const REFUND_TONE: Record<RefundStatus, BadgeTone> = {
  None: 'slate',
  Requested: 'amber',
  Processed: 'teal',
};

export default function Payments() {
  const { user: currentUser } = useAuth();
  const canApproveRefund = hasPermission(
    currentUser?.role,
    'payments:approve_refund'
  );
  const canRequestRefund = hasPermission(
    currentUser?.role,
    'payments:request_refund'
  );

  const learners = useMemo(() => loadLearners(), []);
  const courses = useMemo(() => loadCourses(), []);
  const [payments, setPayments] = useState<PaymentRecord[]>(() => loadPayments());

  useEffect(() => {
    const onSync = () => setPayments(loadPayments());
    window.addEventListener(FIRSTGEAR_SYNC_EVENT, onSync);
    return () => window.removeEventListener(FIRSTGEAR_SYNC_EVENT, onSync);
  }, []);

  useEffect(() => {
    savePayments(payments);
  }, [payments]);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [refundFilter, setRefundFilter] = useState('all');

  const [refundTarget, setRefundTarget] = useState<PaymentRecord | null>(null);
  const [refundNote, setRefundNote] = useState('');

  const [isRecordOpen, setIsRecordOpen] = useState(false);
  const [form, setForm] = useState({
    learnerName: learners[0]?.name || '',
    courseName: courses[0]?.title || '',
    totalFee: courses[0]?.fee || 0,
    amountPaid: 400,
    method: 'Card' as PaymentMethod,
    notes: '',
  });

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return payments.filter((item) => {
      const matchesSearch =
        !q ||
        item.learnerName.toLowerCase().includes(q) ||
        item.courseName.toLowerCase().includes(q) ||
        item.id.toLowerCase().includes(q);
      const matchesStatus =
        statusFilter === 'all' || item.status === statusFilter;
      const matchesRefund =
        refundFilter === 'all' || item.refundStatus === refundFilter;
      return matchesSearch && matchesStatus && matchesRefund;
    });
  }, [payments, search, statusFilter, refundFilter]);

  const totals = useMemo(() => {
    const collected = payments.reduce((sum, p) => sum + p.amountPaid, 0);
    const outstanding = payments.reduce(
      (sum, p) =>
        p.status === 'Refunded'
          ? sum
          : sum + Math.max(p.totalFee - p.amountPaid, 0),
      0
    );
    return { collected, outstanding };
  }, [payments]);

  const handleRecordPayment = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (getAuthToken()) {
      try {
        const lObj = learners.find((l) => l.name === form.learnerName);
        const cObj = courses.find((c) => c.title === form.courseName);
        if (!lObj) {
          alert('Selected learner not found.');
          return;
        }
        await firstgearApi.payments.create({
          learnerId: lObj.id,
          courseId: cObj?.id ?? null,
          courseName: form.courseName,
          totalFee: form.totalFee,
          amountPaid: form.amountPaid,
          method: form.method,
          notes: form.notes.trim(),
        });
        await syncFromBackend(currentUser?.role);
        setPayments(loadPayments());
        setIsRecordOpen(false);
        return;
      } catch (err) {
        alert(err instanceof Error ? err.message : 'Failed to record payment in PostgreSQL.');
        return;
      }
    }

    const status: PaymentStatus =
      form.amountPaid <= 0
        ? 'Pending'
        : form.amountPaid >= form.totalFee
          ? 'Paid'
          : 'Partial';

    const created: PaymentRecord = {
      id: `PAY-${600 + payments.length + 1}`,
      learnerName: form.learnerName,
      courseName: form.courseName,
      totalFee: form.totalFee,
      amountPaid: form.amountPaid,
      method: form.method,
      status,
      refundStatus: 'None',
      date: new Date().toISOString().slice(0, 10),
      notes: form.notes.trim() || undefined,
    };

    setPayments((prev) => [created, ...prev]);
    syncLearnerAfterPayment(
      form.learnerName,
      form.amountPaid,
      `Recorded ${form.method} payment (${created.id})`,
      currentUser?.name || 'Admin'
    );
    setIsRecordOpen(false);
  };

  const handleProcessRefund = async (paymentId: string) => {
    if (!canApproveRefund) return;
    if (getAuthToken()) {
      try {
        await firstgearApi.payments.refund(paymentId, 'approve');
        await syncFromBackend(currentUser?.role);
        setPayments(loadPayments());
        return;
      } catch (err) {
        alert(err instanceof Error ? err.message : 'Failed to process refund.');
        return;
      }
    }
    const target = payments.find((item) => item.id === paymentId);
    setPayments((prev) =>
      prev.map((item) =>
        item.id === paymentId
          ? { ...item, status: 'Refunded', refundStatus: 'Processed' }
          : item
      )
    );
    if (target) {
      syncLearnerAfterPayment(
        target.learnerName,
        -target.amountPaid,
        `Refund processed (${target.id})`,
        currentUser?.name || 'Admin'
      );
    }
  };

  const handleRequestRefund = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!refundTarget || !canRequestRefund) return;
    if (getAuthToken()) {
      try {
        await firstgearApi.payments.refund(refundTarget.id, 'request');
        await syncFromBackend(currentUser?.role);
        setPayments(loadPayments());
        setRefundTarget(null);
        setRefundNote('');
        return;
      } catch (err) {
        alert(err instanceof Error ? err.message : 'Failed to request refund.');
        return;
      }
    }
    setPayments((prev) =>
      prev.map((item) =>
        item.id === refundTarget.id
          ? {
              ...item,
              refundStatus: 'Requested',
              notes: refundNote.trim() || item.notes,
            }
          : item
      )
    );
    setRefundTarget(null);
    setRefundNote('');
  };

  const columns: TableColumn<PaymentRecord>[] = [
    {
      key: 'learner',
      header: 'Transaction & Learner',
      render: (item) => (
        <div>
          <p className="font-medium text-[#2D3A47]">{item.learnerName}</p>
          <p className="text-xs text-[#374151]">
            {item.courseName} · {item.date}
          </p>
        </div>
      ),
    },
    {
      key: 'amounts',
      header: 'Paid / Balance',
      render: (item) => {
        const balance = Math.max(item.totalFee - item.amountPaid, 0);
        return (
          <div>
            <p className="font-medium text-[#2D3A47]">
              ₹{item.amountPaid}{' '}
              <span className="text-xs font-normal text-[#374151]">
                / ₹{item.totalFee}
              </span>
            </p>
            <p className="text-xs text-[#374151]">
              {item.status === 'Refunded'
                ? 'Refunded'
                : balance > 0
                  ? `₹${balance} outstanding`
                  : 'Settled'}
            </p>
          </div>
        );
      },
    },
    {
      key: 'method',
      header: 'Method',
      headerClassName: 'hidden sm:table-cell',
      cellClassName: 'hidden sm:table-cell text-xs text-[#2D3A47]',
      render: (item) => item.method,
    },
    {
      key: 'status',
      header: 'Status',
      render: (item) => (
        <StatusBadge
          label={item.status}
          tone={PAYMENT_TONE[item.status]}
          dot
        />
      ),
    },
    {
      key: 'refund',
      header: 'Refund',
      headerClassName: 'hidden md:table-cell',
      cellClassName: 'hidden md:table-cell',
      render: (item) => (
        <StatusBadge
          label={item.refundStatus}
          tone={REFUND_TONE[item.refundStatus]}
        />
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      headerClassName: 'text-right',
      render: (item) => (
        <div className="flex justify-end gap-2">
          {canApproveRefund ? (
            <button
              type="button"
              disabled={item.status === 'Refunded' || item.amountPaid === 0}
              onClick={() => handleProcessRefund(item.id)}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-45 cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Approve Refund</span>
            </button>
          ) : (
            canRequestRefund && (
              <button
                type="button"
                disabled={
                  item.status === 'Refunded' ||
                  item.amountPaid === 0 ||
                  item.refundStatus === 'Requested'
                }
                onClick={() => {
                  setRefundTarget(item);
                  setRefundNote(item.notes || '');
                }}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-45 cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>
                  {item.refundStatus === 'Requested'
                    ? 'Refund Requested'
                    : 'Request Refund'}
                </span>
              </button>
            )
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <PageHeader
        title="Payments"
        description="Track learner payments, partial installments, and refund requests."
        actions={
          <button
            type="button"
            onClick={() => setIsRecordOpen(true)}
            className="inline-flex items-center gap-2 rounded-lg bg-[#B46A72] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#9C565E] cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            <span>Record Payment</span>
          </button>
        }
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard
          label="Total Collected"
          value={`₹${totals.collected.toLocaleString()}`}
          icon={IndianRupee}
          tone="emerald"
        />
        <StatCard
          label="Outstanding Balance"
          value={`₹${totals.outstanding.toLocaleString()}`}
          icon={CreditCard}
          tone="amber"
        />
        <StatCard
          label="Transactions"
          value={payments.length}
          icon={Receipt}
          tone="navy"
        />
      </div>

      <SearchFilterBar
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search by learner, course, or transaction ID..."
        filters={
          <>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              aria-label="Filter by payment status"
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-[#2D3A47] focus:border-[#B46A72] focus:outline-none"
            >
              <option value="all">All Payment Statuses</option>
              <option value="Paid">Paid</option>
              <option value="Partial">Partial</option>
              <option value="Pending">Pending</option>
              <option value="Refunded">Refunded</option>
            </select>

            <select
              value={refundFilter}
              onChange={(e) => setRefundFilter(e.target.value)}
              aria-label="Filter by refund status"
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-[#2D3A47] focus:border-[#B46A72] focus:outline-none"
            >
              <option value="all">All Refund Statuses</option>
              <option value="None">None</option>
              <option value="Requested">Requested</option>
              <option value="Processed">Processed</option>
            </select>
          </>
        }
      />

      <DataTable
        columns={columns}
        data={filtered}
        keyExtractor={(item) => item.id}
        emptyTitle="No payment records found"
      />

      <Modal
        isOpen={isRecordOpen}
        title="Record Payment"
        subtitle="Mock payment entry (updates frontend state only)"
        onClose={() => setIsRecordOpen(false)}
      >
        <form onSubmit={handleRecordPayment} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-sm font-medium text-[#2D3A47]">
                Learner
              </label>
              <select
                value={form.learnerName}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, learnerName: e.target.value }))
                }
                className="mt-1.5 block w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-[#B46A72] focus:outline-none"
              >
                {learners.map((l) => (
                  <option key={l.id} value={l.name}>
                    {l.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-[#2D3A47]">
                Course
              </label>
              <select
                value={form.courseName}
                onChange={(e) => {
                  const selected = courses.find(
                    (c) => c.title === e.target.value
                  );
                  setForm((prev) => ({
                    ...prev,
                    courseName: e.target.value,
                    totalFee: selected ? selected.fee : prev.totalFee,
                  }));
                }}
                className="mt-1.5 block w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-[#B46A72] focus:outline-none"
              >
                {courses.map((c) => (
                  <option key={c.id} value={c.title}>
                    {c.title}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-[#2D3A47]">
                Total Fee (₹)
              </label>
              <input
                type="number"
                min={0}
                value={form.totalFee}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    totalFee: Number(e.target.value),
                  }))
                }
                className="mt-1.5 block w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#B46A72] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-[#2D3A47]">
                Amount Paid (₹)
              </label>
              <input
                type="number"
                min={0}
                value={form.amountPaid}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    amountPaid: Number(e.target.value),
                  }))
                }
                className="mt-1.5 block w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#B46A72] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-[#2D3A47]">
              Payment Method
            </label>
            <select
              value={form.method}
              onChange={(e) =>
                setForm((prev) => ({
                  ...prev,
                  method: e.target.value as PaymentMethod,
                }))
              }
              className="mt-1.5 block w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-[#B46A72] focus:outline-none"
            >
              <option value="Card">Card</option>
              <option value="Bank Transfer">Bank Transfer</option>
              <option value="Cash">Cash</option>
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-[#2D3A47]">
              Notes (optional)
            </label>
            <input
              type="text"
              value={form.notes}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, notes: e.target.value }))
              }
              placeholder="Installment reference..."
              className="mt-1.5 block w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#B46A72] focus:outline-none"
            />
          </div>

          <div className="flex justify-end gap-2.5 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={() => setIsRecordOpen(false)}
              className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-[#2D3A47] hover:bg-slate-50 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-lg bg-[#B46A72] px-4 py-2 text-sm font-medium text-white hover:bg-[#9C565E] cursor-pointer"
            >
              Save Payment
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        isOpen={Boolean(refundTarget)}
        title="Request Refund Review"
        subtitle={
          refundTarget
            ? `${refundTarget.id} · ${refundTarget.learnerName} (Requires Admin approval)`
            : undefined
        }
        onClose={() => setRefundTarget(null)}
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleRequestRefund} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-[#2D3A47]">
              Refund Request Note
            </label>
            <textarea
              required
              rows={3}
              value={refundNote}
              onChange={(e) => setRefundNote(e.target.value)}
              placeholder="Reason for refund request..."
              className="mt-1.5 block w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#B46A72] focus:outline-none"
            />
          </div>
          <div className="flex justify-end gap-2.5 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={() => setRefundTarget(null)}
              className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-[#2D3A47] hover:bg-slate-50 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-lg bg-[#B46A72] px-4 py-2 text-sm font-medium text-white hover:bg-[#9C565E] cursor-pointer"
            >
              Submit Request
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
