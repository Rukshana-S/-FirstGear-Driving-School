import { useState } from 'react';
import type { FleetOverview, FleetTrendPoint, FleetVehicleMetric } from './types';

interface DonutSegment {
  label: string;
  value: number;
  color: string;
}

export function DonutBreakdownCard({
  title,
  subtitle,
  centerValue,
  centerLabel,
  segments,
}: {
  title: string;
  subtitle: string;
  centerValue: string | number;
  centerLabel: string;
  segments: DonutSegment[];
}) {
  const total = segments.reduce((s, seg) => s + seg.value, 0);
  const radius = 54;
  const circumference = 2 * Math.PI * radius;
  let offset = 0;

  return (
    <div className="rounded-2xl border border-[#DFB6B2] bg-white p-5 shadow-xs">
      <h3 className="text-sm font-bold text-[#190019]">{title}</h3>
      <p className="text-xs text-[#522B5B]">{subtitle}</p>

      <div className="mt-4 flex flex-col items-center gap-5 sm:flex-row">
        <div className="relative h-36 w-36 shrink-0">
          <svg viewBox="0 0 140 140" className="h-full w-full -rotate-90">
            <circle
              cx="70"
              cy="70"
              r={radius}
              fill="none"
              stroke="#FFF7E6"
              strokeWidth="16"
            />
            {total > 0 &&
              segments.map((seg) => {
                if (seg.value <= 0) return null;
                const dash = (seg.value / total) * circumference;
                const el = (
                  <circle
                    key={seg.label}
                    cx="70"
                    cy="70"
                    r={radius}
                    fill="none"
                    stroke={seg.color}
                    strokeWidth="16"
                    strokeDasharray={`${dash} ${circumference - dash}`}
                    strokeDashoffset={-offset}
                  />
                );
                offset += dash;
                return el;
              })}
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
            <span className="text-xl font-bold text-[#190019]">{centerValue}</span>
            <span className="text-[10px] font-semibold uppercase tracking-wide text-[#522B5B]">
              {centerLabel}
            </span>
          </div>
        </div>

        <div className="w-full space-y-2 text-xs">
          {segments.map((seg) => {
            const pct = total > 0 ? Math.round((seg.value / total) * 100) : 0;
            return (
              <div key={seg.label} className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span
                    className="h-2.5 w-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: seg.color }}
                  />
                  <span className="font-medium text-[#2D3A47]">{seg.label}</span>
                </div>
                <span className="font-bold text-[#2D3A47]">
                  {seg.value}{' '}
                  <span className="font-normal text-[#522B5B]">({pct}%)</span>
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export function RevenueVsMaintenanceSvgChart({
  vehicles,
  onSelectVehicle,
}: {
  vehicles: FleetVehicleMetric[];
  onSelectVehicle: (vehicleId: string) => void;
}) {
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const top = [...vehicles]
    .sort((a, b) => b.revenueGenerated + b.maintenanceExpenditure - (a.revenueGenerated + a.maintenanceExpenditure))
    .slice(0, 8);

  const maxVal = Math.max(
    ...top.flatMap((v) => [v.revenueGenerated, v.maintenanceExpenditure]),
    100
  );
  const chartH = 190;
  const hovered = top.find((v) => v.vehicleId === hoveredId) ?? null;

  return (
    <div className="rounded-2xl border border-[#DFB6B2] bg-white p-5 shadow-xs">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-sm font-bold text-[#190019]">
            Revenue vs Maintenance Expenditure by Vehicle (₹)
          </h3>
          <p className="text-xs text-[#522B5B]">
            Side-by-side comparison of completed-lesson revenue and service costs. Click any bar to inspect vehicle history.
          </p>
        </div>
        <div className="flex items-center gap-3 text-[11px] font-semibold text-[#2D3A47]">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-[#A8B58A]" /> Revenue
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-[#B46A72]" /> Maintenance
          </span>
        </div>
      </div>

      {hovered && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#F7C8D3] bg-[#FFF7E6] px-3.5 py-2 text-xs">
          <span className="font-bold text-[#2D3A47]">
            {hovered.registrationNumber} · {hovered.model}
          </span>
          <div className="flex flex-wrap gap-4 font-semibold">
            <span className="text-emerald-700">
              Revenue: ₹{hovered.revenueGenerated.toLocaleString()}
            </span>
            <span className="text-[#B46A72]">
              Maintenance: ₹{hovered.maintenanceExpenditure.toLocaleString()}
            </span>
            <span className="text-[#2D3A47]">
              Net Contribution: ₹{hovered.netContribution.toLocaleString()}
            </span>
          </div>
        </div>
      )}

      {top.length === 0 ? (
        <p className="py-10 text-center text-xs text-[#522B5B]">
          No vehicle financial records in selected date range.
        </p>
      ) : (
        <div className="mt-4 overflow-x-auto">
          <div className="min-w-[540px]">
            <div className="flex items-end gap-3 border-b border-slate-200 pb-2" style={{ height: chartH + 20 }}>
              {top.map((v) => {
                const revH = Math.max(4, Math.round((v.revenueGenerated / maxVal) * chartH));
                const mntH = Math.max(4, Math.round((v.maintenanceExpenditure / maxVal) * chartH));
                return (
                  <button
                    key={v.vehicleId}
                    type="button"
                    onMouseEnter={() => setHoveredId(v.vehicleId)}
                    onMouseLeave={() => setHoveredId(null)}
                    onClick={() => onSelectVehicle(v.vehicleId)}
                    className="group flex flex-1 flex-col items-center gap-1.5 cursor-pointer"
                  >
                    <div className="flex items-end gap-1.5">
                      <div
                        className="w-5 rounded-t-md bg-[#A8B58A] transition-opacity group-hover:opacity-85"
                        style={{ height: `${revH}px` }}
                        title={`Revenue: ₹${v.revenueGenerated.toLocaleString()}`}
                      />
                      <div
                        className="w-5 rounded-t-md bg-[#B46A72] transition-opacity group-hover:opacity-85"
                        style={{ height: `${mntH}px` }}
                        title={`Maintenance: ₹${v.maintenanceExpenditure.toLocaleString()}`}
                      />
                    </div>
                  </button>
                );
              })}
            </div>
            <div className="mt-2 flex gap-3 text-center">
              {top.map((v) => (
                <div key={v.vehicleId} className="flex-1 truncate text-[10px] font-semibold text-[#2D3A47]">
                  {v.registrationNumber}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export function FleetTrendAreaChart({ trends }: { trends: FleetTrendPoint[] }) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const slice = trends.slice(-18);

  if (slice.length === 0) {
    return (
      <div className="rounded-2xl border border-[#DFB6B2] bg-white p-5 shadow-xs">
        <h3 className="text-sm font-bold text-[#190019]">Fleet Utilisation & Revenue Trend</h3>
        <p className="py-10 text-center text-xs text-[#522B5B]">
          No daily booking trend data in the selected date window.
        </p>
      </div>
    );
  }

  const w = 640;
  const h = 180;
  const padX = 24;
  const padY = 18;
  const usableW = w - padX * 2;
  const usableH = h - padY * 2;

  const maxUtil = Math.max(...slice.map((t) => t.utilisationPct), 20);
  const pts = slice.map((t, i) => {
    const x =
      slice.length === 1
        ? w / 2
        : padX + (i / (slice.length - 1)) * usableW;
    const y = padY + usableH - (t.utilisationPct / maxUtil) * usableH;
    return { x, y, t };
  });

  const polyline = pts.map((p) => `${p.x},${p.y}`).join(' ');
  const area = `${pts[0].x},${h - padY} ${polyline} ${pts[pts.length - 1].x},${h - padY}`;
  const hovered = hoveredIdx !== null ? pts[hoveredIdx]?.t : null;

  return (
    <div className="rounded-2xl border border-[#DFB6B2] bg-white p-5 shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-bold text-[#190019]">
            Daily Fleet Utilisation & Revenue Trend
          </h3>
          <p className="text-xs text-[#522B5B]">
            Hover over any point to inspect daily utilisation %, completed lessons, and revenue.
          </p>
        </div>
        {hovered && (
          <div className="rounded-xl border border-[#F7C8D3] bg-[#FFF7E6] px-3 py-1.5 text-xs font-semibold text-[#2D3A47]">
            {hovered.period} · {hovered.utilisationPct}% util · {hovered.completedBookings} lessons · ₹{hovered.revenue.toLocaleString()}
          </div>
        )}
      </div>

      <div className="mt-3">
        <svg viewBox={`0 0 ${w} ${h}`} className="h-48 w-full overflow-visible">
          {[0.25, 0.5, 0.75, 1].map((frac) => {
            const y = padY + usableH * (1 - frac);
            return (
              <line
                key={frac}
                x1={padX}
                y1={y}
                x2={w - padX}
                y2={y}
                stroke="#F3E8D6"
                strokeDasharray="3 3"
              />
            );
          })}
          <polygon points={area} fill="#F7C8D3" fillOpacity="0.45" />
          <polyline
            fill="none"
            stroke="#B46A72"
            strokeWidth="2.5"
            strokeLinejoin="round"
            strokeLinecap="round"
            points={polyline}
          />
          {pts.map((p, idx) => (
            <g key={p.t.period}>
              <circle
                cx={p.x}
                cy={p.y}
                r={hoveredIdx === idx ? 5.5 : 3.5}
                fill={hoveredIdx === idx ? '#2D3A47' : '#B46A72'}
                stroke="#FFF7E6"
                strokeWidth="1.5"
                className="cursor-pointer"
                onMouseEnter={() => setHoveredIdx(idx)}
                onMouseLeave={() => setHoveredIdx(null)}
              />
            </g>
          ))}
        </svg>
        <div className="mt-1 flex justify-between px-4 text-[10px] font-medium text-[#522B5B]">
          <span>{slice[0].period}</span>
          <span>{slice[Math.floor(slice.length / 2)].period}</span>
          <span>{slice[slice.length - 1].period}</span>
        </div>
      </div>
    </div>
  );
}

export function FleetStatusDonuts({
  overview,
  expirySummary,
}: {
  overview: FleetOverview;
  expirySummary: {
    expired: number;
    within7Days: number;
    within30Days: number;
    within60Days: number;
    valid: number;
  };
}) {
  const otherVehicles = Math.max(
    0,
    overview.totalVehicles -
      overview.availableVehicles -
      overview.inUseVehicles -
      overview.underMaintenanceVehicles
  );

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
      <DonutBreakdownCard
        title="Fleet Availability Distribution"
        subtitle="Live operational status across all registered vehicles."
        centerValue={overview.totalVehicles}
        centerLabel="Vehicles"
        segments={[
          { label: 'Available', value: overview.availableVehicles, color: '#A8B58A' },
          { label: 'In Use', value: overview.inUseVehicles, color: '#2D3A47' },
          { label: 'Under Maintenance', value: overview.underMaintenanceVehicles, color: '#B46A72' },
          ...(otherVehicles > 0
            ? [{ label: 'Out of Service / Retired', value: otherVehicles, color: '#A9B7C6' }]
            : []),
        ]}
      />

      <DonutBreakdownCard
        title="Document Compliance Breakdown"
        subtitle="Dynamic expiry status across Insurance, PUC & Fitness certificates."
        centerValue={
          expirySummary.expired +
          expirySummary.within7Days +
          expirySummary.within30Days +
          expirySummary.within60Days +
          expirySummary.valid
        }
        centerLabel="Documents"
        segments={[
          { label: 'Valid (>30 days)', value: expirySummary.valid + expirySummary.within60Days, color: '#A8B58A' },
          { label: 'Expiring <=30 days', value: expirySummary.within30Days, color: '#EAB308' },
          { label: 'Expiring <=7 days', value: expirySummary.within7Days, color: '#F97316' },
          { label: 'Expired', value: expirySummary.expired, color: '#DC2626' },
        ]}
      />
    </div>
  );
}
