import { useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import { Pencil, Plus, Wrench } from 'lucide-react';
import DataTable from '../components/common/DataTable';
import type { TableColumn } from '../components/common/DataTable';
import Modal from '../components/common/Modal';
import PageHeader from '../components/common/PageHeader';
import SearchFilterBar from '../components/common/SearchFilterBar';
import StatusBadge from '../components/common/StatusBadge';
import type { BadgeTone } from '../components/common/StatusBadge';
import { MOCK_VEHICLES } from '../data/mockAdminData';
import type { VehicleCategory, VehicleRecord, VehicleStatus } from '../types/admin';

const STATUS_TONE: Record<VehicleStatus, BadgeTone> = {
  Available: 'emerald',
  'In Lesson': 'teal',
  Maintenance: 'amber',
};

interface VehicleFormState {
  model: string;
  registrationNumber: string;
  category: VehicleCategory;
  status: VehicleStatus;
  insuranceProvider: string;
  insuranceExpiry: string;
  lastServiceDate: string;
}

const DEFAULT_FORM: VehicleFormState = {
  model: '',
  registrationNumber: '',
  category: 'Automatic',
  status: 'Available',
  insuranceProvider: 'SafeDrive Commercial',
  insuranceExpiry: '2027-12-31',
  lastServiceDate: new Date().toISOString().slice(0, 10),
};

export default function Vehicles() {
  const [vehicles, setVehicles] = useState<VehicleRecord[]>(MOCK_VEHICLES);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');

  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editing, setEditing] = useState<VehicleRecord | null>(null);
  const [form, setForm] = useState<VehicleFormState>(DEFAULT_FORM);

  const [viewingMaintenance, setViewingMaintenance] =
    useState<VehicleRecord | null>(null);
  const [newMaintSummary, setNewMaintSummary] = useState('');
  const [newMaintCost, setNewMaintCost] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return vehicles.filter((item) => {
      const matchesSearch =
        !q ||
        item.model.toLowerCase().includes(q) ||
        item.registrationNumber.toLowerCase().includes(q) ||
        item.id.toLowerCase().includes(q);
      const matchesCat =
        categoryFilter === 'all' || item.category === categoryFilter;
      const matchesStatus =
        statusFilter === 'all' || item.status === statusFilter;
      return matchesSearch && matchesCat && matchesStatus;
    });
  }, [vehicles, search, categoryFilter, statusFilter]);

  const openAdd = () => {
    setEditing(null);
    setForm(DEFAULT_FORM);
    setIsFormOpen(true);
  };

  const openEdit = (vehicle: VehicleRecord) => {
    setEditing(vehicle);
    setForm({
      model: vehicle.model,
      registrationNumber: vehicle.registrationNumber,
      category: vehicle.category,
      status: vehicle.status,
      insuranceProvider: vehicle.insuranceProvider,
      insuranceExpiry: vehicle.insuranceExpiry,
      lastServiceDate: vehicle.lastServiceDate,
    });
    setIsFormOpen(true);
  };

  const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!form.model.trim() || !form.registrationNumber.trim()) return;

    if (editing) {
      setVehicles((prev) =>
        prev.map((item) =>
          item.id === editing.id
            ? {
                ...item,
                ...form,
                model: form.model.trim(),
                registrationNumber: form.registrationNumber.trim().toUpperCase(),
              }
            : item
        )
      );
    } else {
      const created: VehicleRecord = {
        id: `VEH-${500 + vehicles.length + 1}`,
        ...form,
        model: form.model.trim(),
        registrationNumber: form.registrationNumber.trim().toUpperCase(),
        maintenanceRecords: [],
      };
      setVehicles((prev) => [created, ...prev]);
    }
    setIsFormOpen(false);
  };

  const handleStatusChange = (vehicleId: string, status: VehicleStatus) => {
    setVehicles((prev) =>
      prev.map((item) => (item.id === vehicleId ? { ...item, status } : item))
    );
  };

  const handleAddMaintenance = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!viewingMaintenance || !newMaintSummary.trim()) return;

    const entry = {
      id: `m-${Date.now()}`,
      date: new Date().toISOString().slice(0, 10),
      summary: newMaintSummary.trim(),
      cost: newMaintCost.trim() || '₹0',
    };

    setVehicles((prev) =>
      prev.map((v) =>
        v.id === viewingMaintenance.id
          ? {
              ...v,
              lastServiceDate: entry.date,
              maintenanceRecords: [entry, ...v.maintenanceRecords],
            }
          : v
      )
    );
    setViewingMaintenance((prev) =>
      prev
        ? {
            ...prev,
            lastServiceDate: entry.date,
            maintenanceRecords: [entry, ...prev.maintenanceRecords],
          }
        : null
    );
    setNewMaintSummary('');
    setNewMaintCost('');
  };

  const columns: TableColumn<VehicleRecord>[] = [
    {
      key: 'vehicle',
      header: 'Vehicle & Reg #',
      render: (item) => (
        <div>
          <p className="font-medium text-[#2D3A47]">{item.model}</p>
          <p className="text-xs text-[#374151]">
            Reg: {item.registrationNumber} · {item.category}
          </p>
        </div>
      ),
    },
    {
      key: 'insurance',
      header: 'Insurance',
      headerClassName: 'hidden md:table-cell',
      cellClassName: 'hidden md:table-cell',
      render: (item) => (
        <div>
          <p className="text-xs font-medium text-[#2D3A47]">
            {item.insuranceProvider}
          </p>
          <p className="text-[11px] text-[#374151]">
            Expires {item.insuranceExpiry}
          </p>
        </div>
      ),
    },
    {
      key: 'service',
      header: 'Last Service',
      headerClassName: 'hidden sm:table-cell',
      cellClassName: 'hidden sm:table-cell text-xs text-[#2D3A47]',
      render: (item) => item.lastServiceDate,
    },
    {
      key: 'status',
      header: 'Availability',
      render: (item) => (
        <div className="flex items-center gap-2">
          <StatusBadge
            label={item.status}
            tone={STATUS_TONE[item.status]}
            dot
          />
          <select
            value={item.status}
            onChange={(e) =>
              handleStatusChange(item.id, e.target.value as VehicleStatus)
            }
            aria-label={`Update status for ${item.registrationNumber}`}
            className="rounded-md border border-slate-200 bg-white px-2 py-1 text-xs text-[#2D3A47] focus:border-[#B46A72] focus:outline-none"
          >
            <option value="Available">Available</option>
            <option value="In Lesson">In Lesson</option>
            <option value="Maintenance">Maintenance</option>
          </select>
        </div>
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
            onClick={() => setViewingMaintenance(item)}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <Wrench className="h-3.5 w-3.5" />
            <span>Maintenance</span>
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
        title="Vehicles"
        description="Manage fleet vehicles, insurance details, availability, and maintenance logs."
        actions={
          <button
            type="button"
            onClick={openAdd}
            className="inline-flex items-center gap-2 rounded-lg bg-[#B46A72] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#9C565E] cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            <span>Add Vehicle</span>
          </button>
        }
      />

      <SearchFilterBar
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search by model, registration #, or ID..."
        filters={
          <>
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              aria-label="Filter by category"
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
              <option value="Available">Available</option>
              <option value="In Lesson">In Lesson</option>
              <option value="Maintenance">Maintenance</option>
            </select>
          </>
        }
      />

      <DataTable
        columns={columns}
        data={filtered}
        keyExtractor={(item) => item.id}
        emptyTitle="No vehicles found"
      />

      {/* Add / Edit Vehicle Modal */}
      <Modal
        isOpen={isFormOpen}
        title={editing ? `Edit ${editing.registrationNumber}` : 'Add Vehicle'}
        onClose={() => setIsFormOpen(false)}
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-sm font-medium text-[#2D3A47]">
                Vehicle Model
              </label>
              <input
                required
                type="text"
                placeholder="e.g. Toyota Corolla (2025)"
                value={form.model}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, model: e.target.value }))
                }
                className="mt-1.5 block w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#B46A72] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-[#2D3A47]">
                Registration Number
              </label>
              <input
                required
                type="text"
                placeholder="e.g. FG-112"
                value={form.registrationNumber}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    registrationNumber: e.target.value,
                  }))
                }
                className="mt-1.5 block w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#B46A72] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-[#2D3A47]">
                Category
              </label>
              <select
                value={form.category}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    category: e.target.value as VehicleCategory,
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
                Status
              </label>
              <select
                value={form.status}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    status: e.target.value as VehicleStatus,
                  }))
                }
                className="mt-1.5 block w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-[#B46A72] focus:outline-none"
              >
                <option value="Available">Available</option>
                <option value="In Lesson">In Lesson</option>
                <option value="Maintenance">Maintenance</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-[#2D3A47]">
                Insurance Provider
              </label>
              <input
                type="text"
                value={form.insuranceProvider}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    insuranceProvider: e.target.value,
                  }))
                }
                className="mt-1.5 block w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#B46A72] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-[#2D3A47]">
                Insurance Expiry
              </label>
              <input
                type="date"
                value={form.insuranceExpiry}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    insuranceExpiry: e.target.value,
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
              {editing ? 'Save Changes' : 'Add Vehicle'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Maintenance Records Modal */}
      <Modal
        isOpen={Boolean(viewingMaintenance)}
        title={
          viewingMaintenance
            ? `Maintenance · ${viewingMaintenance.registrationNumber}`
            : 'Maintenance'
        }
        subtitle={viewingMaintenance?.model}
        onClose={() => setViewingMaintenance(null)}
        maxWidthClass="max-w-xl"
      >
        {viewingMaintenance && (
          <div className="space-y-5">
            <form
              onSubmit={handleAddMaintenance}
              className="flex flex-col gap-2.5 rounded-xl bg-[#FFF7E6] p-4 sm:flex-row"
            >
              <input
                required
                type="text"
                placeholder="Log service or repair..."
                value={newMaintSummary}
                onChange={(e) => setNewMaintSummary(e.target.value)}
                className="flex-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-[#B46A72] focus:outline-none"
              />
              <input
                type="text"
                placeholder="Cost (e.g. ₹150)"
                value={newMaintCost}
                onChange={(e) => setNewMaintCost(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm sm:w-28 focus:border-[#B46A72] focus:outline-none"
              />
              <button
                type="submit"
                className="rounded-lg bg-[#B46A72] px-3.5 py-2 text-sm font-medium text-white hover:bg-[#9C565E] cursor-pointer"
              >
                Log
              </button>
            </form>

            <div className="space-y-2">
              {viewingMaintenance.maintenanceRecords.length === 0 ? (
                <p className="text-sm text-[#374151]">
                  No maintenance records logged yet.
                </p>
              ) : (
                viewingMaintenance.maintenanceRecords.map((m) => (
                  <div
                    key={m.id}
                    className="flex items-center justify-between rounded-lg border border-slate-200 p-3 text-sm"
                  >
                    <div>
                      <p className="font-medium text-[#2D3A47]">{m.summary}</p>
                      <p className="text-xs text-[#374151]">{m.date}</p>
                    </div>
                    <span className="font-semibold text-[#2D3A47]">
                      {m.cost}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
