import { useCallback, useEffect, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import {
  CheckCircle2,
  ClipboardList,
  Eye,
  Plus,
  RefreshCw,
  Search,
  Star,
} from 'lucide-react';
import EmptyState from '../../components/common/EmptyState';
import Modal from '../../components/common/Modal';
import PageHeader from '../../components/common/PageHeader';
import StatCard from '../../components/common/StatCard';
import { firstgearApi } from '../../services/apiClient';

interface DbBooking {
  id: string;
  learner_id: string;
  learner_name: string;
  lesson_type: string;
  booking_date: string;
  start_time: string;
  status: string;
}

interface DbLessonRecord {
  id: string;
  booking_id: string;
  instructor_id: string;
  learner_id: string;
  learner_name: string;
  instructor_name: string;
  topics: string;
  skill_scores: Record<string, number>;
  remarks: string;
  rating: number;
  created_at: string;
}

const SKILL_FIELDS = [
  { key: 'vehicle_controls', label: 'Vehicle Controls' },
  { key: 'steering_control', label: 'Steering Control' },
  { key: 'gear_clutch', label: 'Gear & Clutch Handling' },
  { key: 'road_awareness', label: 'Road Awareness & Traffic Signs' },
  { key: 'lane_discipline', label: 'Lane Discipline' },
  { key: 'parking_reversing', label: 'Parking & Reversing' },
] as const;

export default function InstructorLessonRecords() {
  const [records, setRecords] = useState<DbLessonRecord[]>([]);
  const [bookings, setBookings] = useState<DbBooking[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [search, setSearch] = useState('');

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [viewing, setViewing] = useState<DbLessonRecord | null>(null);
  const [bookingId, setBookingId] = useState('');
  const [topics, setTopics] = useState('');
  const [remarks, setRemarks] = useState('');
  const [rating, setRating] = useState(4);
  const [skillScores, setSkillScores] = useState<Record<string, number>>({
    vehicle_controls: 75,
    steering_control: 75,
    gear_clutch: 75,
    road_awareness: 75,
    lane_discipline: 75,
    parking_reversing: 75,
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [rRes, bRes] = await Promise.all([
        firstgearApi.lessonRecords.list(),
        firstgearApi.bookings.list(),
      ]);
      setRecords(rRes as DbLessonRecord[]);
      setBookings(bRes as DbBooking[]);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to load lesson records.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const eligibleBookings = useMemo(
    () =>
      bookings.filter(
        (b) =>
          b.status === 'Completed' ||
          b.status === 'Scheduled' ||
          b.status === 'Rescheduled'
      ),
    [bookings]
  );

  const selectedBooking = useMemo(
    () => bookings.find((b) => b.id === bookingId) || eligibleBookings[0],
    [bookings, bookingId, eligibleBookings]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return records.filter(
      (r) =>
        !q ||
        r.learner_name.toLowerCase().includes(q) ||
        r.topics.toLowerCase().includes(q) ||
        r.remarks.toLowerCase().includes(q)
    );
  }, [records, search]);

  const handleSaveRecord = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError('');
    if (!selectedBooking) {
      setError('Please select a valid booking.');
      return;
    }
    if (!topics.trim()) {
      setError('Topics covered is required.');
      return;
    }
    try {
      await firstgearApi.lessonRecords.create({
        bookingId: selectedBooking.id,
        learnerId: selectedBooking.learner_id,
        topics: topics.trim(),
        skillScores,
        remarks: remarks.trim(),
        rating,
      });
      setIsModalOpen(false);
      setTopics('');
      setRemarks('');
      setSuccessMsg('Lesson record saved to PostgreSQL.');
      await loadData();
      window.setTimeout(() => setSuccessMsg(''), 4000);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to save lesson record.'
      );
    }
  };

  const thisMonthPrefix = new Date().toISOString().slice(0, 7);
  const thisMonthCount = records.filter((r) =>
    String(r.created_at).startsWith(thisMonthPrefix)
  ).length;
  const uniqueLearnersCount = new Set(records.map((r) => r.learner_id)).size;

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <PageHeader
          title="Lesson Records"
          description="Submit lesson evaluations, skill ratings, and remarks for completed or scheduled bookings."
        />
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void loadData()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-[#2D3A47] cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
          <button
            type="button"
            onClick={() => {
              setBookingId(eligibleBookings[0]?.id || '');
              setIsModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#B46A72] px-4 py-2 text-xs font-semibold text-white hover:bg-[#9C565E] cursor-pointer"
          >
            <Plus className="h-4 w-4" /> Add Lesson Record
          </button>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Total Records" value={records.length} detail="All evaluations" icon={ClipboardList} tone="navy" />
        <StatCard label="This Month" value={thisMonthCount} detail="Current month" icon={CheckCircle2} tone="teal" />
        <StatCard label="Completed Assessments" value={records.length} detail="Stored in PostgreSQL" icon={Star} tone="emerald" />
        <StatCard label="Learners Assessed" value={uniqueLearnersCount} detail="Unique learners" icon={ClipboardList} tone="amber" />
      </div>

      {successMsg && (
        <div className="rounded-xl border border-[#A8B58A] bg-[#A8B58A]/20 px-4 py-2.5 text-xs font-medium text-[#2D3A47]">
          {successMsg}
        </div>
      )}
      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs text-rose-800">
          {error}
        </div>
      )}

      {/* Search */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="relative max-w-md">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by learner, topics, or remarks..."
            className="w-full rounded-xl border border-slate-200 py-2 pl-9 pr-3 text-xs text-[#2D3A47] focus:border-[#B46A72] focus:outline-none"
          />
        </div>
      </div>

      {/* Table */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white">
          <EmptyState
            title="No lesson records found"
            description="Click 'Add Lesson Record' after a driving session to record learner progress."
          />
        </div>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-xs">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-[#FFF7E6] text-xs uppercase text-[#2D3A47]">
                <th className="px-4 py-3 font-semibold">Learner</th>
                <th className="px-4 py-3 font-semibold">Topics Covered</th>
                <th className="px-4 py-3 font-semibold">Rating</th>
                <th className="px-4 py-3 font-semibold">Date</th>
                <th className="px-4 py-3 font-semibold">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((r) => (
                <tr key={r.id} className="hover:bg-[#FFF7E6]/40">
                  <td className="px-4 py-3 font-medium text-[#2D3A47]">
                    {r.learner_name}
                  </td>
                  <td className="px-4 py-3 text-xs text-[#374151]">{r.topics}</td>
                  <td className="px-4 py-3 text-xs font-bold text-[#B46A72]">
                    {r.rating} / 5
                  </td>
                  <td className="px-4 py-3 text-xs text-[#374151]">
                    {String(r.created_at).slice(0, 10)}
                  </td>
                  <td className="px-4 py-3">
                    <button
                      type="button"
                      onClick={() => setViewing(r)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-[#2D3A47] hover:bg-slate-50 cursor-pointer"
                    >
                      <Eye className="h-3.5 w-3.5" /> Details
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Add Lesson Record Modal */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title="Add Lesson Record"
        maxWidthClass="max-w-2xl"
      >
        <form onSubmit={handleSaveRecord} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-[#2D3A47]">
              Select Booking *
            </label>
            <select
              required
              value={selectedBooking?.id || ''}
              onChange={(e) => setBookingId(e.target.value)}
              className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-[#2D3A47]"
            >
              {eligibleBookings.length === 0 ? (
                <option value="">No eligible bookings available</option>
              ) : (
                eligibleBookings.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.learner_name} · {String(b.booking_date).slice(0, 10)}{' '}
                    {String(b.start_time).slice(0, 5)} ({b.lesson_type})
                  </option>
                ))
              )}
            </select>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-sm font-medium text-[#2D3A47]">
                Topics Covered *
              </label>
              <input
                required
                type="text"
                value={topics}
                onChange={(e) => setTopics(e.target.value)}
                placeholder="e.g. Hill starts, lane merging, parking"
                className="mt-1.5 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-[#2D3A47]">
                Overall Rating (1–5) *
              </label>
              <select
                value={rating}
                onChange={(e) => setRating(Number(e.target.value))}
                className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
              >
                {[5, 4, 3, 2, 1].map((v) => (
                  <option key={v} value={v}>
                    {v} / 5
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <p className="mb-2 text-sm font-medium text-[#2D3A47]">
              Skill Assessment (0–100)
            </p>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {SKILL_FIELDS.map((sf) => (
                <div
                  key={sf.key}
                  className="rounded-xl border border-slate-200 bg-[#FFF7E6]/40 p-3"
                >
                  <div className="flex justify-between text-xs font-medium text-[#2D3A47]">
                    <span>{sf.label}</span>
                    <span>{skillScores[sf.key]}%</span>
                  </div>
                  <input
                    type="range"
                    min={25}
                    max={100}
                    step={5}
                    value={skillScores[sf.key]}
                    onChange={(e) =>
                      setSkillScores((prev) => ({
                        ...prev,
                        [sf.key]: Number(e.target.value),
                      }))
                    }
                    className="mt-1 w-full accent-[#B46A72]"
                  />
                </div>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-[#2D3A47]">
              Instructor Remarks
            </label>
            <textarea
              rows={3}
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              placeholder="Observations, areas requiring improvement, and next steps..."
              className="mt-1.5 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
          </div>

          <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
            <button
              type="button"
              onClick={() => setIsModalOpen(false)}
              className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-[#2D3A47] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!selectedBooking}
              className="rounded-lg bg-[#B46A72] px-4 py-2 text-sm font-semibold text-white hover:bg-[#9C565E] disabled:opacity-50 cursor-pointer"
            >
              Save Record
            </button>
          </div>
        </form>
      </Modal>

      {/* Detail Modal */}
      <Modal
        isOpen={Boolean(viewing)}
        onClose={() => setViewing(null)}
        title={viewing ? `Lesson Record — ${viewing.learner_name}` : ''}
      >
        {viewing && (
          <div className="space-y-4 text-sm text-[#2D3A47]">
            <p>
              <strong>Topics:</strong> {viewing.topics}
            </p>
            <p>
              <strong>Overall Rating:</strong> {viewing.rating} / 5
            </p>
            <div className="grid grid-cols-2 gap-2 rounded-xl bg-[#FFF7E6] p-3 text-xs">
              {Object.entries(viewing.skill_scores || {}).map(([k, v]) => (
                <div key={k} className="flex justify-between">
                  <span className="capitalize">{k.replace(/_/g, ' ')}</span>
                  <span className="font-bold">{v}%</span>
                </div>
              ))}
            </div>
            {viewing.remarks && (
              <p className="rounded-xl border border-slate-200 p-3 text-xs">
                <strong>Remarks:</strong> {viewing.remarks}
              </p>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
