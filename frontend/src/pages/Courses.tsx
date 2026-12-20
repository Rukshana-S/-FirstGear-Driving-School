import { useEffect, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import { Eye, Pencil, Plus, Power } from 'lucide-react';
import DataTable from '../components/common/DataTable';
import type { TableColumn } from '../components/common/DataTable';
import EmptyState from '../components/common/EmptyState';
import Modal from '../components/common/Modal';
import PageHeader from '../components/common/PageHeader';
import SearchFilterBar from '../components/common/SearchFilterBar';
import StatusBadge from '../components/common/StatusBadge';
import { hasPermission } from '../config/permissions';
import { useAuth } from '../context/AuthContext';
import {
  FIRSTGEAR_SYNC_EVENT,
  loadCourses,
  loadLearners,
  saveCourses,
  syncFromBackend,
} from '../data/firstgearStore';
import { firstgearApi, getAuthToken } from '../services/apiClient';
import type { CourseRecord, VehicleCategory } from '../types/admin';

interface CourseFormState {
  title: string;
  description: string;
  durationWeeks: number;
  lessonPackageCount: number;
  vehicleCategory: VehicleCategory;
  fee: number;
  status: 'Active' | 'Inactive';
}

const DEFAULT_FORM: CourseFormState = {
  title: '',
  description: '',
  durationWeeks: 4,
  lessonPackageCount: 10,
  vehicleCategory: 'Automatic',
  fee: 850,
  status: 'Active',
};

export default function Courses() {
  const { user: currentUser } = useAuth();
  const canManageCourses = hasPermission(currentUser?.role, 'courses:manage');
  const [courses, setCourses] = useState<CourseRecord[]>(() => loadCourses());
  const learners = useMemo(() => loadLearners(), []);

  useEffect(() => {
    const onSync = () => setCourses(loadCourses());
    window.addEventListener(FIRSTGEAR_SYNC_EVENT, onSync);
    return () => window.removeEventListener(FIRSTGEAR_SYNC_EVENT, onSync);
  }, []);

  useEffect(() => {
    saveCourses(courses);
  }, [courses]);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');

  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editing, setEditing] = useState<CourseRecord | null>(null);
  const [form, setForm] = useState<CourseFormState>(DEFAULT_FORM);
  const [viewing, setViewing] = useState<CourseRecord | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return courses.filter((item) => {
      const matchesSearch =
        !q ||
        item.title.toLowerCase().includes(q) ||
        item.id.toLowerCase().includes(q);
      const matchesCat =
        categoryFilter === 'all' || item.vehicleCategory === categoryFilter;
      const matchesStatus =
        statusFilter === 'all' || item.status === statusFilter;
      return matchesSearch && matchesCat && matchesStatus;
    });
  }, [courses, search, categoryFilter, statusFilter]);

  const openAdd = () => {
    setEditing(null);
    setForm(DEFAULT_FORM);
    setIsFormOpen(true);
  };

  const openEdit = (course: CourseRecord) => {
    setEditing(course);
    setForm({
      title: course.title,
      description: course.description,
      durationWeeks: course.durationWeeks,
      lessonPackageCount: course.lessonPackageCount,
      vehicleCategory: course.vehicleCategory,
      fee: course.fee,
      status: course.status,
    });
    setIsFormOpen(true);
  };

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!form.title.trim()) return;

    if (getAuthToken()) {
      try {
        if (editing) {
          await firstgearApi.courses.update(editing.id, {
            ...form,
            title: form.title.trim(),
          });
        } else {
          await firstgearApi.courses.create({
            ...form,
            title: form.title.trim(),
          });
        }
        await syncFromBackend(currentUser?.role);
        setCourses(loadCourses());
        setIsFormOpen(false);
        return;
      } catch (err) {
        alert(err instanceof Error ? err.message : 'Failed to save course to PostgreSQL.');
        return;
      }
    }

    if (editing) {
      setCourses((prev) =>
        prev.map((item) =>
          item.id === editing.id
            ? { ...item, ...form, title: form.title.trim() }
            : item
        )
      );
    } else {
      const created: CourseRecord = {
        id: `CRS-${300 + courses.length + 1}`,
        ...form,
        title: form.title.trim(),
        enrolledCount: 0,
      };
      setCourses((prev) => [created, ...prev]);
    }
    setIsFormOpen(false);
  };

  const toggleStatus = async (courseId: string) => {
    const target = courses.find((c) => c.id === courseId);
    if (!target) return;
    const nextStatus = target.status === 'Active' ? 'Inactive' : 'Active';
    if (getAuthToken()) {
      try {
        await firstgearApi.courses.update(courseId, { status: nextStatus });
        await syncFromBackend(currentUser?.role);
        setCourses(loadCourses());
        return;
      } catch (err) {
        alert(err instanceof Error ? err.message : 'Failed to update course status.');
        return;
      }
    }
    setCourses((prev) =>
      prev.map((item) =>
        item.id === courseId ? { ...item, status: nextStatus } : item
      )
    );
  };

  const columns: TableColumn<CourseRecord>[] = [
    {
      key: 'title',
      header: 'Course',
      render: (item) => (
        <div>
          <p className="font-medium text-[#2D3A47]">{item.title}</p>
          <p className="line-clamp-1 text-xs text-[#374151]">
            {item.description}
          </p>
        </div>
      ),
    },
    {
      key: 'package',
      header: 'Package & Duration',
      render: (item) => (
        <div>
          <p className="text-xs font-medium text-[#2D3A47]">
            {item.lessonPackageCount} lessons · {item.durationWeeks} weeks
          </p>
          <p className="text-[11px] text-[#374151]">{item.vehicleCategory}</p>
        </div>
      ),
    },
    {
      key: 'fee',
      header: 'Fee',
      render: (item) => (
        <span className="font-medium text-[#2D3A47] tabular-nums">
          ₹{item.fee.toLocaleString()}
        </span>
      ),
    },
    {
      key: 'enrolled',
      header: 'Enrolled',
      headerClassName: 'hidden sm:table-cell',
      cellClassName: 'hidden sm:table-cell text-xs text-[#2D3A47]',
      render: (item) => `${item.enrolledCount} learners`,
    },
    {
      key: 'status',
      header: 'Status',
      render: (item) => (
        <StatusBadge
          label={item.status}
          tone={item.status === 'Active' ? 'emerald' : 'slate'}
          dot
        />
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      headerClassName: 'text-right',
      render: (item) => (
        <div className="flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={() => setViewing(item)}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <Eye className="h-3.5 w-3.5" />
            <span>Details</span>
          </button>
          {canManageCourses && (
            <>
              <button
                type="button"
                onClick={() => openEdit(item)}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                <Pencil className="h-3.5 w-3.5" />
                <span>Edit</span>
              </button>
              <button
                type="button"
                onClick={() => toggleStatus(item.id)}
                className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium cursor-pointer ${
                  item.status === 'Active'
                    ? 'border-rose-200 bg-rose-50/70 text-rose-700 hover:bg-rose-100/70'
                    : 'border-[#B46A72]/40 bg-[#F7C8D3]/40/70 text-[#B46A72] hover:bg-teal-100/70'
                }`}
              >
                <Power className="h-3.5 w-3.5" />
                <span>
                  {item.status === 'Active' ? 'Deactivate' : 'Activate'}
                </span>
              </button>
            </>
          )}
        </div>
      ),
    },
  ];

  const enrolledLearners = viewing
    ? learners.filter((l) => l.courseName === viewing.title)
    : [];

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <PageHeader
        title="Courses"
        description="View driving packages, fees, durations, and vehicle categories."
        actions={
          canManageCourses ? (
            <button
              type="button"
              onClick={openAdd}
              className="inline-flex items-center gap-2 rounded-lg bg-[#B46A72] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#9C565E] cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              <span>Add Course</span>
            </button>
          ) : undefined
        }
      />

      <SearchFilterBar
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search courses by title or ID..."
        filters={
          <>
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              aria-label="Filter by vehicle category"
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-[#2D3A47] focus:border-[#B46A72] focus:outline-none"
            >
              <option value="all">All Categories</option>
              <option value="Manual">Manual</option>
              <option value="Automatic">Automatic</option>
            </select>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              aria-label="Filter by status"
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-[#2D3A47] focus:border-[#B46A72] focus:outline-none"
            >
              <option value="all">All Statuses</option>
              <option value="Active">Active</option>
              <option value="Inactive">Inactive</option>
            </select>
          </>
        }
      />

      {canManageCourses ? (
        <DataTable
          columns={columns}
          data={filtered}
          keyExtractor={(item) => item.id}
          emptyTitle="No courses found"
        />
      ) : filtered.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white">
          <EmptyState title="No courses found" />
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filtered.map((item) => (
            <div
              key={item.id}
              className="flex flex-col justify-between rounded-xl border border-slate-200/90 bg-white p-5 shadow-xs"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-base font-semibold text-[#2D3A47]">
                      {item.title}
                    </h3>
                    <p className="text-xs text-[#374151]">
                      {item.vehicleCategory}
                    </p>
                  </div>
                  <StatusBadge
                    label={item.status}
                    tone={item.status === 'Active' ? 'emerald' : 'slate'}
                    dot
                  />
                </div>
                <p className="mt-2.5 text-xs text-[#2D3A47]">
                  {item.description}
                </p>
              </div>

              <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3.5">
                <div>
                  <p className="text-sm font-semibold text-[#2D3A47] tabular-nums">
                    ₹{item.fee.toLocaleString()}
                  </p>
                  <p className="text-[11px] text-[#374151]">
                    {item.lessonPackageCount} lessons · {item.durationWeeks}{' '}
                    weeks
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setViewing(item)}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  <Eye className="h-3.5 w-3.5" />
                  <span>Details</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Add / Edit Course Modal */}
      <Modal
        isOpen={isFormOpen}
        title={editing ? `Edit ${editing.title}` : 'Add Course'}
        onClose={() => setIsFormOpen(false)}
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-[#2D3A47]">
              Course Title
            </label>
            <input
              required
              type="text"
              value={form.title}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, title: e.target.value }))
              }
              className="mt-1.5 block w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#B46A72] focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-[#2D3A47]">
              Description
            </label>
            <textarea
              rows={2}
              value={form.description}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, description: e.target.value }))
              }
              className="mt-1.5 block w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#B46A72] focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-[#2D3A47]">
                Duration (Weeks)
              </label>
              <input
                type="number"
                min={1}
                value={form.durationWeeks}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    durationWeeks: Number(e.target.value),
                  }))
                }
                className="mt-1.5 block w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#B46A72] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-[#2D3A47]">
                Lesson Package
              </label>
              <input
                type="number"
                min={1}
                value={form.lessonPackageCount}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    lessonPackageCount: Number(e.target.value),
                  }))
                }
                className="mt-1.5 block w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#B46A72] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-[#2D3A47]">
                Vehicle Category
              </label>
              <select
                value={form.vehicleCategory}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    vehicleCategory: e.target.value as VehicleCategory,
                  }))
                }
                className="mt-1.5 block w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-[#B46A72] focus:outline-none"
              >
                <option value="Automatic">Automatic</option>
                <option value="Manual">Manual</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-[#2D3A47]">
                Course Fee (₹)
              </label>
              <input
                type="number"
                min={0}
                value={form.fee}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    fee: Number(e.target.value),
                  }))
                }
                className="mt-1.5 block w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#B46A72] focus:outline-none"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2.5 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={() => setIsFormOpen(false)}
              className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-[#2D3A47] hover:bg-slate-50 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-lg bg-[#B46A72] px-4 py-2 text-sm font-medium text-white hover:bg-[#9C565E] cursor-pointer"
            >
              {editing ? 'Save Changes' : 'Create Course'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Course Details Modal */}
      <Modal
        isOpen={Boolean(viewing)}
        title={viewing?.title || 'Course Details'}
        subtitle={viewing ? viewing.vehicleCategory : undefined}
        onClose={() => setViewing(null)}
      >
        {viewing && (
          <div className="space-y-4">
            <p className="text-sm text-[#2D3A47]">{viewing.description}</p>
            <div className="grid grid-cols-2 gap-3 rounded-xl bg-[#FFF7E6] p-4 text-sm">
              <div>
                <p className="text-xs text-[#374151]">Duration</p>
                <p className="font-medium text-[#2D3A47]">
                  {viewing.durationWeeks} weeks
                </p>
              </div>
              <div>
                <p className="text-xs text-[#374151]">Lesson Package</p>
                <p className="font-medium text-[#2D3A47]">
                  {viewing.lessonPackageCount} lessons
                </p>
              </div>
              <div>
                <p className="text-xs text-[#374151]">Fee</p>
                <p className="font-medium text-[#2D3A47] tabular-nums">
                  ₹{viewing.fee.toLocaleString()}
                </p>
              </div>
              <div>
                <p className="text-xs text-[#374151]">Total Enrolled</p>
                <p className="font-medium text-[#2D3A47]">
                  {viewing.enrolledCount} learners
                </p>
              </div>
            </div>

            <div>
              <h4 className="text-sm font-semibold text-[#2D3A47]">
                Sample Enrolled Learners
              </h4>
              <div className="mt-2 flex flex-wrap gap-2">
                {enrolledLearners.length === 0 ? (
                  <p className="text-xs text-[#374151]">
                    No sample learners enrolled in this course.
                  </p>
                ) : (
                  enrolledLearners.map((l) => (
                    <StatusBadge key={l.id} label={l.name} tone="teal" />
                  ))
                )}
              </div>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
