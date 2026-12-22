import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Car,
  CheckCircle2,
  Clock,
  FileWarning,
  IndianRupee,
  RefreshCw,
  Search,
  ShieldAlert,
  TrendingUp,
  Wrench,
} from 'lucide-react';
import Modal from '../../common/Modal';
import {
  FleetStatusDonuts,
  FleetTrendAreaChart,
  RevenueVsMaintenanceSvgChart,
} from './FleetCharts';
import { firstgearApi } from '../../../services/apiClient';
import type { FleetAnalyticsResponse, FleetVehicleMetric } from './types';

function presetDates(preset: '7d' | '30d' | '90d' | '6m' | '12m') {
  const to = new Date().toISOString().slice(0, 10);
  const d = new Date(`${to}T00:00:00Z`);
  const days =
    preset === '7d' ? 6 : preset === '30d' ? 29 : preset === '90d' ? 89 : preset === '6m' ? 179 : 364;
  d.setUTCDate(d.getUTCDate() - days);
  return { from: d.toISOString().slice(0, 10), to };
}

export default function FleetAnalyticsView() {
  const initialRange = presetDates('30d');
  const [preset, setPreset] = useState<'7d' | '30d' | '90d' | '6m' | '12m' | 'custom'>('30d');
  const [fromDate, setFromDate] = useState(initialRange.from);
  const [toDate, setToDate] = useState(initialRange.to);
  const [vehicleType, setVehicleType] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState<'revenue' | 'maintenance' | 'netContribution' | 'utilisation' | 'bookings'>('revenue');
  const [page, setPage] = useState(1);
  const PAGE_SIZE = 8;

  const [data, setData] = useState<FleetAnalyticsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [selectedVehicleId, setSelectedVehicleId] = useState<string | null>(null);
  const [vehicleDetails, setVehicleDetails] = useState<Record<string, unknown> | null>(null);
  const [detailsLoading, setDetailsLoading] = useState(false);

  const fetchFleet = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = (await firstgearApi.analytics.fleet({
        fromDate,
        toDate,
        vehicleType,
        status: statusFilter,
        search: search.trim() || undefined,
        sortBy,
        sortDir: 'desc',
      })) as FleetAnalyticsResponse;
      setData(res);
      setPage(1);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load Fleet Analytics.');
    } finally {
      setLoading(false);
    }
  }, [fromDate, search, sortBy, statusFilter, toDate, vehicleType]);

  useEffect(() => {
    void fetchFleet();
  }, [fetchFleet]);

  const openVehicleDetails = async (vehicleId: string) => {
    setSelectedVehicleId(vehicleId);
    setDetailsLoading(true);
    setVehicleDetails(null);
    try {
      const res = (await firstgearApi.analytics.fleetVehicleDetails(vehicleId)) as Record<string, unknown>;
      setVehicleDetails(res);
    } catch {
      setVehicleDetails(null);
    } finally {
      setDetailsLoading(false);
    }
  };

  const applyPreset = (p: '7d' | '30d' | '90d' | '6m' | '12m') => {
    const r = presetDates(p);
    setPreset(p);
    setFromDate(r.from);
    setToDate(r.to);
  };

  if (loading && !data) {
    return (
      <div className="rounded-2xl border border-[#DFB6B2] bg-white p-10 text-center text-sm text-[#522B5B]">
        Loading Fleet Intelligence from PostgreSQL...
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex items-center justify-between rounded-2xl border border-rose-200 bg-rose-50 px-5 py-4 text-sm text-rose-900">
        <div className="flex items-center gap-2">
          <AlertTriangle className="h-4 w-4" />
          <span>{error}</span>
        </div>
        <button
          type="button"
          onClick={() => void fetchFleet()}
          className="inline-flex items-center gap-1 rounded-xl bg-[#B46A72] px-3 py-1.5 text-xs font-semibold text-white"
        >
          <RefreshCw className="h-3.5 w-3.5" /> Retry
        </button>
      </div>
    );
  }

  if (!data) return null;

  const { overview, vehicles, trends, expiryAlerts, expirySummary, maintenanceIntelligence } = data;
  const maxRevenue = Math.max(...vehicles.map((v) => v.revenueGenerated), 1);
  const maxMaint = Math.max(...vehicles.map((v) => v.maintenanceExpenditure), 1);
  const maxUsage = Math.max(...vehicles.map((v) => v.completedBookings), 1);
  const totalPages = Math.max(1, Math.ceil(vehicles.length / PAGE_SIZE));
  const pagedVehicles = vehicles.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  return (
    <div className="space-y-6">
      {/* Global Date & Filter Bar */}
      <div className="rounded-2xl border border-[#DFB6B2] bg-white p-4 shadow-xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                ['7d', 'Last 7 days'],
                ['30d', 'Last 30 days'],
                ['90d', 'Last 90 days'],
                ['6m', '6 months'],
                ['12m', '12 months'],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => applyPreset(k)}
                className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition cursor-pointer ${
                  preset === k
                    ? 'bg-[#2D3A47] text-white'
                    : 'bg-[#FFF7E6] text-[#2D3A47] hover:bg-[#F7C8D3]/50'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <input
              type="date"
              value={fromDate}
              onChange={(e) => {
                setPreset('custom');
                setFromDate(e.target.value);
              }}
              className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-[#2D3A47]"
            />
            <span className="text-[#374151]">to</span>
            <input
              type="date"
              value={toDate}
              onChange={(e) => {
                setPreset('custom');
                setToDate(e.target.value);
              }}
              className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-[#2D3A47]"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search registration or model..."
              className="w-full rounded-lg border border-slate-200 bg-[#FFF7E6]/40 py-1.5 pl-8 pr-3 text-xs text-[#2D3A47]"
            />
          </div>
          <select
            value={vehicleType}
            onChange={(e) => setVehicleType(e.target.value)}
            className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs text-[#2D3A47]"
          >
            <option value="all">All Vehicle Types</option>
            <option value="Car">Car</option>
            <option value="Two-Wheeler">Two-Wheeler</option>
          </select>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs text-[#2D3A47]"
          >
            <option value="all">All Statuses</option>
            <option value="Available">Available</option>
            <option value="In Use">In Use</option>
            <option value="Under Maintenance">Under Maintenance</option>
            <option value="Retired">Retired</option>
          </select>
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
            className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs text-[#2D3A47]"
          >
            <option value="revenue">Sort: Highest Revenue</option>
            <option value="netContribution">Sort: Net Contribution</option>
            <option value="maintenance">Sort: Maintenance Cost</option>
            <option value="utilisation">Sort: Utilisation %</option>
            <option value="bookings">Sort: Completed Bookings</option>
          </select>
        </div>
        <p className="text-[11px] text-[#522B5B]">{data.methodologyNote}</p>
      </div>

      {/* 8 Top-level KPI Cards */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { label: 'Total Vehicles', value: overview.totalVehicles, sub: 'Registered fleet', icon: Car, tone: 'bg-white' },
          { label: 'Available Vehicles', value: overview.availableVehicles, sub: 'Ready for booking', icon: CheckCircle2, tone: 'bg-[#A8B58A]/15' },
          { label: 'Currently In Use', value: overview.inUseVehicles, sub: 'Active on lessons', icon: Activity, tone: 'bg-[#A9B7C6]/20' },
          { label: 'Under Maintenance', value: overview.underMaintenanceVehicles, sub: 'In service bay', icon: Wrench, tone: 'bg-[#F7C8D3]/35' },
          { label: 'Docs Expiring (<=30d)', value: overview.documentsExpiringSoon, sub: `${expirySummary.expired} expired`, icon: FileWarning, tone: 'bg-rose-50' },
          {
            label: 'Total Fleet Revenue',
            value: `₹${overview.totalFleetRevenue.toLocaleString()}`,
            sub: overview.revenueChangePct !== null ? `${overview.revenueChangePct >= 0 ? '+' : ''}${overview.revenueChangePct}% vs prev period` : 'Completed bookings',
            icon: IndianRupee,
            tone: 'bg-white',
          },
          {
            label: 'Maintenance Expenditure',
            value: `₹${overview.totalMaintenanceExpenditure.toLocaleString()}`,
            sub: overview.maintChangePct !== null ? `${overview.maintChangePct >= 0 ? '+' : ''}${overview.maintChangePct}% vs prev · Fuel/Ins: ₹${overview.totalFuelAndOtherExpenses.toLocaleString()}` : `Fuel/Ins separate: ₹${overview.totalFuelAndOtherExpenses.toLocaleString()}`,
            icon: Wrench,
            tone: 'bg-white',
          },
          {
            label: 'Fleet Utilisation Rate',
            value: `${overview.fleetUtilisationRate}%`,
            sub: `Net contribution: ₹${overview.netContribution.toLocaleString()}`,
            icon: TrendingUp,
            tone: 'bg-[#FFF7E6]',
          },
        ].map((card) => (
          <div key={card.label} className={`rounded-2xl border border-[#DFB6B2] p-4 shadow-xs ${card.tone}`}>
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#522B5B]">{card.label}</span>
              <card.icon className="h-4 w-4 text-[#B46A72]" />
            </div>
            <p className="mt-2 text-2xl font-bold text-[#190019]">{card.value}</p>
            <p className="mt-1 text-[11px] text-[#374151]">{card.sub}</p>
          </div>
        ))}
      </div>

      {/* Interactive SVG Donut Breakdowns */}
      <FleetStatusDonuts overview={overview} expirySummary={expirySummary} />

      {/* Grouped Dual-Bar SVG Chart + Daily Area Trend Chart */}
      <RevenueVsMaintenanceSvgChart
        vehicles={vehicles}
        onSelectVehicle={(id) => void openVehicleDetails(id)}
      />
      <FleetTrendAreaChart trends={trends} />

      {/* Charts Grid: Revenue by Vehicle + Maintenance Cost by Vehicle */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-[#DFB6B2] bg-white p-5 shadow-xs">
          <h3 className="text-sm font-bold text-[#190019]">Revenue Generated by Vehicle (₹)</h3>
          <p className="text-xs text-[#522B5B]">Click any vehicle bar to inspect its full history.</p>
          <div className="mt-4 space-y-2.5">
            {[...vehicles]
              .sort((a, b) => b.revenueGenerated - a.revenueGenerated)
              .slice(0, 8)
              .map((v) => (
                <button
                  key={v.vehicleId}
                  type="button"
                  onClick={() => void openVehicleDetails(v.vehicleId)}
                  className="w-full text-left group cursor-pointer"
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-[#2D3A47] group-hover:text-[#B46A72]">
                      {v.registrationNumber} · {v.name}
                    </span>
                    <span className="font-bold text-[#2D3A47]">
                      ₹{v.revenueGenerated.toLocaleString()}
                    </span>
                  </div>
                  <div className="mt-1 h-2.5 w-full overflow-hidden rounded-full bg-[#FFF7E6]">
                    <div
                      className="h-full rounded-full bg-[#A8B58A] transition-all"
                      style={{ width: `${Math.round((v.revenueGenerated / maxRevenue) * 100)}%` }}
                    />
                  </div>
                </button>
              ))}
          </div>
        </div>

        <div className="rounded-2xl border border-[#DFB6B2] bg-white p-5 shadow-xs">
          <h3 className="text-sm font-bold text-[#190019]">Maintenance Cost by Vehicle (₹)</h3>
          <p className="text-xs text-[#522B5B]">Service & repair expenditure (excluding fuel/insurance).</p>
          <div className="mt-4 space-y-2.5">
            {[...vehicles]
              .sort((a, b) => b.maintenanceExpenditure - a.maintenanceExpenditure)
              .slice(0, 8)
              .map((v) => (
                <button
                  key={v.vehicleId}
                  type="button"
                  onClick={() => void openVehicleDetails(v.vehicleId)}
                  className="w-full text-left group cursor-pointer"
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-[#2D3A47] group-hover:text-[#B46A72]">
                      {v.registrationNumber} · {v.name}
                    </span>
                    <span className="font-bold text-[#B46A72]">
                      ₹{v.maintenanceExpenditure.toLocaleString()}
                    </span>
                  </div>
                  <div className="mt-1 h-2.5 w-full overflow-hidden rounded-full bg-[#FFF7E6]">
                    <div
                      className="h-full rounded-full bg-[#B46A72] transition-all"
                      style={{ width: `${Math.round((v.maintenanceExpenditure / maxMaint) * 100)}%` }}
                    />
                  </div>
                </button>
              ))}
          </div>
        </div>
      </div>

      {/* Revenue vs Maintenance + Usage Frequency & Utilisation Trends */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-[#DFB6B2] bg-white p-5 shadow-xs">
          <h3 className="text-sm font-bold text-[#190019]">Revenue vs Maintenance & Net Contribution</h3>
          <p className="text-xs text-[#522B5B]">Net contribution = Completed booking revenue minus maintenance expenditure.</p>
          <div className="mt-4 space-y-3">
            {vehicles.slice(0, 6).map((v) => (
              <div key={v.vehicleId} className="rounded-xl border border-slate-100 bg-[#FFF7E6]/40 p-3 text-xs">
                <div className="flex items-center justify-between font-semibold text-[#2D3A47]">
                  <span>{v.registrationNumber} ({v.vehicleType})</span>
                  <span className={v.netContribution >= 0 ? 'text-emerald-700' : 'text-rose-700'}>
                    Net: ₹{v.netContribution.toLocaleString()}
                  </span>
                </div>
                <div className="mt-2 grid grid-cols-2 gap-2 text-[11px] text-[#374151]">
                  <span>Revenue: ₹{v.revenueGenerated.toLocaleString()}</span>
                  <span>Maintenance: ₹{v.maintenanceExpenditure.toLocaleString()}</span>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-2xl border border-[#DFB6B2] bg-white p-5 shadow-xs">
          <h3 className="text-sm font-bold text-[#190019]">Vehicle Usage Frequency</h3>
          <p className="text-xs text-[#522B5B]">Most frequently used vehicles by completed lessons & utilisation %.</p>
          <div className="mt-4 space-y-3">
            {[...vehicles]
              .sort((a, b) => b.completedBookings - a.completedBookings)
              .slice(0, 6)
              .map((v) => (
                <button
                  key={v.vehicleId}
                  type="button"
                  onClick={() => void openVehicleDetails(v.vehicleId)}
                  className="flex w-full items-center justify-between text-left text-xs group cursor-pointer"
                >
                  <span className="w-40 truncate font-medium text-[#2D3A47] group-hover:text-[#B46A72]">
                    {v.registrationNumber}
                  </span>
                  <div className="mx-3 h-2.5 flex-1 overflow-hidden rounded-full bg-[#FFF7E6]">
                    <div
                      className="h-full rounded-full bg-[#2D3A47]"
                      style={{ width: `${Math.round((v.completedBookings / maxUsage) * 100)}%` }}
                    />
                  </div>
                  <span className="font-semibold text-[#2D3A47]">
                    {v.completedBookings} lessons ({v.utilisationRate}%)
                  </span>
                </button>
              ))}
          </div>
        </div>
      </div>

      {/* Document Expiry Monitoring + Maintenance Intelligence */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-[#DFB6B2] bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-[#190019]">Document Expiry Monitoring</h3>
              <p className="text-xs text-[#522B5B]">Dynamically calculated against today's date.</p>
            </div>
            <ShieldAlert className="h-4 w-4 text-[#B46A72]" />
          </div>
          <div className="mt-3 grid grid-cols-4 gap-2 text-center text-[11px]">
            <div className="rounded-lg bg-rose-50 p-2 font-semibold text-rose-800">Expired: {expirySummary.expired}</div>
            <div className="rounded-lg bg-orange-50 p-2 font-semibold text-orange-800">&lt;=7d: {expirySummary.within7Days}</div>
            <div className="rounded-lg bg-amber-50 p-2 font-semibold text-amber-800">&lt;=30d: {expirySummary.within30Days}</div>
            <div className="rounded-lg bg-emerald-50 p-2 font-semibold text-emerald-800">Valid: {expirySummary.valid + expirySummary.within60Days}</div>
          </div>
          <div className="mt-3 max-h-60 space-y-2 overflow-y-auto pr-1">
            {expiryAlerts.slice(0, 12).map((a) => {
              const badge =
                a.severity === 'red'
                  ? 'bg-rose-100 text-rose-900'
                  : a.severity === 'orange'
                  ? 'bg-orange-100 text-orange-900'
                  : a.severity === 'yellow'
                  ? 'bg-amber-100 text-amber-900'
                  : 'bg-emerald-100 text-emerald-900';
              return (
                <div key={a.id} className="flex items-center justify-between rounded-lg border border-slate-100 p-2.5 text-xs">
                  <div>
                    <p className="font-semibold text-[#2D3A47]">{a.registrationNumber} · {a.documentType}</p>
                    <p className="text-[11px] text-[#374151]">Expires: {a.expiryDate}</p>
                  </div>
                  <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${badge}`}>
                    {a.remainingDays < 0 ? `${Math.abs(a.remainingDays)}d overdue` : `${a.remainingDays}d left`}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        <div className="rounded-2xl border border-[#DFB6B2] bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-[#190019]">Maintenance Intelligence</h3>
              <p className="text-xs text-[#522B5B]">Scheduled servicing vs unexpected repairs & service-due alerts.</p>
            </div>
            <Clock className="h-4 w-4 text-[#B46A72]" />
          </div>
          <div className="mt-3 grid grid-cols-2 gap-3 text-xs sm:grid-cols-3">
            <div className="rounded-xl bg-[#FFF7E6] p-3">
              <p className="text-[#374151]">Total Events</p>
              <p className="mt-1 text-lg font-bold text-[#2D3A47]">{maintenanceIntelligence.totalEvents}</p>
            </div>
            <div className="rounded-xl bg-[#FFF7E6] p-3">
              <p className="text-[#374151]">Avg Cost / Vehicle</p>
              <p className="mt-1 text-lg font-bold text-[#2D3A47]">₹{maintenanceIntelligence.avgCostPerVehicle.toLocaleString()}</p>
            </div>
            <div className="rounded-xl bg-[#FFF7E6] p-3">
              <p className="text-[#374151]">Due / Overdue</p>
              <p className="mt-1 text-lg font-bold text-[#B46A72]">
                {maintenanceIntelligence.dueForServiceCount + maintenanceIntelligence.overdueCount}
              </p>
            </div>
            <div className="rounded-xl border border-slate-100 p-3">
              <p className="text-[#374151]">Scheduled Servicing</p>
              <p className="mt-1 font-bold text-emerald-700">{maintenanceIntelligence.scheduledEvents} events</p>
            </div>
            <div className="rounded-xl border border-slate-100 p-3">
              <p className="text-[#374151]">Repairs / Other</p>
              <p className="mt-1 font-bold text-[#B46A72]">{maintenanceIntelligence.repairEvents} events</p>
            </div>
            <div className="rounded-xl border border-slate-100 p-3">
              <p className="text-[#374151]">Upcoming Scheduled</p>
              <p className="mt-1 font-bold text-[#2D3A47]">{maintenanceIntelligence.upcomingCount}</p>
            </div>
          </div>
        </div>
      </div>

      {/* Interactive Vehicle Performance Table */}
      <div className="rounded-2xl border border-[#DFB6B2] bg-white p-5 shadow-xs">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-[#190019]">Vehicle Performance & Financial Table</h3>
          <span className="text-xs text-[#522B5B]">Showing {pagedVehicles.length} of {vehicles.length} vehicles</span>
        </div>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-[#FFF7E6] text-[#2D3A47]">
              <tr>
                <th className="px-3 py-2.5 font-semibold">Registration</th>
                <th className="px-3 py-2.5 font-semibold">Vehicle / Model</th>
                <th className="px-3 py-2.5 font-semibold">Type</th>
                <th className="px-3 py-2.5 font-semibold">Status</th>
                <th className="px-3 py-2.5 font-semibold">Bookings</th>
                <th className="px-3 py-2.5 font-semibold">Revenue (₹)</th>
                <th className="px-3 py-2.5 font-semibold">Maint (₹)</th>
                <th className="px-3 py-2.5 font-semibold">Net Contrib (₹)</th>
                <th className="px-3 py-2.5 font-semibold">Insurance</th>
                <th className="px-3 py-2.5 font-semibold">Health</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {pagedVehicles.map((v: FleetVehicleMetric) => (
                <tr
                  key={v.vehicleId}
                  onClick={() => void openVehicleDetails(v.vehicleId)}
                  className="cursor-pointer hover:bg-[#FFF7E6]/60"
                >
                  <td className="px-3 py-2.5 font-mono font-semibold text-[#2D3A47]">{v.registrationNumber}</td>
                  <td className="px-3 py-2.5 text-[#2D3A47]">{v.model}</td>
                  <td className="px-3 py-2.5 text-[#374151]">{v.vehicleType}</td>
                  <td className="px-3 py-2.5 text-[#374151]">{v.status}</td>
                  <td className="px-3 py-2.5 text-[#2D3A47]">{v.completedBookings} / {v.totalBookings}</td>
                  <td className="px-3 py-2.5 font-semibold text-emerald-700">₹{v.revenueGenerated.toLocaleString()}</td>
                  <td className="px-3 py-2.5 font-semibold text-[#B46A72]">₹{v.maintenanceExpenditure.toLocaleString()}</td>
                  <td className="px-3 py-2.5 font-bold text-[#2D3A47]">₹{v.netContribution.toLocaleString()}</td>
                  <td className="px-3 py-2.5 text-[#374151]">{v.insuranceExpiry || '—'}</td>
                  <td className="px-3 py-2.5">
                    <span
                      className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                        v.healthStatus === 'Healthy'
                          ? 'bg-emerald-100 text-emerald-900'
                          : v.healthStatus === 'Warning'
                          ? 'bg-amber-100 text-amber-900'
                          : 'bg-rose-100 text-rose-900'
                      }`}
                    >
                      {v.healthStatus}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {totalPages > 1 && (
          <div className="mt-3 flex items-center justify-end gap-2 text-xs">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => p - 1)}
              className="rounded-lg border border-slate-200 px-3 py-1 disabled:opacity-40"
            >
              Prev
            </button>
            <span>Page {page} of {totalPages}</span>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => p + 1)}
              className="rounded-lg border border-slate-200 px-3 py-1 disabled:opacity-40"
            >
              Next
            </button>
          </div>
        )}
      </div>

      {/* Vehicle Details Modal */}
      <Modal
        isOpen={Boolean(selectedVehicleId)}
        onClose={() => setSelectedVehicleId(null)}
        title="Vehicle Operational & Financial History"
        subtitle="Full PostgreSQL-backed timeline of bookings, maintenance, expenses, and documents."
        maxWidthClass="max-w-3xl"
      >
        {detailsLoading ? (
          <p className="py-6 text-center text-sm text-[#374151]">Loading vehicle history...</p>
        ) : !vehicleDetails ? (
          <p className="py-6 text-center text-sm text-rose-700">Unable to load vehicle details.</p>
        ) : (
          <div className="space-y-4 text-xs">
            {(() => {
              const veh = vehicleDetails.vehicle as Record<string, unknown>;
              const sum = vehicleDetails.summary as Record<string, number>;
              const timeline = (vehicleDetails.timeline as Array<{ id: string; date: string; type: string; title: string; detail: string }>) || [];
              return (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[#FFF7E6] p-4">
                    <div>
                      <p className="text-base font-bold text-[#2D3A47]">
                        {String(veh.registration_number)} · {String(veh.model)}
                      </p>
                      <p className="text-[#374151]">
                        {String(veh.vehicle_type)} · {String(veh.transmission)} · {String(veh.fuel_type)} · Odometer: {Number(veh.odometer_reading || 0).toLocaleString()} km
                      </p>
                    </div>
                    <span className="rounded-full bg-[#2D3A47] px-3 py-1 font-semibold text-white">
                      {String(veh.status)}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                    <div className="rounded-xl border border-slate-200 p-3">
                      <p className="text-[#374151]">Completed Lessons</p>
                      <p className="mt-1 text-base font-bold text-[#2D3A47]">{sum.completedBookings} / {sum.totalBookings}</p>
                    </div>
                    <div className="rounded-xl border border-slate-200 p-3">
                      <p className="text-[#374151]">Attributed Revenue</p>
                      <p className="mt-1 text-base font-bold text-emerald-700">₹{Number(sum.totalRevenue).toLocaleString()}</p>
                    </div>
                    <div className="rounded-xl border border-slate-200 p-3">
                      <p className="text-[#374151]">Maintenance Cost</p>
                      <p className="mt-1 text-base font-bold text-[#B46A72]">₹{Number(sum.totalMaintenance).toLocaleString()}</p>
                    </div>
                    <div className="rounded-xl border border-slate-200 p-3">
                      <p className="text-[#374151]">Fuel & Other Exp</p>
                      <p className="mt-1 text-base font-bold text-[#2D3A47]">₹{Number(sum.totalExpenses).toLocaleString()}</p>
                    </div>
                  </div>

                  <div>
                    <h4 className="font-bold text-[#2D3A47]">Chronological Activity Timeline</h4>
                    <div className="mt-2 max-h-64 space-y-2 overflow-y-auto pr-1">
                      {timeline.map((ev) => (
                        <div key={ev.id} className="flex items-start justify-between gap-3 rounded-lg border border-slate-100 p-2.5">
                          <div>
                            <p className="font-semibold text-[#2D3A47]">{ev.title}</p>
                            <p className="text-[#374151]">{ev.detail}</p>
                          </div>
                          <span className="shrink-0 text-[11px] font-medium text-[#522B5B]">{ev.date}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </>
              );
            })()}
          </div>
        )}
      </Modal>
    </div>
  );
}
