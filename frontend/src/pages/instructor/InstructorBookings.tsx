import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CalendarDays,
  CheckCircle2,
  Clock,
  Eye,
  List,
  MapPin,
  Navigation,
  RefreshCw,
  Search,
  Square,
} from 'lucide-react';
import EmptyState from '../../components/common/EmptyState';
import Modal from '../../components/common/Modal';
import PageHeader from '../../components/common/PageHeader';
import StatCard from '../../components/common/StatCard';
import StatusBadge from '../../components/common/StatusBadge';
import { useAuth } from '../../context/AuthContext';
import { loadFleetVehicles } from '../../data/fleetStore';
import {
  clearVehicleGpsWatch,
  startVehicleGpsWatch,
  stopLiveGpsForVehicle,
} from '../../data/liveGpsService';
import type { LiveGpsEntry } from '../../data/liveGpsService';
import { firstgearApi } from '../../services/apiClient';

interface DbInstructorBooking {
  id: string;
  learner_name: string;
  lesson_type: string;
  booking_date: string;
  start_time: string;
  end_time: string;
  status: 'Scheduled' | 'Completed' | 'Rescheduled' | 'Cancelled';
  vehicle_registration?: string;
  vehicle_model?: string;
  notes?: string;
}

export default function InstructorBookings() {
  const { user } = useAuth();
  const [bookings, setBookings] = useState<DbInstructorBooking[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [viewMode, setViewMode] = useState<'list' | 'calendar'>('list');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [selected, setSelected] = useState<DbInstructorBooking | null>(null);
  const [actionMsg, setActionMsg] = useState('');

  // GPS sharing
  const fleetVehicles = useMemo(() => loadFleetVehicles(), []);
  const [gpsVehicleReg, setGpsVehicleReg] = useState<string>(
    () => fleetVehicles[0]?.registrationNumber || ''
  );
  const [isSharingGps, setIsSharingGps] = useState(false);
  const [liveGps, setLiveGps] = useState<LiveGpsEntry | null>(null);
  const [gpsError, setGpsError] = useState<string | null>(null);
  const watchIdRef = useRef<number | null>(null);

  const loadBookings = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await firstgearApi.bookings.list();
      setBookings(res as DbInstructorBooking[]);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to load assigned bookings.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadBookings();
    return () => {
      clearVehicleGpsWatch(watchIdRef.current);
    };
  }, [loadBookings]);

  const handleStartGps = () => {
    const vehicle = fleetVehicles.find((v) => v.registrationNumber === gpsVehicleReg);
    if (!vehicle) return;
    setGpsError(null);
    clearVehicleGpsWatch(watchIdRef.current);
    const id = startVehicleGpsWatch({
      registrationNumber: vehicle.registrationNumber,
      vehicleModel: vehicle.model,
      instructorName: user?.name || 'Instructor',
      onUpdate: (entry) => {
        setLiveGps(entry);
        setIsSharingGps(true);
        setGpsError(null);
      },
      onError: (msg) => setGpsError(msg),
    });
    if (id !== null) {
      watchIdRef.current = id;
      setIsSharingGps(true);
    }
  };

  const handleStopGps = () => {
    clearVehicleGpsWatch(watchIdRef.current);
    watchIdRef.current = null;
    if (gpsVehicleReg) stopLiveGpsForVehicle(gpsVehicleReg);
    setIsSharingGps(false);
  };

  const handleStatusUpdate = async (
    bookingId: string,
    status: 'Rescheduled' | 'Cancelled'
  ) => {
    try {
      await firstgearApi.bookings.update(bookingId, { status });
      setActionMsg(`Booking marked as ${status}.`);
      setSelected(null);
      await loadBookings();
      window.setTimeout(() => setActionMsg(''), 4000);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update booking.');
    }
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return bookings.filter((b) => {
      const date = String(b.booking_date).slice(0, 10);
      const matchesSearch =
        !q ||
        b.learner_name.toLowerCase().includes(q) ||
        b.lesson_type.toLowerCase().includes(q) ||
        (b.vehicle_registration || '').toLowerCase().includes(q);
      const matchesStatus = statusFilter === 'all' || b.status === statusFilter;
      const matchesFrom = !fromDate || date >= fromDate;
      const matchesTo = !toDate || date <= toDate;
      return matchesSearch && matchesStatus && matchesFrom && matchesTo;
    });
  }, [bookings, search, statusFilter, fromDate, toDate]);

  const groupedByDate = useMemo(() => {
    const map = new Map<string, DbInstructorBooking[]>();
    for (const b of filtered) {
      const d = String(b.booking_date).slice(0, 10);
      const list = map.get(d) || [];
      list.push(b);
      map.set(d, list);
    }
    return Array.from(map.entries()).sort(([a], [b]) => a.localeCompare(b));
  }, [filtered]);

  const upcomingCount = bookings.filter(
    (b) => b.status === 'Scheduled' || b.status === 'Rescheduled'
  ).length;
  const completedCount = bookings.filter((b) => b.status === 'Completed').length;
  const otherCount = bookings.filter(
    (b) => b.status === 'Cancelled' || b.status === 'Rescheduled'
  ).length;

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <PageHeader
          title="My Bookings"
          description="View your assigned driving lessons, switch between list and schedule view, or share live GPS."
        />
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setViewMode('list')}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold cursor-pointer ${
              viewMode === 'list'
                ? 'bg-[#B46A72] text-white'
                : 'border border-slate-200 bg-white text-[#2D3A47]'
            }`}
          >
            <List className="h-3.5 w-3.5" /> List
          </button>
          <button
            type="button"
            onClick={() => setViewMode('calendar')}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold cursor-pointer ${
              viewMode === 'calendar'
                ? 'bg-[#B46A72] text-white'
                : 'border border-slate-200 bg-white text-[#2D3A47]'
            }`}
          >
            <CalendarDays className="h-3.5 w-3.5" /> Schedule
          </button>
          <button
            type="button"
            onClick={() => void loadBookings()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-[#2D3A47] cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Total Bookings" value={bookings.length} detail="All assigned" icon={CalendarDays} tone="navy" />
        <StatCard label="Upcoming" value={upcomingCount} detail="Scheduled & rescheduled" icon={Clock} tone="teal" />
        <StatCard label="Completed" value={completedCount} detail="Finished lessons" icon={CheckCircle2} tone="emerald" />
        <StatCard label="Cancelled / Rescheduled" value={otherCount} detail="Schedule changes" icon={CalendarDays} tone="amber" />
      </div>

      {/* Live GPS Sharing */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="flex items-center gap-2.5">
          <MapPin className="h-4 w-4 text-[#B46A72]" />
          <div>
            <p className="text-sm font-semibold text-[#2D3A47]">Vehicle Live GPS Sharing</p>
            <p className="text-xs text-[#374151]">
              {isSharingGps && liveGps
                ? `Active (${liveGps.lat.toFixed(4)}, ${liveGps.lng.toFixed(4)})`
                : 'Share live device coordinates during lessons for Fleet Overview.'}
            </p>
            {gpsError && <p className="text-xs text-rose-700">{gpsError}</p>}
          </div>
        </div>
        <div className="flex items-center gap-2">
          <select
            value={gpsVehicleReg}
            onChange={(e) => setGpsVehicleReg(e.target.value)}
            className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs text-[#2D3A47]"
          >
            {fleetVehicles.map((v) => (
              <option key={v.id} value={v.registrationNumber}>
                {v.model} ({v.registrationNumber})
              </option>
            ))}
          </select>
          {!isSharingGps ? (
            <button
              type="button"
              onClick={handleStartGps}
              className="inline-flex items-center gap-1 rounded-lg bg-[#B46A72] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#9C565E] cursor-pointer"
            >
              <Navigation className="h-3.5 w-3.5" /> Start GPS
            </button>
          ) : (
            <button
              type="button"
              onClick={handleStopGps}
              className="inline-flex items-center gap-1 rounded-lg bg-[#2D3A47] px-3 py-1.5 text-xs font-semibold text-white cursor-pointer"
            >
              <Square className="h-3.5 w-3.5" /> Stop GPS
            </button>
          )}
        </div>
      </div>

      {actionMsg && (
        <div className="rounded-xl border border-[#A8B58A] bg-[#A8B58A]/20 px-4 py-2.5 text-xs font-medium text-[#2D3A47]">
          {actionMsg}
        </div>
      )}
      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs text-rose-800">
          {error}
        </div>
      )}

      {/* Filters */}
      <div className="grid grid-cols-1 gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:grid-cols-4">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search learner, lesson, vehicle..."
            className="w-full rounded-xl border border-slate-200 py-2 pl-9 pr-3 text-xs text-[#2D3A47] focus:border-[#B46A72] focus:outline-none"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-[#2D3A47]"
        >
          <option value="all">All Statuses</option>
          <option value="Scheduled">Scheduled</option>
          <option value="Completed">Completed</option>
          <option value="Rescheduled">Rescheduled</option>
          <option value="Cancelled">Cancelled</option>
        </select>
        <input
          type="date"
          value={fromDate}
          onChange={(e) => setFromDate(e.target.value)}
          aria-label="From Date"
          className="rounded-xl border border-slate-200 px-3 py-2 text-xs text-[#2D3A47]"
        />
        <input
          type="date"
          value={toDate}
          onChange={(e) => setToDate(e.target.value)}
          aria-label="To Date"
          className="rounded-xl border border-slate-200 px-3 py-2 text-xs text-[#2D3A47]"
        />
      </div>

      {/* List or Schedule View */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white">
          <EmptyState
            title="No assigned bookings found"
            description="Bookings assigned to you in PostgreSQL will appear here."
          />
        </div>
      ) : viewMode === 'list' ? (
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-xs">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-[#FFF7E6] text-xs uppercase text-[#2D3A47]">
                <th className="px-4 py-3 font-semibold">Learner</th>
                <th className="px-4 py-3 font-semibold">Lesson Type</th>
                <th className="px-4 py-3 font-semibold">Date & Time</th>
                <th className="px-4 py-3 font-semibold">Vehicle</th>
                <th className="px-4 py-3 font-semibold">Status</th>
                <th className="px-4 py-3 font-semibold">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((b) => (
                <tr key={b.id} className="hover:bg-[#FFF7E6]/40">
                  <td className="px-4 py-3 font-medium text-[#2D3A47]">
                    {b.learner_name}
                  </td>
                  <td className="px-4 py-3 text-xs text-[#374151]">{b.lesson_type}</td>
                  <td className="px-4 py-3 text-xs text-[#2D3A47]">
                    {String(b.booking_date).slice(0, 10)} · {String(b.start_time).slice(0, 5)} –{' '}
                    {String(b.end_time).slice(0, 5)}
                  </td>
                  <td className="px-4 py-3 text-xs text-[#374151]">
                    {b.vehicle_registration || 'Unassigned'}
                  </td>
                  <td className="px-4 py-3">
                    <StatusBadge
                      label={b.status}
                      tone={
                        b.status === 'Completed'
                          ? 'emerald'
                          : b.status === 'Cancelled'
                            ? 'rose'
                            : b.status === 'Rescheduled'
                              ? 'amber'
                              : 'teal'
                      }
                    />
                  </td>
                  <td className="px-4 py-3">
                    <button
                      type="button"
                      onClick={() => setSelected(b)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-[#2D3A47] hover:bg-slate-50 cursor-pointer"
                    >
                      <Eye className="h-3.5 w-3.5" /> View
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="space-y-4">
          {groupedByDate.map(([date, list]) => (
            <div key={date} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
              <h3 className="mb-3 text-sm font-bold text-[#2D3A47]">{date}</h3>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {list.map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => setSelected(b)}
                    className="rounded-xl border border-slate-200 bg-[#FFF7E6]/50 p-3 text-left hover:border-[#B46A72] cursor-pointer"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-[#B46A72]">
                        {String(b.start_time).slice(0, 5)} – {String(b.end_time).slice(0, 5)}
                      </span>
                      <StatusBadge label={b.status} tone="teal" />
                    </div>
                    <p className="mt-1 font-semibold text-[#2D3A47]">{b.learner_name}</p>
                    <p className="text-xs text-[#374151]">
                      {b.lesson_type} · {b.vehicle_registration || 'Unassigned'}
                    </p>
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Booking Details Modal */}
      <Modal
        isOpen={Boolean(selected)}
        onClose={() => setSelected(null)}
        title="Booking Details"
      >
        {selected && (
          <div className="space-y-4 text-sm text-[#2D3A47]">
            <div className="grid grid-cols-2 gap-3 rounded-xl bg-[#FFF7E6] p-4">
              <div>
                <p className="text-xs text-[#374151]">Learner</p>
                <p className="font-semibold">{selected.learner_name}</p>
              </div>
              <div>
                <p className="text-xs text-[#374151]">Lesson Type</p>
                <p className="font-semibold">{selected.lesson_type}</p>
              </div>
              <div>
                <p className="text-xs text-[#374151]">Date & Time</p>
                <p className="font-semibold">
                  {String(selected.booking_date).slice(0, 10)} ·{' '}
                  {String(selected.start_time).slice(0, 5)}–{String(selected.end_time).slice(0, 5)}
                </p>
              </div>
              <div>
                <p className="text-xs text-[#374151]">Vehicle</p>
                <p className="font-semibold">
                  {selected.vehicle_registration
                    ? `${selected.vehicle_model || ''} (${selected.vehicle_registration})`
                    : 'Unassigned'}
                </p>
              </div>
            </div>
            {(selected.status === 'Scheduled' || selected.status === 'Rescheduled') && (
              <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
                <button
                  type="button"
                  onClick={() => void handleStatusUpdate(selected.id, 'Rescheduled')}
                  className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-[#2D3A47] hover:bg-slate-50 cursor-pointer"
                >
                  Request Reschedule
                </button>
                <button
                  type="button"
                  onClick={() => void handleStatusUpdate(selected.id, 'Cancelled')}
                  className="rounded-lg bg-[#B46A72] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#9C565E] cursor-pointer"
                >
                  Cancel Lesson
                </button>
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
