import { useEffect, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import {
  CheckCircle2,
  Pencil,
  Plus,
  Shield,
  ShieldCheck,
  Sliders,
  UserCheck,
  UserCog,
  UserX,
  Users,
} from 'lucide-react';
import ContentCard from '../components/common/ContentCard';
import DataTable from '../components/common/DataTable';
import type { TableColumn } from '../components/common/DataTable';
import PageHeader from '../components/common/PageHeader';
import RoleBadge from '../components/common/RoleBadge';
import SearchFilterBar from '../components/common/SearchFilterBar';
import StatCard from '../components/common/StatCard';
import StatusBadge from '../components/common/StatusBadge';
import SelfProfileSettings from '../components/settings/SelfProfileSettings';
import UserFormModal from '../components/settings/UserFormModal';
import { hasPermission } from '../config/permissions';
import { ROLE_META, ROLES } from '../config/roles';
import { useAuth } from '../context/AuthContext';
import { appendAdminCreatedInstructorRecords } from '../data/csvQueries';
import {
  FIRSTGEAR_SYNC_EVENT,
  loadManagedUsers,
  saveManagedUsers,
  syncFromBackend,
} from '../data/firstgearStore';
import { firstgearApi, getAuthToken } from '../services/apiClient';
import type { Role } from '../types/auth';
import type { AccountStatus, ManagedUser, UserFormValues } from '../types/user';
import ModulePlaceholder from './ModulePlaceholder';

type SettingsTab = 'users' | 'profile' | 'system';

export default function Settings() {
  const { user: currentUser } = useAuth();

  const canManageUsers = hasPermission(currentUser?.role, 'users:manage');
  const canEditOwnProfile = hasPermission(
    currentUser?.role,
    'settings:profile_self'
  );
  const canAssignRoles = hasPermission(currentUser?.role, 'roles:assign');
  const canToggleStatus = hasPermission(
    currentUser?.role,
    'users:toggle_status'
  );

  const [activeTab, setActiveTab] = useState<SettingsTab>('users');

  // User Management state
  const [users, setUsers] = useState<ManagedUser[]>(() => loadManagedUsers());
  const [apiError, setApiError] = useState('');

  useEffect(() => {
    const onSync = () => setUsers(loadManagedUsers());
    window.addEventListener(FIRSTGEAR_SYNC_EVENT, onSync);
    return () => window.removeEventListener(FIRSTGEAR_SYNC_EVENT, onSync);
  }, []);

  useEffect(() => {
    saveManagedUsers(users);
  }, [users]);
  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState<'all' | Role>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | AccountStatus>('all');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<ManagedUser | null>(null);

  // Admin Profile state
  const [adminProfile, setAdminProfile] = useState({
    name: currentUser?.name || 'Elena Vance',
    email: currentUser?.email || 'admin@firstgear.com',
    phone: '+1 (555) 201-4400',
  });
  const [profileSaved, setProfileSaved] = useState(false);

  // Basic System Settings state
  const [systemSettings, setSystemSettings] = useState({
    schoolName: 'FirstGear Driving Academy',
    supportEmail: 'support@firstgear.com',
    defaultLessonDuration: '60',
    cancellationNoticeHours: '24',
    allowOnlineRequests: true,
  });
  const [systemSaved, setSystemSaved] = useState(false);

  const filteredUsers = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return users.filter((item) => {
      const matchesSearch =
        !query ||
        item.name.toLowerCase().includes(query) ||
        item.email.toLowerCase().includes(query);
      const matchesRole = roleFilter === 'all' || item.role === roleFilter;
      const matchesStatus =
        statusFilter === 'all' || item.status === statusFilter;
      return matchesSearch && matchesRole && matchesStatus;
    });
  }, [users, searchQuery, roleFilter, statusFilter]);

  if (!canManageUsers) {
    return canEditOwnProfile ? <SelfProfileSettings /> : <ModulePlaceholder />;
  }

  const openAddModal = () => {
    setEditingUser(null);
    setIsModalOpen(true);
  };

  const openEditModal = (target: ManagedUser) => {
    setEditingUser(target);
    setIsModalOpen(true);
  };

  const handleSaveUser = async (values: UserFormValues) => {
    setApiError('');
    if (editingUser) {
      const payload =
        editingUser.role === ROLES.ADMIN
          ? { name: values.name, email: values.email, phone: values.phone }
          : {
              name: values.name,
              email: values.email,
              phone: values.phone,
              role: values.role,
              status: values.status === 'inactive' ? 'Inactive' : 'Active',
            };
      if (getAuthToken()) {
        try {
          await firstgearApi.users.update(editingUser.id, payload);
          await syncFromBackend(currentUser?.role);
          setUsers(loadManagedUsers());
        } catch (err) {
          setApiError(err instanceof Error ? err.message : 'Failed to update user in PostgreSQL.');
          return;
        }
      } else {
        setUsers((prev) =>
          prev.map((item) => {
            if (item.id !== editingUser.id) return item;
            if (item.role === ROLES.ADMIN) {
              return { ...item, name: values.name, email: values.email, phone: values.phone };
            }
            return { ...item, ...values };
          })
        );
      }
    } else {
      const safeRole: Role =
        values.role === ROLES.ADMIN ? ROLES.STAFF : values.role;
      if (getAuthToken()) {
        try {
          await firstgearApi.users.create({
            name: values.name,
            email: values.email,
            phone: values.phone || '0000000000',
            role: safeRole,
            status: values.status === 'inactive' ? 'Inactive' : 'Active',
          });
          await syncFromBackend(currentUser?.role);
          setUsers(loadManagedUsers());
        } catch (err) {
          setApiError(err instanceof Error ? err.message : 'Failed to create user in PostgreSQL.');
          return;
        }
      } else {
        const newUserId = `usr-${Date.now()}`;
        const newUser: ManagedUser = {
          id: newUserId,
          ...values,
          role: safeRole,
          joinedAt: new Date().toISOString().slice(0, 10),
        };
        if (safeRole === ROLES.INSTRUCTOR) {
          appendAdminCreatedInstructorRecords(
            { id: newUserId, name: values.name, email: values.email, role: 'INSTRUCTOR', phone: values.phone },
            {
              id: `ins-${Date.now()}`,
              user_id: newUserId,
              gender: values.gender || 'MALE',
              qualification: values.qualification?.trim() || 'LMV',
              status: values.status === 'active' ? 'ACTIVE' : 'INACTIVE',
            }
          );
        }
        setUsers((prev) => [newUser, ...prev]);
      }
    }
    setIsModalOpen(false);
    setEditingUser(null);
  };

  const handleToggleStatus = async (target: ManagedUser) => {
    if (!canToggleStatus) return;
    if (target.id === currentUser?.id || target.role === ROLES.ADMIN) {
      return;
    }
    setApiError('');
    const nextDbStatus = target.status === 'active' ? 'Inactive' : 'Active';
    if (getAuthToken()) {
      try {
        await firstgearApi.users.update(target.id, { status: nextDbStatus });
        await syncFromBackend(currentUser?.role);
        setUsers(loadManagedUsers());
        return;
      } catch (err) {
        setApiError(err instanceof Error ? err.message : 'Failed to update user status.');
        return;
      }
    }
    setUsers((prev) =>
      prev.map((item) =>
        item.id === target.id
          ? { ...item, status: item.status === 'active' ? 'inactive' : 'active' }
          : item
      )
    );
  };

  const handleProfileSave = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setUsers((prev) =>
      prev.map((item) =>
        item.id === currentUser?.id
          ? {
              ...item,
              name: adminProfile.name.trim() || item.name,
              email: adminProfile.email.trim() || item.email,
              phone: adminProfile.phone.trim(),
            }
          : item
      )
    );
    setProfileSaved(true);
    setTimeout(() => setProfileSaved(false), 2500);
  };

  const handleSystemSave = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setSystemSaved(true);
    setTimeout(() => setSystemSaved(false), 2500);
  };

  const activeCount = users.filter((u) => u.status === 'active').length;
  const inactiveCount = users.length - activeCount;
  const roleCount = Object.keys(ROLE_META).length;

  const userColumns: TableColumn<ManagedUser>[] = [
    {
      key: 'user',
      header: 'User',
      render: (item) => {
        const isSelf = item.id === currentUser?.id;
        return (
          <div>
            <p className="font-medium text-[#2D3A47]">
              {item.name}
              {isSelf && (
                <span className="ml-2 text-xs font-normal text-[#374151]">
                  (You)
                </span>
              )}
            </p>
            <p className="text-xs text-[#374151]">{item.email}</p>
          </div>
        );
      },
    },
    {
      key: 'role',
      header: 'Role',
      render: (item) => <RoleBadge role={item.role} />,
    },
    {
      key: 'status',
      header: 'Status',
      render: (item) => (
        <StatusBadge
          label={item.status === 'active' ? 'Active' : 'Inactive'}
          tone={item.status === 'active' ? 'emerald' : 'slate'}
          dot
        />
      ),
    },
    {
      key: 'joined',
      header: 'Joined',
      headerClassName: 'hidden sm:table-cell',
      cellClassName: 'hidden text-xs text-[#374151] sm:table-cell',
      render: (item) => item.joinedAt,
    },
    {
      key: 'actions',
      header: 'Actions',
      headerClassName: 'text-right',
      render: (item) => {
        const isProtectedAdmin =
          item.id === currentUser?.id || item.role === ROLES.ADMIN;

        return (
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => openEditModal(item)}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
            >
              <Pencil className="h-3.5 w-3.5" />
              <span>Edit</span>
            </button>

            {canToggleStatus && (
              <button
                type="button"
                disabled={isProtectedAdmin}
                onClick={() => handleToggleStatus(item)}
                title={
                  isProtectedAdmin
                    ? 'Admin accounts cannot be deactivated'
                    : undefined
                }
                className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer disabled:cursor-not-allowed disabled:opacity-45 ${
                  item.status === 'active'
                    ? 'border-rose-200 bg-rose-50/70 text-rose-700 hover:bg-rose-100/70'
                    : 'border-[#B46A72]/40 bg-[#F7C8D3]/40/70 text-[#B46A72] hover:bg-teal-100/70'
                }`}
              >
                {item.status === 'active' ? (
                  <>
                    <UserX className="h-3.5 w-3.5" />
                    <span>Deactivate</span>
                  </>
                ) : (
                  <>
                    <UserCheck className="h-3.5 w-3.5" />
                    <span>Activate</span>
                  </>
                )}
              </button>
            )}
          </div>
        );
      },
    },
  ];

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <PageHeader
        title="Settings"
        description="Manage platform users, your Admin profile, and basic school preferences."
        actions={
          activeTab === 'users' ? (
            <button
              type="button"
              onClick={openAddModal}
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#B46A72] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#9C565E] transition-colors cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              <span>Add User</span>
            </button>
          ) : undefined
        }
      />

      {/* Settings Navigation Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        <button
          type="button"
          onClick={() => setActiveTab('users')}
          className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-medium transition-colors cursor-pointer ${
            activeTab === 'users'
              ? 'bg-[#2D3A47] text-white'
              : 'bg-white text-[#2D3A47] hover:bg-slate-100'
          }`}
        >
          <Users className="h-4 w-4" />
          <span>User Management</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('profile')}
          className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-medium transition-colors cursor-pointer ${
            activeTab === 'profile'
              ? 'bg-[#2D3A47] text-white'
              : 'bg-white text-[#2D3A47] hover:bg-slate-100'
          }`}
        >
          <UserCog className="h-4 w-4" />
          <span>Admin Profile</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('system')}
          className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-medium transition-colors cursor-pointer ${
            activeTab === 'system'
              ? 'bg-[#2D3A47] text-white'
              : 'bg-white text-[#2D3A47] hover:bg-slate-100'
          }`}
        >
          <Sliders className="h-4 w-4" />
          <span>System Settings</span>
        </button>
      </div>

      {activeTab === 'users' && (
        <div className="space-y-5">
          {apiError && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm text-rose-800">
              {apiError}
            </div>
          )}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard
              label="Total Users"
              value={users.length}
              detail="All registered accounts"
              icon={Users}
              tone="navy"
            />
            <StatCard
              label="Active Users"
              value={activeCount}
              detail="Enabled for sign-in"
              icon={UserCheck}
              tone="emerald"
            />
            <StatCard
              label="Inactive Users"
              value={inactiveCount}
              detail="Deactivated accounts"
              icon={UserX}
              tone="amber"
            />
            <StatCard
              label="Configured Roles"
              value={roleCount}
              detail="Admin, Staff, Instructor, Learner"
              icon={Shield}
              tone="teal"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#374151]">
            <span>
              Showing {filteredUsers.length} of {users.length} accounts
            </span>
            <span className="inline-flex items-center gap-1.5 text-[#374151]">
              <ShieldCheck className="h-3.5 w-3.5 text-[#B46A72]" />
              Admin roles &amp; statuses are protected
            </span>
          </div>

          <SearchFilterBar
            searchValue={searchQuery}
            onSearchChange={setSearchQuery}
            searchPlaceholder="Search by name or email..."
            filters={
              <>
                <select
                  value={roleFilter}
                  onChange={(e) => setRoleFilter(e.target.value as 'all' | Role)}
                  aria-label="Filter by role"
                  className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-[#2D3A47] focus:border-[#B46A72] focus:outline-none focus:ring-2 focus:ring-[#B46A72]/20"
                >
                  <option value="all">All Roles</option>
                  {Object.values(ROLES).map((roleKey) => (
                    <option key={roleKey} value={roleKey}>
                      {ROLE_META[roleKey].label}
                    </option>
                  ))}
                </select>

                <select
                  value={statusFilter}
                  onChange={(e) =>
                    setStatusFilter(e.target.value as 'all' | AccountStatus)
                  }
                  aria-label="Filter by status"
                  className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-[#2D3A47] focus:border-[#B46A72] focus:outline-none focus:ring-2 focus:ring-[#B46A72]/20"
                >
                  <option value="all">All Statuses</option>
                  <option value="active">Active</option>
                  <option value="inactive">Inactive</option>
                </select>
              </>
            }
          />

          <DataTable
            columns={userColumns}
            data={filteredUsers}
            keyExtractor={(item) => item.id}
            emptyTitle="No matching users found"
            emptyDescription="Try adjusting your search or filter criteria."
          />
        </div>
      )}

      {activeTab === 'profile' && (
        <ContentCard
          title="Admin Profile Information"
          subtitle="Update your permitted contact details. Role assignment is locked."
          headerAction={<StatusBadge label="Admin" tone="teal" />}
          className="max-w-2xl"
        >
          <form onSubmit={handleProfileSave} className="space-y-4">
            <div>
              <label
                htmlFor="admin-name"
                className="block text-sm font-medium text-[#2D3A47]"
              >
                Full Name
              </label>
              <input
                id="admin-name"
                type="text"
                value={adminProfile.name}
                onChange={(e) =>
                  setAdminProfile((prev) => ({ ...prev, name: e.target.value }))
                }
                className="mt-1.5 block w-full rounded-lg border border-slate-200 px-3.5 py-2 text-sm text-[#2D3A47] focus:border-[#B46A72] focus:outline-none focus:ring-2 focus:ring-[#B46A72]/20"
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="admin-email"
                  className="block text-sm font-medium text-[#2D3A47]"
                >
                  Email Address
                </label>
                <input
                  id="admin-email"
                  type="email"
                  value={adminProfile.email}
                  onChange={(e) =>
                    setAdminProfile((prev) => ({
                      ...prev,
                      email: e.target.value,
                    }))
                  }
                  className="mt-1.5 block w-full rounded-lg border border-slate-200 px-3.5 py-2 text-sm text-[#2D3A47] focus:border-[#B46A72] focus:outline-none focus:ring-2 focus:ring-[#B46A72]/20"
                />
              </div>

              <div>
                <label
                  htmlFor="admin-phone"
                  className="block text-sm font-medium text-[#2D3A47]"
                >
                  Phone Number
                </label>
                <input
                  id="admin-phone"
                  type="tel"
                  value={adminProfile.phone}
                  onChange={(e) =>
                    setAdminProfile((prev) => ({
                      ...prev,
                      phone: e.target.value,
                    }))
                  }
                  className="mt-1.5 block w-full rounded-lg border border-slate-200 px-3.5 py-2 text-sm text-[#2D3A47] focus:border-[#B46A72] focus:outline-none focus:ring-2 focus:ring-[#B46A72]/20"
                />
              </div>
            </div>

            <div className="flex items-center justify-between pt-2">
              {profileSaved ? (
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700">
                  <CheckCircle2 className="h-4 w-4" />
                  Profile updated in session state
                </span>
              ) : (
                <span />
              )}
              <button
                type="submit"
                className="rounded-lg bg-[#B46A72] px-4 py-2 text-sm font-medium text-white hover:bg-[#9C565E] transition-colors cursor-pointer"
              >
                Save Profile
              </button>
            </div>
          </form>
        </ContentCard>
      )}

      {activeTab === 'system' && (
        <ContentCard
          title="Basic System Settings"
          subtitle="General driving school configuration (mock frontend state)."
          className="max-w-2xl"
        >
          <form onSubmit={handleSystemSave} className="space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="school-name"
                  className="block text-sm font-medium text-[#2D3A47]"
                >
                  Driving School Name
                </label>
                <input
                  id="school-name"
                  type="text"
                  value={systemSettings.schoolName}
                  onChange={(e) =>
                    setSystemSettings((prev) => ({
                      ...prev,
                      schoolName: e.target.value,
                    }))
                  }
                  className="mt-1.5 block w-full rounded-lg border border-slate-200 px-3.5 py-2 text-sm text-[#2D3A47] focus:border-[#B46A72] focus:outline-none focus:ring-2 focus:ring-[#B46A72]/20"
                />
              </div>

              <div>
                <label
                  htmlFor="support-email"
                  className="block text-sm font-medium text-[#2D3A47]"
                >
                  Support Email
                </label>
                <input
                  id="support-email"
                  type="email"
                  value={systemSettings.supportEmail}
                  onChange={(e) =>
                    setSystemSettings((prev) => ({
                      ...prev,
                      supportEmail: e.target.value,
                    }))
                  }
                  className="mt-1.5 block w-full rounded-lg border border-slate-200 px-3.5 py-2 text-sm text-[#2D3A47] focus:border-[#B46A72] focus:outline-none focus:ring-2 focus:ring-[#B46A72]/20"
                />
              </div>

              <div>
                <label
                  htmlFor="lesson-duration"
                  className="block text-sm font-medium text-[#2D3A47]"
                >
                  Default Lesson Duration
                </label>
                <select
                  id="lesson-duration"
                  value={systemSettings.defaultLessonDuration}
                  onChange={(e) =>
                    setSystemSettings((prev) => ({
                      ...prev,
                      defaultLessonDuration: e.target.value,
                    }))
                  }
                  className="mt-1.5 block w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-[#2D3A47] focus:border-[#B46A72] focus:outline-none focus:ring-2 focus:ring-[#B46A72]/20"
                >
                  <option value="45">45 minutes</option>
                  <option value="60">60 minutes</option>
                  <option value="90">90 minutes</option>
                </select>
              </div>

              <div>
                <label
                  htmlFor="cancel-notice"
                  className="block text-sm font-medium text-[#2D3A47]"
                >
                  Cancellation Notice (Hours)
                </label>
                <input
                  id="cancel-notice"
                  type="number"
                  min={1}
                  max={72}
                  value={systemSettings.cancellationNoticeHours}
                  onChange={(e) =>
                    setSystemSettings((prev) => ({
                      ...prev,
                      cancellationNoticeHours: e.target.value,
                    }))
                  }
                  className="mt-1.5 block w-full rounded-lg border border-slate-200 px-3.5 py-2 text-sm text-[#2D3A47] focus:border-[#B46A72] focus:outline-none focus:ring-2 focus:ring-[#B46A72]/20"
                />
              </div>
            </div>

            <label className="flex items-center gap-2.5 pt-1 text-sm text-[#2D3A47] cursor-pointer">
              <input
                type="checkbox"
                checked={systemSettings.allowOnlineRequests}
                onChange={(e) =>
                  setSystemSettings((prev) => ({
                    ...prev,
                    allowOnlineRequests: e.target.checked,
                  }))
                }
                className="h-4 w-4 rounded border-slate-300 text-[#B46A72] focus:ring-[#B46A72]"
              />
              <span>Allow learners to submit online booking requests</span>
            </label>

            <div className="flex items-center justify-between border-t border-slate-100 pt-4">
              {systemSaved ? (
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700">
                  <CheckCircle2 className="h-4 w-4" />
                  Settings saved in session state
                </span>
              ) : (
                <span />
              )}
              <button
                type="submit"
                className="rounded-lg bg-[#B46A72] px-4 py-2 text-sm font-medium text-white hover:bg-[#9C565E] transition-colors cursor-pointer"
              >
                Save Settings
              </button>
            </div>
          </form>
        </ContentCard>
      )}

      <UserFormModal
        isOpen={isModalOpen}
        editingUser={editingUser}
        canAssignRoles={canAssignRoles}
        onClose={() => {
          setIsModalOpen(false);
          setEditingUser(null);
        }}
        onSubmit={handleSaveUser}
      />
    </div>
  );
}
