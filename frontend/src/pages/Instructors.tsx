import { useEffect, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import {
  Calendar,
  Eye,
  Mail,
  Pencil,
  Phone,
  Plus,
} from 'lucide-react';
import DataTable from '../components/common/DataTable';
import type { TableColumn } from '../components/common/DataTable';
import Modal from '../components/common/Modal';
import PageHeader from '../components/common/PageHeader';
import SearchFilterBar from '../components/common/SearchFilterBar';
import StatusBadge from '../components/common/StatusBadge';
import type { BadgeTone } from '../components/common/StatusBadge';
import {
  getCourseHistoryList,
  saveInstructorAssignedCourses,
} from '../data/attendanceStore';
import {
  FIRSTGEAR_SYNC_EVENT,
  loadInstructors,
  saveInstructors,
  syncFromBackend,
} from '../data/firstgearStore';
import { firstgearApi, getAuthToken } from '../services/apiClient';
import type { InstructorRecord, InstructorStatus } from '../types/admin';

const INSTRUCTORS_STORAGE_KEY = 'firstgear_admin_instructors_v1';

const STATUS_TONE: Record<InstructorStatus, BadgeTone> = {
  Active: 'emerald',
  'On Leave': 'amber',
  Inactive: 'slate',
};

interface InstructorFormState {
  name: string;
  email: string;
  phone: string;
  gender: 'Male' | 'Female' | 'Other';
  course: string;
  status: InstructorStatus;
}

const DEFAULT_FORM: InstructorFormState = {
  name: '',
  email: '',
  phone: '',
  gender: 'Male',
  course: 'Car Learner',
  status: 'Active',
};

export default function Instructors() {
  const availableCourses = useMemo(() => getCourseHistoryList(), []);
  const [instructors, setInstructors] = useState<InstructorRecord[]>(() =>
    loadInstructors()
  );

  useEffect(() => {
    const onSync = () => setInstructors(loadInstructors());
    window.addEventListener(FIRSTGEAR_SYNC_EVENT, onSync);
    return () => window.removeEventListener(FIRSTGEAR_SYNC_EVENT, onSync);
  }, []);
  const [search, setSearch] = useState('');
  const [courseFilter, setCourseFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');

  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editing, setEditing] = useState<InstructorRecord | null>(null);
  const [form, setForm] = useState<InstructorFormState>(DEFAULT_FORM);
  const [formError, setFormError] = useState('');
  const [viewing, setViewing] = useState<InstructorRecord | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return instructors.filter((item) => {
      const matchesSearch =
        !q ||
        item.name.toLowerCase().includes(q) ||
        item.email.toLowerCase().includes(q) ||
        item.id.toLowerCase().includes(q);
      const itemCourses = item.courses || ['Car Learner'];
      const matchesCourse =
        courseFilter === 'all' || itemCourses.includes(courseFilter);
      const matchesStatus =
        statusFilter === 'all' || item.status === statusFilter;
      return matchesSearch && matchesCourse && matchesStatus;
    });
  }, [instructors, search, courseFilter, statusFilter]);

  const openAdd = () => {
    setEditing(null);
    setForm(DEFAULT_FORM);
    setFormError('');
    setIsFormOpen(true);
  };

  const openEdit = (item: InstructorRecord) => {
    setEditing(item);
    setForm({
      name: item.name,
      email: item.email,
      phone: item.phone.replace(/\D/g, '').slice(0, 10),
      gender: item.gender || 'Male',
      course: item.courses?.[0] || 'Car Learner',
      status: item.status,
    });
    setFormError('');
    setIsFormOpen(true);
  };

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setFormError('');

    const trimmedName = form.name.trim();
    const trimmedEmail = form.email.trim();
    const cleanPhone = form.phone.replace(/\D/g, '');

    if (!trimmedName || !trimmedEmail || !form.course) {
      setFormError('Full name, email, and assigned course are required.');
      return;
    }

    if (!/^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/.test(trimmedEmail)) {
      setFormError('Please enter a valid email address (e.g. name@example.com).');
      return;
    }

    if (!/^\d{10}$/.test(cleanPhone)) {
      setFormError('Mobile number must be exactly 10 digits with no symbols.');
      return;
    }

    const selectedCourses = [form.course];

    if (getAuthToken()) {
      try {
        if (editing) {
          await firstgearApi.instructors.update(editing.id, {
            name: form.name.trim(),
            email: form.email.trim(),
            phone: form.phone.trim() || editing.phone,
            gender: form.gender,
            courses: selectedCourses,
            status: form.status,
          });
        } else {
          await firstgearApi.instructors.create({
            name: form.name.trim(),
            email: form.email.trim(),
            phone: form.phone.trim() || '0000000000',
            gender: form.gender,
            courses: selectedCourses,
            status: form.status,
          });
        }
        await syncFromBackend('admin');
        setInstructors(loadInstructors());
        setIsFormOpen(false);
        return;
      } catch (err) {
        alert(err instanceof Error ? err.message : 'Failed to save instructor to PostgreSQL.');
        return;
      }
    }

    let updatedList: InstructorRecord[];
    if (editing) {
      updatedList = instructors.map((item) =>
        item.id === editing.id
          ? {
              ...item,
              name: form.name.trim(),
              email: form.email.trim(),
              phone: form.phone.trim() || item.phone,
              gender: form.gender,
              courses: selectedCourses,
              status: form.status,
            }
          : item
      );
      saveInstructorAssignedCourses(
        editing.id,
        form.email.trim(),
        selectedCourses
      );
    } else {
      const newId = `INS-${200 + instructors.length + 1}`;
      const created: InstructorRecord = {
        id: newId,
        name: form.name.trim(),
        email: form.email.trim(),
        phone: form.phone.trim() || '+1 (555) 310-0000',
        gender: form.gender,
        courses: selectedCourses,
        transmission: 'Both',
        status: form.status,
        availabilityDays: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'],
        workingHours: '09:00 AM – 05:00 PM',
        assignedLearners: [],
        attendanceRate: 'N/A',
        lessonsThisMonth: 0,
        lessonHistory: [],
      };
      updatedList = [created, ...instructors];
      saveInstructorAssignedCourses(newId, created.email, selectedCourses);
    }
    saveInstructors(updatedList);

    setInstructors(updatedList);
    try {
      localStorage.setItem(
        INSTRUCTORS_STORAGE_KEY,
        JSON.stringify(updatedList)
      );
    } catch {
      // Ignore storage errors
    }
    setIsFormOpen(false);
  };

  const columns: TableColumn<InstructorRecord>[] = [
    {
      key: 'instructor',
      header: 'Instructor',
      render: (item) => (
        <div>
          <p className="font-medium text-[#2D3A47]">{item.name}</p>
          <p className="text-xs text-[#374151]">{item.email}</p>
        </div>
      ),
    },
    {
      key: 'courses',
      header: 'Course(s)',
      render: (item) => {
        const list = item.courses && item.courses.length > 0 ? item.courses : ['Car Learner'];
        return (
          <div className="flex flex-wrap gap-1">
            {list.map((c) => (
              <span
                key={c}
                className="rounded-md bg-[#FFF7E6] border border-[#2D3A47]/15 px-2 py-0.5 text-[11px] font-semibold text-[#2D3A47]"
              >
                {c}
              </span>
            ))}
          </div>
        );
      },
    },
    {
      key: 'schedule',
      header: 'Availability',
      headerClassName: 'hidden md:table-cell',
      cellClassName: 'hidden md:table-cell',
      render: (item) => (
        <div>
          <p className="text-xs font-medium text-[#2D3A47]">
            {item.availabilityDays.join(', ')}
          </p>
          <p className="text-[11px] text-[#374151]">{item.workingHours}</p>
        </div>
      ),
    },
    {
      key: 'attendance',
      header: 'Attendance',
      headerClassName: 'hidden sm:table-cell',
      cellClassName: 'hidden sm:table-cell',
      render: (item) => (
        <span className="text-xs font-medium text-[#2D3A47]">
          {item.attendanceRate} ({item.lessonsThisMonth} lessons)
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (item) => (
        <StatusBadge
          label={item.status}
          tone={STATUS_TONE[item.status]}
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
            <span>Profile</span>
          </button>
          <button
            type="button"
            onClick={() => openEdit(item)}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <Pencil className="h-3.5 w-3.5" />
            <span>Edit</span>
          </button>
        </div>
      ),
    },
  ];

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <PageHeader
        title="Instructors"
        description="Manage driving instructors, schedules, assigned learners, and attendance."
        actions={
          <button
            type="button"
            onClick={openAdd}
            className="inline-flex items-center gap-2 rounded-lg bg-[#B46A72] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#9C565E] cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            <span>Add Instructor</span>
          </button>
        }
      />

      <SearchFilterBar
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search instructors by name, email, or ID..."
        filters={
          <>
            <select
              value={courseFilter}
              onChange={(e) => setCourseFilter(e.target.value)}
              aria-label="Filter by course"
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-[#2D3A47] focus:border-[#B46A72] focus:outline-none"
            >
              <option value="all">All Courses</option>
              {availableCourses.map((c) => (
                <option key={c.id} value={c.name}>
                  {c.name}
                </option>
              ))}
            </select>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              aria-label="Filter by status"
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-[#2D3A47] focus:border-[#B46A72] focus:outline-none"
            >
              <option value="all">All Statuses</option>
              <option value="Active">Active</option>
              <option value="On Leave">On Leave</option>
              <option value="Inactive">Inactive</option>
            </select>
          </>
        }
      />

      <DataTable
        columns={columns}
        data={filtered}
        keyExtractor={(item) => item.id}
        emptyTitle="No instructors found"
      />

      {/* Add / Edit Modal */}
      <Modal
        isOpen={isFormOpen}
        title={editing ? `Edit ${editing.name}` : 'Add Instructor'}
        onClose={() => setIsFormOpen(false)}
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          {formError && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
              {formError}
            </div>
          )}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-sm font-medium text-[#2D3A47]">
                Full Name
              </label>
              <input
                required
                type="text"
                value={form.name}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, name: e.target.value }))
                }
                className="mt-1.5 block w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#B46A72] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-[#2D3A47]">
                Email
              </label>
              <input
                required
                type="email"
                placeholder="name@example.com"
                value={form.email}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, email: e.target.value }))
                }
                className="mt-1.5 block w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#B46A72] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-[#2D3A47]">
                Phone (10 digits)
              </label>
              <input
                required
                type="tel"
                inputMode="numeric"
                maxLength={10}
                pattern="\d{10}"
                placeholder="10-digit mobile number"
                value={form.phone}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    phone: e.target.value.replace(/\D/g, '').slice(0, 10),
                  }))
                }
                className="mt-1.5 block w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#B46A72] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-[#2D3A47]">
                Gender
              </label>
              <select
                value={form.gender}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    gender: e.target.value as InstructorFormState['gender'],
                  }))
                }
                className="mt-1.5 block w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-[#B46A72] focus:outline-none"
              >
                <option value="Male">Male</option>
                <option value="Female">Female</option>
                <option value="Other">Other</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-[#2D3A47]">
                Assigned Course *
              </label>
              <select
                required
                value={form.course}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    course: e.target.value,
                  }))
                }
                className="mt-1.5 block w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-[#2D3A47] focus:border-[#B46A72] focus:outline-none"
              >
                {availableCourses.map((c) => (
                  <option key={c.id} value={c.name}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-[#2D3A47]">
                Status
              </label>
              <select
                value={form.status}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    status: e.target.value as InstructorStatus,
                  }))
                }
                className="mt-1.5 block w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-[#B46A72] focus:outline-none"
              >
                <option value="Active">Active</option>
                <option value="On Leave">On Leave</option>
                <option value="Inactive">Inactive</option>
              </select>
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
              {editing ? 'Save Changes' : 'Add Instructor'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Instructor Profile Modal */}
      <Modal
        isOpen={Boolean(viewing)}
        title={viewing?.name || 'Instructor Profile'}
        subtitle={viewing ? viewing.transmission : undefined}
        onClose={() => setViewing(null)}
        maxWidthClass="max-w-2xl"
      >
        {viewing && (
          <div className="space-y-5">
            <div className="grid grid-cols-1 gap-4 rounded-xl bg-[#FFF7E6] p-4 sm:grid-cols-2">
              <div className="flex items-center gap-2 text-sm text-[#2D3A47]">
                <Mail className="h-4 w-4 text-[#374151]" />
                <span>{viewing.email}</span>
              </div>
              <div className="flex items-center gap-2 text-sm text-[#2D3A47]">
                <Phone className="h-4 w-4 text-[#374151]" />
                <span>{viewing.phone}</span>
              </div>
              <div className="flex items-center gap-2 text-sm text-[#2D3A47]">
                <Calendar className="h-4 w-4 text-[#374151]" />
                <span>
                  {viewing.availabilityDays.join(', ')} · {viewing.workingHours}
                </span>
              </div>
              <div className="text-sm text-[#2D3A47]">
                Attendance:{' '}
                <span className="font-semibold text-[#B46A72]">
                  {viewing.attendanceRate}
                </span>{' '}
                ({viewing.lessonsThisMonth} lessons this month)
              </div>
            </div>

            <div>
              <h4 className="text-sm font-semibold text-[#2D3A47]">
                Assigned Learners ({viewing.assignedLearners.length})
              </h4>
              <div className="mt-2 flex flex-wrap gap-2">
                {viewing.assignedLearners.length === 0 ? (
                  <p className="text-xs text-[#374151]">No assigned learners.</p>
                ) : (
                  viewing.assignedLearners.map((name) => (
                    <StatusBadge key={name} label={name} tone="teal" />
                  ))
                )}
              </div>
            </div>

            <div>
              <h4 className="text-sm font-semibold text-[#2D3A47]">
                Recent Lesson History
              </h4>
              <div className="mt-2 space-y-2">
                {viewing.lessonHistory.length === 0 ? (
                  <p className="text-xs text-[#374151]">No lesson history yet.</p>
                ) : (
                  viewing.lessonHistory.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between rounded-lg border border-slate-200 p-3 text-sm"
                    >
                      <div>
                        <p className="font-medium text-[#2D3A47]">
                          {item.learnerName} — {item.topic}
                        </p>
                        <p className="text-xs text-[#374151]">{item.date}</p>
                      </div>
                      <StatusBadge label={item.status} tone="emerald" />
                    </div>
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
