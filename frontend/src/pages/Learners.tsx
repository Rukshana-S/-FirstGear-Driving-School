import { useEffect, useMemo, useState } from 'react';
import { Eye, Pencil, Plus, ShieldCheck } from 'lucide-react';
import DataTable from '../components/common/DataTable';
import type { TableColumn } from '../components/common/DataTable';
import PageHeader from '../components/common/PageHeader';
import SearchFilterBar from '../components/common/SearchFilterBar';
import StatusBadge from '../components/common/StatusBadge';
import LearnerActionModal from '../components/learners/LearnerActionModal';
import type { LearnerActionPayload } from '../components/learners/LearnerActionModal';
import LearnerFormModal from '../components/learners/LearnerFormModal';
import type { LearnerFormSubmitValues } from '../components/learners/LearnerFormModal';
import LearnerProfileModal, {
  ACCOUNT_TONES,
  LICENCE_TONES,
  PAYMENT_TONES,
  TRAINING_TONES,
} from '../components/learners/LearnerProfileModal';
import { hasPermission } from '../config/permissions';
import { useAuth } from '../context/AuthContext';
import { saveLearnerPrefs } from '../data/learnerPreferencesStore';
import {
  FIRSTGEAR_SYNC_EVENT,
  loadCourses,
  loadLearners,
  saveLearners,
  syncFromBackend,
} from '../data/firstgearStore';
import { firstgearApi, getAuthToken } from '../services/apiClient';
import type {
  LearnerPaymentStatus,
  LearnerRecord,
  TrainingAccess,
} from '../types/admin';

type SortOption =
  | 'name-asc'
  | 'name-desc'
  | 'date-desc'
  | 'date-asc'
  | 'progress-desc'
  | 'progress-asc';

function deriveDefaultTrainingAccess(
  paymentStatus: LearnerPaymentStatus
): TrainingAccess {
  return paymentStatus === 'Paid' ? 'Allowed' : 'On Hold';
}

