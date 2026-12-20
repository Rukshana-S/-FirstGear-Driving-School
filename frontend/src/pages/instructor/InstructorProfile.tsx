import { useCallback, useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import {
  Briefcase,
  Calendar,
  CheckCircle2,
  Lock,
  RefreshCw,
  User,
} from 'lucide-react';
import PageHeader from '../../components/common/PageHeader';
import StatusBadge from '../../components/common/StatusBadge';
import { useAuth } from '../../context/AuthContext';
import { firstgearApi } from '../../services/apiClient';

interface DbInstructorProfile {
  id: string;
  name: string;
  email: string;
  phone: string;
  gender: string;
  qualification: string;
  licence_number: string;
  courses: string[];
  availability_days: string[];
  status: string;
}

type ProfileTab = 'personal' | 'professional' | 'availability' | 'security';
const ALL_DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export default function InstructorProfile() {
  const { user } = useAuth();
  const [profile, setProfile] = useState<DbInstructorProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<ProfileTab>('personal');

  // Editable personal/availability state
  const [phone, setPhone] = useState('');
  const [gender, setGender] = useState('Male');
  const [qualification, setQualification] = useState('');
  const [availabilityDays, setAvailabilityDays] = useState<string[]>([]);
  const [profileMsg, setProfileMsg] = useState('');
  const [profileErr, setProfileErr] = useState('');

  // Security / Change Password
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [secMsg, setSecMsg] = useState('');
  const [secErr, setSecErr] = useState('');

  const loadProfile = useCallback(async () => {
    setLoading(true);
    setProfileErr('');
    try {
      const data = (await firstgearApi.instructors.me()) as unknown as DbInstructorProfile;
      setProfile(data);
      setPhone(data.phone || '');
      setGender(data.gender || 'Male');
      setQualification(data.qualification || '');
      setAvailabilityDays(
        Array.isArray(data.availability_days) ? data.availability_days : []
      );
    } catch (err) {
      setProfileErr(
        err instanceof Error ? err.message : 'Unable to load instructor profile.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadProfile();
  }, [loadProfile]);

  const handleSaveProfile = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setProfileMsg('');
    setProfileErr('');
    const cleanPhone = phone.replace(/\D/g, '');
    if (!/^\d{10}$/.test(cleanPhone)) {
      setProfileErr('Phone number must be exactly 10 digits with no symbols.');
      return;
    }
    try {
      const updated = (await firstgearApi.instructors.updateMe({
        phone: cleanPhone,
        gender,
        qualification: qualification.trim(),
        availabilityDays,
      })) as unknown as DbInstructorProfile;
      setProfile(updated);
      setProfileMsg('Profile saved to PostgreSQL.');
      window.setTimeout(() => setProfileMsg(''), 4000);
    } catch (err) {
      setProfileErr(
        err instanceof Error ? err.message : 'Failed to save profile.'
      );
    }
  };

  const handleChangePassword = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setSecMsg('');
    setSecErr('');
    if (newPassword.length < 8) {
      setSecErr('New password must be at least 8 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setSecErr('New password and confirmation do not match.');
      return;
    }
    try {
      await firstgearApi.changePassword(currentPassword, newPassword);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setSecMsg('Password updated successfully in PostgreSQL.');
      window.setTimeout(() => setSecMsg(''), 4000);
    } catch (err) {
      setSecErr(
        err instanceof Error ? err.message : 'Failed to update password.'
      );
    }
  };

  const toggleDay = (day: string) => {
    setAvailabilityDays((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day]
    );
  };

  const initials = (profile?.name || user?.name || 'IN')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join('');

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex items-center justify-between">
        <PageHeader
          title="My Profile"
          description="Manage your personal information, qualification, availability, and security settings."
        />
        <button
          type="button"
          onClick={() => void loadProfile()}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-[#2D3A47] cursor-pointer"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {/* Profile Header Card */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
        <div className="flex items-center gap-4">
          <div className="flex h-14 w-14 items-center justify-center rounded-full bg-[#F7C8D3] text-lg font-bold text-[#2D3A47]">
            {initials}
          </div>
          <div>
            <h2 className="text-lg font-bold text-[#2D3A47]">
              {profile?.name || user?.name}
            </h2>
            <p className="text-xs text-[#374151]">
              {profile?.email || user?.email} · Instructor
            </p>
          </div>
        </div>
        <StatusBadge
          label={profile?.status || 'Active'}
          tone={profile?.status === 'Active' ? 'emerald' : 'amber'}
          dot
        />
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2">
        {(
          [
            ['personal', 'Personal Information', User],
            ['professional', 'Professional Info', Briefcase],
            ['availability', 'Availability', Calendar],
            ['security', 'Security', Lock],
          ] as const
        ).map(([key, label, Icon]) => (
          <button
            key={key}
            type="button"
            onClick={() => setActiveTab(key)}
            className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold cursor-pointer ${
              activeTab === key
                ? 'bg-[#2D3A47] text-white'
                : 'border border-slate-200 bg-white text-[#2D3A47]'
            }`}
          >
            <Icon className="h-3.5 w-3.5" />
            <span>{label}</span>
          </button>
        ))}
      </div>

      {profileMsg && (
        <div className="flex items-center gap-2 rounded-xl border border-[#A8B58A] bg-[#A8B58A]/20 px-4 py-2.5 text-xs font-medium text-[#2D3A47]">
          <CheckCircle2 className="h-4 w-4 text-[#A8B58A]" />
          <span>{profileMsg}</span>
        </div>
      )}
      {profileErr && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs text-rose-800">
          {profileErr}
        </div>
      )}

      {/* Tab 1: Personal */}
      {activeTab === 'personal' && (
        <form
          onSubmit={handleSaveProfile}
          className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs"
        >
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-[#374151]">
                Full Name (Admin Managed)
              </label>
              <input
                disabled
                value={profile?.name || user?.name || ''}
                className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-[#2D3A47]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#374151]">
                Email (Admin Managed)
              </label>
              <input
                disabled
                value={profile?.email || user?.email || ''}
                className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-[#2D3A47]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#2D3A47]">
                Phone (10 digits)
              </label>
              <input
                required
                type="tel"
                inputMode="numeric"
                maxLength={10}
                value={phone}
                onChange={(e) =>
                  setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))
                }
                className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-[#2D3A47] focus:border-[#B46A72] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#2D3A47]">
                Gender
              </label>
              <select
                value={gender}
                onChange={(e) => setGender(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-[#2D3A47]"
              >
                <option value="Male">Male</option>
                <option value="Female">Female</option>
                <option value="Other">Other</option>
              </select>
            </div>
          </div>
          <div className="flex justify-end">
            <button
              type="submit"
              className="rounded-xl bg-[#B46A72] px-4 py-2 text-sm font-semibold text-white hover:bg-[#9C565E] cursor-pointer"
            >
              Save Changes
            </button>
          </div>
        </form>
      )}

      {/* Tab 2: Professional */}
      {activeTab === 'professional' && (
        <form
          onSubmit={handleSaveProfile}
          className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs"
        >
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-[#2D3A47]">
                Qualification
              </label>
              <input
                type="text"
                value={qualification}
                onChange={(e) => setQualification(e.target.value)}
                placeholder="e.g. LMV / Certified Defensive Driving Instructor"
                className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-[#2D3A47]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#374151]">
                Driving Licence Number
              </label>
              <input
                disabled
                value={profile?.licence_number || '—'}
                className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-[#2D3A47]"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#374151]">
                Assigned Courses
              </label>
              <div className="mt-1.5 flex flex-wrap gap-2">
                {(profile?.courses || []).length === 0 ? (
                  <span className="text-xs text-[#374151]">None assigned</span>
                ) : (
                  profile!.courses.map((c) => (
                    <span
                      key={c}
                      className="rounded-full bg-[#FFF7E6] px-3 py-1 text-xs font-semibold text-[#2D3A47]"
                    >
                      {c}
                    </span>
                  ))
                )}
              </div>
            </div>
          </div>
          <div className="flex justify-end">
            <button
              type="submit"
              className="rounded-xl bg-[#B46A72] px-4 py-2 text-sm font-semibold text-white hover:bg-[#9C565E] cursor-pointer"
            >
              Save Professional Info
            </button>
          </div>
        </form>
      )}

      {/* Tab 3: Availability */}
      {activeTab === 'availability' && (
        <form
          onSubmit={handleSaveProfile}
          className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs"
        >
          <p className="text-sm font-medium text-[#2D3A47]">
            Available Training Days
          </p>
          <div className="flex flex-wrap gap-2">
            {ALL_DAYS.map((day) => {
              const selected = availabilityDays.includes(day);
              return (
                <button
                  key={day}
                  type="button"
                  onClick={() => toggleDay(day)}
                  className={`rounded-xl border px-4 py-2 text-xs font-semibold cursor-pointer ${
                    selected
                      ? 'border-[#A8B58A] bg-[#A8B58A]/30 text-[#2D3A47]'
                      : 'border-slate-200 bg-white text-[#374151]'
                  }`}
                >
                  {day}
                </button>
              );
            })}
          </div>
          <div className="flex justify-end">
            <button
              type="submit"
              className="rounded-xl bg-[#B46A72] px-4 py-2 text-sm font-semibold text-white hover:bg-[#9C565E] cursor-pointer"
            >
              Save Availability
            </button>
          </div>
        </form>
      )}

      {/* Tab 4: Security */}
      {activeTab === 'security' && (
        <form
          onSubmit={handleChangePassword}
          className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs"
        >
          {secMsg && (
            <div className="rounded-xl border border-[#A8B58A] bg-[#A8B58A]/20 px-4 py-2.5 text-xs font-medium text-[#2D3A47]">
              {secMsg}
            </div>
          )}
          {secErr && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs text-rose-800">
              {secErr}
            </div>
          )}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-medium text-[#2D3A47]">
                Current Password
              </label>
              <input
                required
                type="password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#2D3A47]">
                New Password
              </label>
              <input
                required
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Min 8 characters"
                className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#2D3A47]">
                Confirm New Password
              </label>
              <input
                required
                type="password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
          </div>
          <div className="flex justify-end">
            <button
              type="submit"
              className="rounded-xl bg-[#B46A72] px-4 py-2 text-sm font-semibold text-white hover:bg-[#9C565E] cursor-pointer"
            >
              Change Password
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
