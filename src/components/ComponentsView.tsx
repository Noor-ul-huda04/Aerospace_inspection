import React, { useState, useMemo } from 'react';
import { AerospaceComponent, ComponentCategory, ComponentStatus } from '../types/aerospace';
import { useAerospace } from '../context/AerospaceContext';
import {
  Boxes,
  Search,
  Filter,
  AlertTriangle,
  Radio,
  CheckCircle2,
  Eye,
  Plus,
  Edit3,
  Camera,
  ChevronLeft,
  ChevronRight,
  X,
} from 'lucide-react';

const PAGE_SIZE = 8;

const CATEGORIES: Array<'ALL' | ComponentCategory> = [
  'ALL',
  'Propulsion & Turbomachinery',
  'Flight Hydraulics & Actuation',
  'Aerostructures & Spars',
  'Landing Gear & Mechanical',
  'Avionics & Sensors',
];

export const ComponentsView: React.FC = () => {
  const {
    components,
    addComponent,
    editComponent,
    assignBeaconMapping,
    beaconMappings,
    liveBeacons,
    handlingMonitorEvents,
    inspections,
    operatingMode,
    setActiveTab,
    setSelectedComponentForInspection,
  } = useAerospace();

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [page, setPage] = useState(1);

  const [detailComponent, setDetailComponent] = useState<AerospaceComponent | null>(null);
  const [showAddModal, setShowAddModal] = useState(false);
  const [editingComponent, setEditingComponent] = useState<AerospaceComponent | null>(null);
  const [beaconModalComp, setBeaconModalComp] = useState<AerospaceComponent | null>(null);

  // Add component state
  const [newName, setNewName] = useState('');
  const [newPartNumber, setNewPartNumber] = useState('');
  const [newSerial, setNewSerial] = useState('');
  const [newCategory, setNewCategory] = useState<ComponentCategory>('Propulsion & Turbomachinery');
  const [newMaterial, setNewMaterial] = useState('Inconel 718');
  const [newBeaconMac, setNewBeaconMac] = useState('');

  // Edit component state
  const [editName, setEditName] = useState('');
  const [editPartNumber, setEditPartNumber] = useState('');
  const [editSerial, setEditSerial] = useState('');
  const [editMaterial, setEditMaterial] = useState('');
  const [editStatus, setEditStatus] = useState<ComponentStatus>('Available');

  // Beacon modal state
  const [targetMac, setTargetMac] = useState('');
  const [beaconSaving, setBeaconSaving] = useState(false);

  const filteredComponents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return components.filter((c) => {
      if (selectedCategory !== 'ALL' && c.category !== selectedCategory) return false;
      if (statusFilter !== 'ALL' && c.status !== statusFilter) return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.partNumber.toLowerCase().includes(q) ||
        (c.serialNumber || '').toLowerCase().includes(q) ||
        c.id.toLowerCase().includes(q) ||
        (c.bleBeaconMac || '').toLowerCase().includes(q)
      );
    });
  }, [components, searchQuery, selectedCategory, statusFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredComponents.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paginated = filteredComponents.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const handleAddSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim() || !newPartNumber.trim()) return;
    addComponent({
      name: newName.trim(),
      partNumber: newPartNumber.trim(),
      serialNumber: newSerial.trim() || undefined,
      category: newCategory,
      material: newMaterial.trim() || 'Inconel 718',
      bleBeaconMac: newBeaconMac.trim() || undefined,
      status: 'Available',
    });
    setShowAddModal(false);
    setNewName('');
    setNewPartNumber('');
    setNewSerial('');
    setNewBeaconMac('');
  };

  const openEditModal = (comp: AerospaceComponent) => {
    setEditingComponent(comp);
    setEditName(comp.name);
    setEditPartNumber(comp.partNumber);
    setEditSerial(comp.serialNumber);
    setEditMaterial(comp.material || comp.materialAlloy || '');
    setEditStatus(comp.status);
  };

  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingComponent) return;
    await editComponent(editingComponent.id, {
      name: editName.trim(),
      partNumber: editPartNumber.trim(),
      serialNumber: editSerial.trim(),
      material: editMaterial.trim(),
      materialAlloy: editMaterial.trim(),
      status: editStatus,
    });
    setEditingComponent(null);
  };

  const openBeaconModal = (comp: AerospaceComponent) => {
    const mapped = beaconMappings.find((m) => m.componentId === comp.id);
    setBeaconModalComp(comp);
    setTargetMac(mapped?.beaconMac || comp.bleBeaconMac || '');
  };

  const handleBeaconSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!beaconModalComp || !targetMac.trim()) return;
    setBeaconSaving(true);
    try {
      await assignBeaconMapping(
        targetMac.trim().toUpperCase(),
        beaconModalComp.id,
        beaconModalComp.name,
        beaconModalComp.partNumber
      );
      setBeaconModalComp(null);
    } finally {
      setBeaconSaving(false);
    }
  };

  return (
    <div className="space-y-6 pb-10">
      {/* Header & Controls */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 shadow-sm">
        <div className="flex items-center gap-2">
          <Boxes className="w-5 h-5 text-cyan-600 dark:text-cyan-400" />
          <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
            Component Registry ({components.length})
          </h2>
        </div>

        <button
          type="button"
          onClick={() => setShowAddModal(true)}
          className="px-4 py-2 bg-cyan-600 hover:bg-cyan-500 text-white rounded-lg text-xs font-semibold flex items-center gap-2 shadow-sm transition cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Register Component
        </button>
      </div>

      {/* Filters & Search Bar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 shadow-sm space-y-3">
        <div className="flex flex-col md:flex-row items-center justify-between gap-3">
          <div className="relative w-full md:w-80">
            <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
            <input
              type="text"
              placeholder="Search..."
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setPage(1);
              }}
              className="w-full pl-9 pr-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-cyan-500"
            />
          </div>

          <div className="flex items-center gap-2 w-full md:w-auto">
            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
              className="px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-xs text-slate-800 dark:text-slate-200"
            >
              <option value="ALL">Status: All</option>
              <option value="Available">Available</option>
              <option value="In Inspection">In Inspection</option>
              <option value="Approved">Approved</option>
              <option value="Quarantine">Quarantine</option>
              <option value="Rework">Rework</option>
            </select>
          </div>
        </div>

        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          <Filter className="w-4 h-4 text-slate-400 shrink-0" />
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => {
                setSelectedCategory(cat);
                setPage(1);
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition cursor-pointer ${
                selectedCategory === cat
                  ? 'bg-cyan-600 text-white font-bold'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {/* 8-Column Components Inventory Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 dark:bg-slate-950/80 border-b border-slate-200 dark:border-slate-800 text-[11px] font-mono text-slate-500 uppercase tracking-wider">
                <th className="py-3 px-3">Component ID</th>
                <th className="py-3 px-3">Name &amp; Category</th>
                <th className="py-3 px-3">Part / Serial #</th>
                <th className="py-3 px-3">Material Alloy</th>
                <th className="py-3 px-3">BLE Beacon (MAC / RSSI)</th>
                <th className="py-3 px-3">Status</th>
                <th className="py-3 px-3">Last Handling</th>
                <th className="py-3 px-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {paginated.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-slate-500 dark:text-slate-400">
                    {operatingMode === 'live' && components.length === 0
                      ? 'No live data available.'
                      : 'No matching components.'}
                  </td>
                </tr>
              ) : (
                paginated.map((comp) => {
                  const mapped = beaconMappings.find((m) => m.componentId === comp.id);
                  const mac = mapped?.beaconMac || comp.bleBeaconMac || '';
                  const liveBeacon = mac ? liveBeacons.find((b) => b.dmac?.toUpperCase() === mac.toUpperCase()) : undefined;
                  const latestEvt = handlingMonitorEvents.find((e) => e.componentId === comp.id);
                  const isQuarantine = comp.status === 'Quarantine';
                  const isApproved = comp.status === 'Approved' || comp.status === 'Available';

                  return (
                    <tr key={comp.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40 transition">
                      <td className="py-3 px-3 font-mono font-bold text-cyan-700 dark:text-cyan-400">{comp.id}</td>
                      <td className="py-3 px-3">
                        <div className="font-semibold text-slate-900 dark:text-slate-100">{comp.name}</div>
                        <div className="text-[11px] text-slate-500">{comp.category}</div>
                      </td>
                      <td className="py-3 px-3 font-mono">
                        <div className="text-slate-800 dark:text-slate-200 font-semibold">{comp.partNumber}</div>
                        <div className="text-[10px] text-slate-500">{comp.serialNumber}</div>
                      </td>
                      <td className="py-3 px-3 font-mono text-slate-700 dark:text-slate-300">
                        {comp.material || comp.materialAlloy || 'N/A'}
                      </td>
                      <td className="py-3 px-3 font-mono text-[11px]">
                        <div className="flex items-center gap-1.5 text-slate-700 dark:text-slate-300">
                          <Radio className={`w-3.5 h-3.5 ${mac ? 'text-cyan-500' : 'text-slate-400'}`} />
                          <span>{mac || 'Unassigned'}</span>
                        </div>
                        <div className="text-[10px] text-slate-500">
                          {liveBeacon
                            ? `${liveBeacon.rssi ?? '--'} dBm · ${liveBeacon.battery_pct !== undefined && liveBeacon.battery_pct !== null ? `${liveBeacon.battery_pct}%` : '--'}`
                            : mapped
                            ? operatingMode === 'demo' && typeof mapped.rssi === 'number'
                              ? `${mapped.rssi} dBm`
                              : 'WAITING FOR DATA'
                            : 'No link'}
                        </div>
                      </td>
                      <td className="py-3 px-3">
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold ${
                            isQuarantine
                              ? 'bg-rose-100 text-rose-800 border border-rose-300 dark:bg-rose-950 dark:text-rose-300 dark:border-rose-800'
                              : isApproved
                              ? 'bg-emerald-100 text-emerald-800 border border-emerald-300 dark:bg-emerald-950 dark:text-emerald-300 dark:border-emerald-800'
                              : 'bg-amber-100 text-amber-800 border border-amber-300 dark:bg-amber-950 dark:text-amber-300 dark:border-amber-800'
                          }`}
                        >
                          {isQuarantine ? <AlertTriangle className="w-3 h-3" /> : <CheckCircle2 className="w-3 h-3" />}
                          {comp.status}
                        </span>
                      </td>
                      <td className="py-3 px-3 font-mono text-[11px]">
                        {latestEvt ? (
                          <div>
                            <div className="font-semibold text-slate-800 dark:text-slate-200">{latestEvt.classification}</div>
                            <div className="text-[10px] text-slate-500">{latestEvt.peakG.toFixed(2)} g</div>
                          </div>
                        ) : (
                          <span className="text-slate-400">No events</span>
                        )}
                      </td>
                      <td className="py-3 px-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openBeaconModal(comp)}
                            className="px-2 py-1 rounded bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                            title="Assign or update KKM S5 BLE beacon MAC"
                          >
                            <Radio className="w-3 h-3 text-cyan-600" />
                            Beacon
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditModal(comp)}
                            className="px-2 py-1 rounded bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Edit3 className="w-3 h-3 text-slate-500" />
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => setDetailComponent(comp)}
                            className="px-2.5 py-1 rounded bg-cyan-600 hover:bg-cyan-500 text-white text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Eye className="w-3 h-3" />
                            Details
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="px-4 py-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500">
          <span>
            Page {safePage} of {totalPages} ({filteredComponents.length} components)
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 disabled:opacity-40 cursor-pointer"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 disabled:opacity-40 cursor-pointer"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Component Detail Modal */}
      {detailComponent && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-2xl w-full p-6 shadow-2xl space-y-5 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-4">
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-mono font-bold px-2 py-0.5 rounded bg-cyan-100 text-cyan-800 dark:bg-cyan-950 dark:text-cyan-300">
                    {detailComponent.id}
                  </span>
                  <span className="text-xs font-mono text-slate-500">{detailComponent.serialNumber}</span>
                </div>
                <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100 mt-1">{detailComponent.name}</h2>
              </div>
              <button
                type="button"
                onClick={() => setDetailComponent(null)}
                className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-500 dark:text-slate-400 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <div className="space-y-3">
                <div className="rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-950 aspect-video flex items-center justify-center">
                  {detailComponent.imageUri || detailComponent.image ? (
                    <img
                      src={detailComponent.imageUri || detailComponent.image}
                      alt={detailComponent.name}
                      className="w-full h-full object-cover opacity-90"
                    />
                  ) : (
                    <span className="text-slate-400 font-mono text-[11px]">No reference image stored</span>
                  )}
                </div>
                <div className="p-3 bg-slate-50 dark:bg-slate-950/60 rounded-xl border border-slate-200 dark:border-slate-800 space-y-1.5 font-mono">
                  <div className="text-slate-500 font-semibold uppercase">KKM S5 BLE Beacon Binding</div>
                  <div>MAC: {detailComponent.bleBeaconMac || 'Not Bound'}</div>
                  <div>Location: {detailComponent.currentLocation}</div>
                  <div>Status: {detailComponent.status}</div>
                </div>
              </div>

              <div className="space-y-3">
                <div className="p-3 bg-slate-50 dark:bg-slate-950/60 rounded-xl border border-slate-200 dark:border-slate-800 space-y-1.5">
                  <div className="font-bold uppercase text-[11px] font-mono text-cyan-600 dark:text-cyan-400">
                    Component Specifications
                  </div>
                  <div><strong>Part Number:</strong> {detailComponent.partNumber}</div>
                  <div><strong>Alloy:</strong> {detailComponent.material || detailComponent.materialAlloy || 'N/A'}</div>
                  <div><strong>Weight:</strong> {detailComponent.weightKg ? `${detailComponent.weightKg} kg` : '--'}</div>
                  <div><strong>Lifecycle Stage:</strong> {detailComponent.lifecycleStage}</div>
                </div>

                <div className="p-3 bg-slate-50 dark:bg-slate-950/60 rounded-xl border border-slate-200 dark:border-slate-800 space-y-1.5">
                  <div className="font-bold uppercase text-[11px] font-mono text-cyan-600 dark:text-cyan-400">
                    Station Activity Summary
                  </div>
                  <div>
                    Handling Events: <strong>{handlingMonitorEvents.filter((e) => e.componentId === detailComponent.id).length}</strong>
                  </div>
                  <div>
                    Inspection Reviews: <strong>{inspections.filter((i) => i.componentId === detailComponent.id).length}</strong>
                  </div>
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() => {
                  setSelectedComponentForInspection(detailComponent);
                  setDetailComponent(null);
                  setActiveTab('ai_inspection');
                }}
                className="px-4 py-2 bg-cyan-600 hover:bg-cyan-500 text-white rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Camera className="w-3.5 h-3.5" />
                Inspect in AI Workspace
              </button>
              <button
                type="button"
                onClick={() => setDetailComponent(null)}
                className="px-4 py-2 bg-slate-200 hover:bg-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 rounded-lg text-xs font-semibold cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add Component Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4">
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">Register Component</h2>
            <form onSubmit={handleAddSubmit} className="space-y-3 text-xs">
              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">Component Name</label>
                <input
                  type="text"
                  required
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  className="w-full p-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">Part Number</label>
                  <input
                    type="text"
                    required
                    value={newPartNumber}
                    onChange={(e) => setNewPartNumber(e.target.value)}
                    className="w-full p-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg font-mono text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">Serial Number</label>
                  <input
                    type="text"
                    value={newSerial}
                    onChange={(e) => setNewSerial(e.target.value)}
                    className="w-full p-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg font-mono text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>
              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">Category</label>
                <select
                  value={newCategory}
                  onChange={(e) => setNewCategory(e.target.value as ComponentCategory)}
                  className="w-full p-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100"
                >
                  {CATEGORIES.filter((c) => c !== 'ALL').map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">Material Alloy</label>
                  <input
                    type="text"
                    value={newMaterial}
                    onChange={(e) => setNewMaterial(e.target.value)}
                    className="w-full p-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg font-mono text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">Beacon MAC</label>
                  <input
                    type="text"
                    value={newBeaconMac}
                    onChange={(e) => setNewBeaconMac(e.target.value)}
                    className="w-full p-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg font-mono text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-4 py-2 bg-slate-200 hover:bg-slate-300 dark:bg-slate-800 text-slate-800 dark:text-slate-200 rounded-lg font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-cyan-600 hover:bg-cyan-500 text-white rounded-lg font-semibold cursor-pointer"
                >
                  Register Component
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Component Modal */}
      {editingComponent && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4">
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
              Edit Component ({editingComponent.id})
            </h2>
            <form onSubmit={handleEditSubmit} className="space-y-3 text-xs">
              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">Component Name</label>
                <input
                  type="text"
                  required
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full p-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">Part Number</label>
                  <input
                    type="text"
                    required
                    value={editPartNumber}
                    onChange={(e) => setEditPartNumber(e.target.value)}
                    className="w-full p-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg font-mono text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">Serial Number</label>
                  <input
                    type="text"
                    value={editSerial}
                    onChange={(e) => setEditSerial(e.target.value)}
                    className="w-full p-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg font-mono text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">Material Alloy</label>
                  <input
                    type="text"
                    value={editMaterial}
                    onChange={(e) => setEditMaterial(e.target.value)}
                    className="w-full p-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg font-mono text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">Status</label>
                  <select
                    value={editStatus}
                    onChange={(e) => setEditStatus(e.target.value as ComponentStatus)}
                    className="w-full p-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100"
                  >
                    <option value="Available">Available</option>
                    <option value="In Inspection">In Inspection</option>
                    <option value="Approved">Approved</option>
                    <option value="Quarantine">Quarantine</option>
                    <option value="Rework">Rework</option>
                  </select>
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setEditingComponent(null)}
                  className="px-4 py-2 bg-slate-200 dark:bg-slate-800 text-slate-800 dark:text-slate-200 rounded-lg font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-cyan-600 hover:bg-cyan-500 text-white rounded-lg font-semibold cursor-pointer"
                >
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Assign Beacon Modal */}
      {beaconModalComp && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4">
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
              Assign BLE Beacon ({beaconModalComp.id})
            </h2>
            <form onSubmit={handleBeaconSubmit} className="space-y-3 text-xs">
              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">Beacon MAC</label>
                <input
                  type="text"
                  required
                  value={targetMac}
                  onChange={(e) => setTargetMac(e.target.value)}
                  className="w-full p-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg font-mono text-slate-900 dark:text-slate-100"
                />
              </div>

              {liveBeacons.length > 0 && (
                <div className="space-y-1.5">
                  <div className="text-[11px] font-mono text-slate-500 uppercase">Detected Live Beacons</div>
                  <div className="flex flex-wrap gap-1.5">
                    {liveBeacons.map((b) => (
                      <button
                        key={b.dmac}
                        type="button"
                        onClick={() => setTargetMac(b.dmac)}
                        className="px-2 py-1 rounded bg-cyan-50 dark:bg-cyan-950 text-cyan-800 dark:text-cyan-300 border border-cyan-200 dark:border-cyan-800 font-mono text-[10px] cursor-pointer"
                      >
                        {b.dmac} ({b.rssi} dBm)
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex justify-end gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setBeaconModalComp(null)}
                  className="px-4 py-2 bg-slate-200 dark:bg-slate-800 text-slate-800 dark:text-slate-200 rounded-lg font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={beaconSaving}
                  className="px-4 py-2 bg-cyan-600 hover:bg-cyan-500 text-white rounded-lg font-semibold cursor-pointer disabled:opacity-50"
                >
                  {beaconSaving ? 'Saving...' : 'Bind Beacon'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
