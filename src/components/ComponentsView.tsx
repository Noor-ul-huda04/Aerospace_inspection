import React, { useState } from 'react';
import { INITIAL_COMPONENTS } from '../data/aerospaceData';
import { AerospaceComponent } from '../types/aerospace';
import { useAerospace } from '../context/AerospaceContext';
import {
  Boxes,
  Search,
  Filter,
  ShieldCheck,
  AlertTriangle,
  FileText,
  Radio,
  MapPin,
  CheckCircle2,
  XCircle,
  Eye,
  Plus,
} from 'lucide-react';

export const ComponentsView: React.FC = () => {
  const [components, setComponents] = useState<AerospaceComponent[]>(INITIAL_COMPONENTS);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [selectedComponent, setSelectedComponent] = useState<AerospaceComponent | null>(null);
  const [showAddModal, setShowAddModal] = useState(false);

  // New component form state
  const [newPartNumber, setNewPartNumber] = useState('');
  const [newSerial, setNewSerial] = useState('');
  const [newName, setNewName] = useState('');
  const [newCategory, setNewCategory] = useState('Propulsion & Turbomachinery');
  const [newMaterial, setNewMaterial] = useState('Inconel 718');

  const categories = ['ALL', 'Propulsion & Turbomachinery', 'Flight Hydraulics & Actuation', 'Aerostructures & Spars', 'Landing Gear & Mechanical', 'Avionics & Sensors'];

  const filteredComponents = components.filter((c) => {
    const matchesSearch =
      c.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      c.partNumber.toLowerCase().includes(searchQuery.toLowerCase()) ||
      c.serialNumber.toLowerCase().includes(searchQuery.toLowerCase()) ||
      c.id.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesCat = selectedCategory === 'ALL' || c.category === selectedCategory;
    return matchesSearch && matchesCat;
  });

  const handleAddComponent = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPartNumber || !newName) return;
    const created: AerospaceComponent = {
      id: `AERO-CMP-0${components.length + 1}`,
      partNumber: newPartNumber,
      serialNumber: newSerial || `SN-2026-${Math.floor(1000 + Math.random() * 9000)}`,
      name: newName,
      category: newCategory as any,
      materialAlloy: newMaterial,
      manufacturer: 'AeroDynamics Certified Facility',
      drawingRev: 'Rev A.0',
      weightKg: 2.5,
      dateReceived: new Date().toISOString().slice(0, 10),
      currentLocation: 'Inspection Bay 01 (Optical & Laser)',
      lifecycleStage: 'Inspection',
      status: 'Available',
      inspectionStatus: 'PASS',
      image: components[0].image,
      rfidTag: {
        epcHex: `E28011606000${Math.floor(100 + Math.random() * 900)}7781`,
        frequencyMhz: 915.8,
        rssiDb: -48,
        antennaPort: 1,
        lastDetected: 'Just now',
        gateId: 'LOC-03-INSPECT-01',
        tagType: 'Ceramic UHF EPC Gen2',
      },
      dimensions: {
        nominalMm: [100.0, 50.0, 25.0],
        toleranceMicrons: 15,
        measuredDeviationMicrons: 0.5,
      },
      compliance: {
        faaForm8130Number: `FAA-8130-2026-${Math.floor(1000 + Math.random() * 9000)}`,
        as9100BatchId: 'AS9100-LOT-CERT-2026',
        heatTreatmentLot: 'VAC-HT-990',
        specStandard: 'AMS 5662 / FAA Part 21',
        certifiedLifeHours: 15000,
      },
      documents: [{ id: 'DOC-NEW', title: 'Initial Material & CMM Mill Sheet', type: 'Cert', date: 'Today', size: '1.2 MB' }],
    };

    setComponents([created, ...components]);
    setShowAddModal(false);
    setNewPartNumber('');
    setNewSerial('');
    setNewName('');
  };

  return (
    <div className="space-y-6">
      {/* Header & Controls */}
      <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 shadow-sm">
        <div>
          <div className="flex items-center gap-2">
            <Boxes className="w-6 h-6 text-sky-500 dark:text-sky-400" />
            <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100">Component Inventory &amp; RFID Registry</h1>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Track certified aerospace hardware, associated RFID/BLE tags, alloy specifications, and FAA 8130-3 compliance.
          </p>
        </div>

        <button
          onClick={() => setShowAddModal(true)}
          className="px-4 py-2 bg-sky-600 hover:bg-sky-500 text-white rounded-lg text-xs font-semibold flex items-center gap-2 shadow-sm transition cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Register New Component
        </button>
      </div>

      {/* Filters & Search Bar */}
      <div className="flex flex-col md:flex-row items-center justify-between gap-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 shadow-sm">
        <div className="relative w-full md:w-80">
          <Search className="w-4 h-4 absolute left-3 top-3 text-slate-400" />
          <input
            type="text"
            placeholder="Search by name, part #, or serial..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500"
          />
        </div>

        <div className="flex items-center gap-2 w-full md:w-auto overflow-x-auto pb-1 md:pb-0">
          <Filter className="w-4 h-4 text-slate-400 shrink-0" />
          {categories.map((cat) => (
            <button
              key={cat}
              onClick={() => setSelectedCategory(cat)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition cursor-pointer ${
                selectedCategory === cat
                  ? 'bg-sky-600 text-white font-bold'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {/* Components Inventory Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 dark:bg-slate-950/80 border-b border-slate-200 dark:border-slate-800 text-[11px] font-mono text-slate-500 uppercase tracking-wider">
                <th className="py-3 px-4">Component ID &amp; Part #</th>
                <th className="py-3 px-4">Name &amp; Category</th>
                <th className="py-3 px-4">Material Alloy</th>
                <th className="py-3 px-4">RFID Tag (EPC)</th>
                <th className="py-3 px-4">Current Location</th>
                <th className="py-3 px-4">Inspection Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-xs font-sans">
              {filteredComponents.map((comp) => {
                const isPass = comp.inspectionStatus === 'PASS';
                const isFail = comp.inspectionStatus === 'FAIL_CRACK';
                const isReview = comp.inspectionStatus === 'REVIEW_REQUIRED';

                return (
                  <tr key={comp.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40 transition">
                    <td className="py-3 px-4">
                      <div className="font-bold text-slate-900 dark:text-slate-100 font-mono">{comp.id}</div>
                      <div className="text-[11px] font-mono text-sky-600 dark:text-sky-400">{comp.partNumber}</div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-semibold text-slate-900 dark:text-slate-100">{comp.name}</div>
                      <div className="text-[11px] text-slate-500">{comp.category}</div>
                    </td>
                    <td className="py-3 px-4">
                      <span className="font-mono text-slate-700 dark:text-slate-300">{comp.materialAlloy}</span>
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-1.5 font-mono text-[11px] text-slate-600 dark:text-slate-400">
                        <Radio className="w-3.5 h-3.5 text-sky-500 animate-pulse" />
                        <span className="truncate max-w-[130px]" title={comp.rfidTag?.epcHex}>
                          {comp.rfidTag?.epcHex || 'N/A'}
                        </span>
                      </div>
                      <div className="text-[10px] text-slate-500">RSSI: {comp.rfidTag?.rssiDb ?? 0} dBm</div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-1 text-slate-700 dark:text-slate-300">
                        <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <span className="truncate max-w-[160px]">{comp.currentLocation}</span>
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-mono font-bold ${
                          isPass
                            ? 'bg-emerald-100 text-emerald-800 border border-emerald-300 dark:bg-emerald-950 dark:text-emerald-300 dark:border-emerald-800'
                            : isFail
                            ? 'bg-rose-100 text-rose-800 border border-rose-300 dark:bg-rose-950 dark:text-rose-300 dark:border-rose-800'
                            : 'bg-amber-100 text-amber-800 border border-amber-300 dark:bg-amber-950 dark:text-amber-300 dark:border-amber-800'
                        }`}
                      >
                        {isPass && <CheckCircle2 className="w-3 h-3" />}
                        {isFail && <AlertTriangle className="w-3 h-3" />}
                        {isReview && <Eye className="w-3 h-3" />}
                        {comp.inspectionStatus}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        onClick={() => setSelectedComponent(comp)}
                        className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 dark:bg-slate-800 dark:hover:bg-slate-700 dark:text-slate-200 rounded-lg text-xs font-semibold transition cursor-pointer inline-flex items-center gap-1"
                      >
                        <Eye className="w-3.5 h-3.5 text-sky-500" />
                        Inspect Details
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Component Detail Modal */}
      {selectedComponent && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-2xl w-full p-6 shadow-2xl space-y-5 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-4">
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-mono font-bold px-2 py-0.5 rounded bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300">
                    {selectedComponent.id}
                  </span>
                  <span className="text-xs font-mono text-slate-500">{selectedComponent.serialNumber}</span>
                </div>
                <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100 mt-1">{selectedComponent.name}</h2>
              </div>
              <button
                onClick={() => setSelectedComponent(null)}
                className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-500 dark:text-slate-400 cursor-pointer"
              >
                &times;
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-3">
                <div className="rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-950 aspect-video flex items-center justify-center">
                  <img src={selectedComponent.image} alt={selectedComponent.name} className="w-full h-full object-cover opacity-90" />
                </div>
                <div className="p-3 bg-slate-50 dark:bg-slate-950/60 rounded-xl border border-slate-200 dark:border-slate-800 space-y-1.5 text-xs font-mono">
                  <div className="text-slate-500 font-semibold uppercase">RFID &amp; Beacon Binding</div>
                  <div>EPC: {selectedComponent.rfidTag?.epcHex || 'N/A'}</div>
                  <div>Type: {selectedComponent.rfidTag?.tagType || 'N/A'}</div>
                  <div>Gate: {selectedComponent.rfidTag?.gateId || 'N/A'} ({selectedComponent.rfidTag?.rssiDb ?? 0} dBm)</div>
                </div>
              </div>

              <div className="space-y-3 text-xs font-sans">
                <div className="p-3 bg-slate-50 dark:bg-slate-950/60 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2">
                  <div className="font-bold text-slate-900 dark:text-slate-100 uppercase text-[11px] font-mono text-sky-600 dark:text-sky-400">
                    FAA &amp; AS9100 Compliance Data
                  </div>
                  <div><strong>Part Number:</strong> {selectedComponent.partNumber} ({selectedComponent.drawingRev})</div>
                  <div><strong>Alloy:</strong> {selectedComponent.materialAlloy}</div>
                  <div><strong>FAA 8130-3:</strong> {selectedComponent.compliance?.faaForm8130Number || 'N/A'}</div>
                  <div><strong>AS9100 Lot:</strong> {selectedComponent.compliance?.as9100BatchId || 'N/A'}</div>
                  <div><strong>Spec Standard:</strong> {selectedComponent.compliance?.specStandard || 'N/A'}</div>
                  <div><strong>Certified Life:</strong> {selectedComponent.compliance?.certifiedLifeHours ?? 0} hours</div>
                </div>

                <div className="p-3 bg-slate-50 dark:bg-slate-950/60 rounded-xl border border-slate-200 dark:border-slate-800 space-y-1.5">
                  <div className="font-bold text-slate-900 dark:text-slate-100 uppercase text-[11px] font-mono text-sky-600 dark:text-sky-400">
                    Dimensional Tolerance
                  </div>
                  <div>Nominal Dimensions (mm): {selectedComponent.dimensions?.nominalMm?.join(' x ') || 'N/A'}</div>
                  <div>Tolerance Limit: &plusmn;{selectedComponent.dimensions?.toleranceMicrons ?? 0} &mu;m</div>
                  <div>Measured Deviation: <span className="font-mono font-bold text-sky-600">{selectedComponent.dimensions?.measuredDeviationMicrons ?? 0} &mu;m</span></div>
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
              <button
                onClick={() => setSelectedComponent(null)}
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
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">Register New Certified Aerospace Component</h2>
            <form onSubmit={handleAddComponent} className="space-y-3 text-xs">
              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">Component Name</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. High-Pressure Compressor Rotor Stage"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  className="w-full p-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">Part Number</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. HPC-COMP-901"
                  value={newPartNumber}
                  onChange={(e) => setNewPartNumber(e.target.value)}
                  className="w-full p-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg font-mono"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">Serial Number (optional)</label>
                <input
                  type="text"
                  placeholder="e.g. SN-2026-HC-99"
                  value={newSerial}
                  onChange={(e) => setNewSerial(e.target.value)}
                  className="w-full p-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg font-mono"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">Material Alloy</label>
                <input
                  type="text"
                  value={newMaterial}
                  onChange={(e) => setNewMaterial(e.target.value)}
                  className="w-full p-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg font-mono"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-4 py-2 bg-slate-200 hover:bg-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 rounded-lg font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-sky-600 hover:bg-sky-500 text-white rounded-lg font-semibold cursor-pointer shadow-sm"
                >
                  Register &amp; Bind RFID
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