export default function Learners() {
  const { user: currentUser } = useAuth();
  const canOverrideTraining = hasPermission(
    currentUser?.role,
    'learners:training_override'
  );
  const canToggleAccount = hasPermission(
    currentUser?.role,
    'learners:toggle_account'
  );

  const [learners, setLearners] = useState<LearnerRecord[]>(() => loadLearners());

  useEffect(() => {
    const onSync = () => setLearners(loadLearners());
    window.addEventListener(FIRSTGEAR_SYNC_EVENT, onSync);
    return () => window.removeEventListener(FIRSTGEAR_SYNC_EVENT, onSync);
  }, []);

  useEffect(() => {
    saveLearners(learners);
  }, [learners]);
  const [search, setSearch] = useState('');
  const [courseFilter, setCourseFilter] = useState('all');
  const [paymentFilter, setPaymentFilter] = useState('all');
  const [licenceFilter, setLicenceFilter] = useState('all');
  const [trainingFilter, setTrainingFilter] = useState('all');
  const [accountFilter, setAccountFilter] = useState('all');
  const [sortBy, setSortBy] = useState<SortOption>('name-asc');

  // Add/Edit modal
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingLearner, setEditingLearner] = useState<LearnerRecord | null>(null);

  // Profile modal
  const [viewingLearnerId, setViewingLearnerId] = useState<string | null>(null);

  // Confirmation / action modal
  const [actionTarget, setActionTarget] = useState<LearnerRecord | null>(null);
  const [actionType, setActionType] = useState<
    'training' | 'payment' | 'licence' | 'account' | null
  >(null);

  const viewingLearner = useMemo(
    () => learners.find((l) => l.id === viewingLearnerId) || null,
    [learners, viewingLearnerId]
  );

  const courseOptions = useMemo(
    () => Array.from(new Set(learners.map((l) => l.courseName))),
    [learners]
  );

  const filteredAndSorted = useMemo(() => {
    const q = search.trim().toLowerCase();

    const filtered = learners.filter((item) => {
      const matchesSearch =
        !q ||
        item.name.toLowerCase().includes(q) ||
        item.email.toLowerCase().includes(q) ||
        item.phone.toLowerCase().includes(q) ||
        item.id.toLowerCase().includes(q);
      const matchesCourse =
        courseFilter === 'all' || item.courseName === courseFilter;
      const matchesPayment =
        paymentFilter === 'all' || item.paymentStatus === paymentFilter;
      const matchesLicence =
        licenceFilter === 'all' || item.licenceStatus === licenceFilter;
      const matchesTraining =
        trainingFilter === 'all' || item.trainingAccess === trainingFilter;
      const matchesAccount =
        accountFilter === 'all' || item.accountStatus === accountFilter;

      return (
        matchesSearch &&
        matchesCourse &&
        matchesPayment &&
        matchesLicence &&
        matchesTraining &&
        matchesAccount
      );
    });

    return [...filtered].sort((a, b) => {
      switch (sortBy) {
        case 'name-asc':
          return a.name.localeCompare(b.name);
        case 'name-desc':
          return b.name.localeCompare(a.name);
        case 'date-desc':
          return b.enrolledDate.localeCompare(a.enrolledDate);
        case 'date-asc':
          return a.enrolledDate.localeCompare(b.enrolledDate);
        case 'progress-desc': {
          const pa = a.lessonsCompleted / Math.max(a.totalLessons, 1);
          const pb = b.lessonsCompleted / Math.max(b.totalLessons, 1);
          return pb - pa;
        }
        case 'progress-asc': {
          const pa = a.lessonsCompleted / Math.max(a.totalLessons, 1);
          const pb = b.lessonsCompleted / Math.max(b.totalLessons, 1);
          return pa - pb;
        }
        default:
          return 0;
      }
    });
  }, [
    learners,
    search,
    courseFilter,
    paymentFilter,
    licenceFilter,
    trainingFilter,
    accountFilter,
    sortBy,
  ]);

  const handleSaveLearner = async (values: LearnerFormSubmitValues) => {
    const today = new Date().toISOString().slice(0, 10);
    const actor = currentUser?.name || 'Admin';

    if (getAuthToken()) {
      try {
        const matchedCourse = loadCourses().find((c) => c.title === values.courseName);
        const defaultTraining = deriveDefaultTrainingAccess(values.paymentStatus);
        if (editingLearner) {
          const nextTrainingAccess = editingLearner.trainingPermissionManualOverride
            ? editingLearner.trainingAccess
            : defaultTraining;
          await firstgearApi.learners.update(editingLearner.id, {
            name: values.name,
            email: values.email,
            phone: values.phone,
            address: values.address,
            emergencyContactName: values.emergencyContactName,
            emergencyContactRelation: values.emergencyContactRelation,
            emergencyContactPhone: values.emergencyContactPhone,
            courseId: matchedCourse?.id ?? null,
            courseName: values.courseName,
            lessonsCompleted: values.lessonsCompleted,
            totalLessons: values.totalLessons,
            totalFee: values.totalFee,
            amountPaid: values.amountPaid,
            paymentStatus: values.paymentStatus,
            licenceStatus: values.licenceStatus,
            trainingAccess: nextTrainingAccess,
            accountStatus: values.accountStatus,
            licenceNumber: values.licenceNumber,
            testDate: values.testDate || null,
            trainingPreferences:
              values.trainingPreferences as unknown as Record<string, unknown>,
          });
          saveLearnerPrefs(editingLearner.id, values.trainingPreferences);
        } else {
          const created = (await firstgearApi.learners.create({
            name: values.name,
            email: values.email,
            phone: values.phone,
            address: values.address,
            emergencyContactName: values.emergencyContactName,
            emergencyContactRelation: values.emergencyContactRelation,
            emergencyContactPhone: values.emergencyContactPhone,
            courseId: matchedCourse?.id ?? null,
            courseName: values.courseName,
            lessonsCompleted: values.lessonsCompleted,
            totalLessons: values.totalLessons,
            totalFee: values.totalFee,
            amountPaid: values.amountPaid,
            paymentStatus: values.paymentStatus,
            licenceStatus: values.licenceStatus,
            trainingAccess: defaultTraining,
            accountStatus: values.accountStatus,
            licenceNumber: values.licenceNumber,
            testDate: values.testDate || null,
            trainingPreferences:
              values.trainingPreferences as unknown as Record<string, unknown>,
          })) as { id?: string };
          if (created?.id) {
            saveLearnerPrefs(created.id, values.trainingPreferences);
          }
        }
        await syncFromBackend(currentUser?.role);
        setLearners(loadLearners());
        setIsFormOpen(false);
        setEditingLearner(null);
        return;
      } catch (err) {
        alert(err instanceof Error ? err.message : 'Failed to save learner to PostgreSQL.');
        return;
      }
    }

    if (editingLearner) {
      setLearners((prev) =>
        prev.map((item) => {
          if (item.id !== editingLearner.id) return item;

          // Payment changes must NOT override a manually configured training permission
          const nextTrainingAccess = item.trainingPermissionManualOverride
            ? item.trainingAccess
            : deriveDefaultTrainingAccess(values.paymentStatus);

          saveLearnerPrefs(editingLearner.id, values.trainingPreferences);

          return {
            ...item,
            trainingPreferences: values.trainingPreferences,
            name: values.name,
            email: values.email,
            phone: values.phone,
            address: values.address,
            emergencyContact: {
              name: values.emergencyContactName,
              relation: values.emergencyContactRelation,
              phone: values.emergencyContactPhone,
            },
            courseName: values.courseName,
            enrolledDate: values.enrolledDate,
            lessonsCompleted: values.lessonsCompleted,
            totalLessons: values.totalLessons,
            accountStatus: values.accountStatus,
            totalFee: values.totalFee,
            amountPaid: values.amountPaid,
            paymentStatus: values.paymentStatus,
            licenceStatus: values.licenceStatus,
            licenceNumber: values.licenceNumber,
            testDate: values.testDate,
            documents: values.documents,
            trainingAccess: nextTrainingAccess,
            activityHistory: [
              {
                id: `la-${Date.now()}`,
                date: today,
                action: 'Learner profile details updated',
                actor,
              },
              ...item.activityHistory,
            ],
          };
        })
      );
    } else {
      const defaultTraining = deriveDefaultTrainingAccess(values.paymentStatus);
      const newId = `LRN-${1000 + learners.length + 1}`;
      saveLearnerPrefs(newId, values.trainingPreferences);
      const newLearner: LearnerRecord = {
        id: newId,
        trainingPreferences: values.trainingPreferences,
        name: values.name,
        email: values.email,
        phone: values.phone,
        address: values.address,
        emergencyContact: {
          name: values.emergencyContactName,
          relation: values.emergencyContactRelation,
          phone: values.emergencyContactPhone,
        },
        enrolledDate: values.enrolledDate,
        courseName: values.courseName,
        lessonsCompleted: values.lessonsCompleted,
        totalLessons: values.totalLessons,
        totalFee: values.totalFee,
        amountPaid: values.amountPaid,
        paymentStatus: values.paymentStatus,
        licenceStatus: values.licenceStatus,
        trainingAccess: defaultTraining,
        trainingPermissionManualOverride: false,
        trainingApproval:
          defaultTraining === 'Allowed'
            ? {
                status: 'Allowed',
                reason: 'Full course fee paid.',
                approvedBy: 'System Rule',
                approvedAt: today,
                isException: false,
              }
            : undefined,
        accountStatus: values.accountStatus,
        licenceNumber: values.licenceNumber,
        testDate: values.testDate,
        documents: values.documents,
        activityHistory: [
          {
            id: `la-${Date.now()}`,
            date: today,
            action: `Enrolled in ${values.courseName} (Training: ${defaultTraining})`,
            actor,
          },
        ],
      };
      setLearners((prev) => [newLearner, ...prev]);
    }
    setIsFormOpen(false);
    setEditingLearner(null);
  };

  const handleConfirmAction = (payload: LearnerActionPayload) => {
    if (!actionTarget) return;
    const today = new Date().toISOString().slice(0, 10);
    const actor = currentUser?.name || 'Admin';

    setLearners((prev) =>
      prev.map((item) => {
        if (item.id !== actionTarget.id) return item;

        if (payload.type === 'training') {
          const isException =
            payload.targetStatus === 'Allowed' && item.paymentStatus !== 'Paid';
          return {
            ...item,
            trainingAccess: payload.targetStatus,
            trainingPermissionManualOverride: true,
            trainingApproval: {
              status: payload.targetStatus,
              reason: payload.reason,
              approvedBy: actor,
              approvedAt: today,
              isException,
            },
            activityHistory: [
              {
                id: `la-${Date.now()}`,
                date: today,
                action: `Training eligibility set to ${payload.targetStatus}: ${payload.reason}`,
                actor,
              },
              ...item.activityHistory,
            ],
          };
        }

        if (payload.type === 'payment') {
          // Do not override manual training permission
          const nextTrainingAccess = item.trainingPermissionManualOverride
            ? item.trainingAccess
            : deriveDefaultTrainingAccess(payload.paymentStatus);

          return {
            ...item,
            paymentStatus: payload.paymentStatus,
            trainingAccess: nextTrainingAccess,
            activityHistory: [
              {
                id: `la-${Date.now()}`,
                date: today,
                action: `Payment status updated to ${payload.paymentStatus}`,
                actor,
              },
              ...item.activityHistory,
            ],
          };
        }

        if (payload.type === 'licence') {
          return {
            ...item,
            licenceStatus: payload.licenceStatus,
            activityHistory: [
              {
                id: `la-${Date.now()}`,
                date: today,
                action: `Licence status updated to ${payload.licenceStatus}`,
                actor,
              },
              ...item.activityHistory,
            ],
          };
        }

        return {
          ...item,
          accountStatus: payload.accountStatus,
          activityHistory: [
            {
              id: `la-${Date.now()}`,
              date: today,
              action: `Account status changed to ${payload.accountStatus}`,
              actor,
            },
            ...item.activityHistory,
          ],
        };
      })
    );

    setActionTarget(null);
    setActionType(null);
  };

  const columns: TableColumn<LearnerRecord>[] = [
    {
      key: 'learner',
      header: 'Learner',
      render: (item) => (
        <div>
          <p className="font-medium text-[#2D3A47]">{item.name}</p>
          <p className="text-xs text-[#374151]">{item.email}</p>
        </div>
      ),
    },
    {
      key: 'course',
      header: 'Enrolled Course',
      render: (item) => (
        <span className="text-xs font-medium text-[#2D3A47]">
          {item.courseName}
        </span>
      ),
    },
    {
      key: 'progress',
      header: 'Lessons',
      render: (item) => {
        const pct = Math.round(
          (item.lessonsCompleted / Math.max(item.totalLessons, 1)) * 100
        );
        return (
          <div className="min-w-[110px]">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-[#2D3A47]">
                {item.lessonsCompleted}/{item.totalLessons}
              </span>
              <span className="text-[11px] text-[#374151]">{pct}%</span>
            </div>
            <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
              <div
                className="h-full rounded-full bg-[#B46A72]"
                style={{ width: `${pct}%` }}
              />
            </div>
          </div>
        );
      },
    },
    {
      key: 'payment',
      header: 'Payment',
      render: (item) => (
        <StatusBadge
          label={item.paymentStatus}
          tone={PAYMENT_TONES[item.paymentStatus]}
        />
      ),
    },
    {
      key: 'licence',
      header: 'Licence',
      headerClassName: 'hidden xl:table-cell',
      cellClassName: 'hidden xl:table-cell',
      render: (item) => (
        <StatusBadge
          label={item.licenceStatus}
          tone={LICENCE_TONES[item.licenceStatus]}
        />
      ),
    },
    {
      key: 'training',
      header: 'Training',
      render: (item) => (
        <StatusBadge
          label={item.trainingAccess}
          tone={TRAINING_TONES[item.trainingAccess]}
          dot
        />
      ),
    },
    {
      key: 'account',
      header: 'Account',
      headerClassName: 'hidden lg:table-cell',
      cellClassName: 'hidden lg:table-cell',
      render: (item) => (
        <StatusBadge
          label={item.accountStatus}
          tone={ACCOUNT_TONES[item.accountStatus]}
        />
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      headerClassName: 'text-right',
      render: (item) => (
        <div className="flex items-center justify-end gap-1.5">
          <button
            type="button"
            onClick={() => setViewingLearnerId(item.id)}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <Eye className="h-3.5 w-3.5" />
            <span>Profile</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setEditingLearner(item);
              setIsFormOpen(true);
            }}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <Pencil className="h-3.5 w-3.5" />
            <span>Edit</span>
          </button>
          {canOverrideTraining && (
            <button
              type="button"
              onClick={() => {
                setActionTarget(item);
                setActionType('training');
              }}
              title="Change training eligibility"
              className="inline-flex items-center gap-1 rounded-lg border border-[#B46A72]/40 bg-[#F7C8D3]/40/70 px-2.5 py-1.5 text-xs font-medium text-[#B46A72] hover:bg-teal-100/70 cursor-pointer"
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Training</span>
            </button>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <PageHeader
        title="Learners"
        description="Manage learner directory, payments, licence progress, and training eligibility."
        actions={
          <button
            type="button"
            onClick={() => {
              setEditingLearner(null);
              setIsFormOpen(true);
            }}
            className="inline-flex items-center gap-2 rounded-lg bg-[#B46A72] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#9C565E] transition-colors cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            <span>Add Learner</span>
          </button>
        }
      />

      <SearchFilterBar
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search by name, email, phone, or learner ID..."
        filters={
          <>
            <select
              value={courseFilter}
              onChange={(e) => setCourseFilter(e.target.value)}
              aria-label="Filter by course"
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs text-[#2D3A47] focus:border-[#B46A72] focus:outline-none"
            >
              <option value="all">All Courses</option>
              {courseOptions.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>

            <select
              value={paymentFilter}
              onChange={(e) => setPaymentFilter(e.target.value)}
              aria-label="Filter by payment status"
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs text-[#2D3A47] focus:border-[#B46A72] focus:outline-none"
            >
              <option value="all">All Payments</option>
              <option value="Paid">Paid</option>
              <option value="Partial">Partial</option>
              <option value="Pending">Pending</option>
              <option value="Overdue">Overdue</option>
            </select>

            <select
              value={licenceFilter}
              onChange={(e) => setLicenceFilter(e.target.value)}
              aria-label="Filter by licence status"
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs text-[#2D3A47] focus:border-[#B46A72] focus:outline-none"
            >
              <option value="all">All Licences</option>
              <option value="Not Applied">Not Applied</option>
              <option value="Applied">Applied</option>
              <option value="Test Scheduled">Test Scheduled</option>
              <option value="Passed">Passed</option>
              <option value="Failed">Failed</option>
              <option value="Issued">Issued</option>
            </select>

            <select
              value={trainingFilter}
              onChange={(e) => setTrainingFilter(e.target.value)}
              aria-label="Filter by training eligibility"
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs text-[#2D3A47] focus:border-[#B46A72] focus:outline-none"
            >
              <option value="all">All Training</option>
              <option value="Allowed">Allowed</option>
              <option value="On Hold">On Hold</option>
            </select>

            <select
              value={accountFilter}
              onChange={(e) => setAccountFilter(e.target.value)}
              aria-label="Filter by account status"
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs text-[#2D3A47] focus:border-[#B46A72] focus:outline-none"
            >
              <option value="all">All Accounts</option>
              <option value="Active">Active</option>
              <option value="Inactive">Inactive</option>
            </select>

            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortOption)}
              aria-label="Sort learners"
              className="rounded-lg border border-slate-200 bg-[#FFF7E6] px-2.5 py-2 text-xs font-medium text-[#2D3A47] focus:border-[#B46A72] focus:outline-none"
            >
              <option value="name-asc">Sort: Name (A–Z)</option>
              <option value="name-desc">Sort: Name (Z–A)</option>
              <option value="date-desc">Sort: Enrolment (Newest)</option>
              <option value="date-asc">Sort: Enrolment (Oldest)</option>
              <option value="progress-desc">Sort: Progress (High–Low)</option>
              <option value="progress-asc">Sort: Progress (Low–High)</option>
            </select>
          </>
        }
      />

      <DataTable
        columns={columns}
        data={filteredAndSorted}
        keyExtractor={(item) => item.id}
        emptyTitle="No learners match your filters"
      />

      <LearnerFormModal
        isOpen={isFormOpen}
        editingLearner={editingLearner}
        existingLearners={learners}
        onClose={() => {
          setIsFormOpen(false);
          setEditingLearner(null);
        }}
        onSubmit={handleSaveLearner}
      />

      <LearnerProfileModal
        learner={viewingLearner}
        canOverrideTraining={canOverrideTraining}
        canToggleAccount={canToggleAccount}
        onClose={() => setViewingLearnerId(null)}
        onRequestAction={(learner, action) => {
          setActionTarget(learner);
          setActionType(action);
        }}
      />

      <LearnerActionModal
        isOpen={Boolean(actionTarget && actionType)}
        learner={actionTarget}
        actionType={actionType}
        onClose={() => {
          setActionTarget(null);
          setActionType(null);
        }}
        onConfirm={handleConfirmAction}
      />
    </div>
  );
}
