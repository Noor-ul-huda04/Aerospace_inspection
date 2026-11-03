import React, { useState } from 'react';
import { useAerospace } from '../../context/AerospaceContext';
import { 
  Radio, 
  Battery, 
  BatteryWarning, 
  Signal, 
  Clock, 
  Tag, 
  RefreshCw,
  Plus,
  Trash2,
  CheckCircle2,
  AlertTriangle
} from 'lucide-react';

export const BeaconHealthPanel: React.FC = () => {
  const { 
    beaconMappings, 
    packetAgeSec, 
    isStale, 
    sampleRateHz, 
    assignBeaconToComponent, 
    unassignBeacon 
  } = useAerospace();

  const [showMappingModal, setShowMappingModal] = useState(false);
  const [newMac, setNewMac] = useState('E1:22:33:44:55:66');
  const [newCompId, setNewCompId] = useState('COMP-ENG-7701');
  const [newCompName, setNewCompName] = useState('Titanium Compressor Stator Vane');
  const [newPartNum, setNewPartNum] = useState('SV-7701-TI');
  const [mappingError, setMappingError] = useState<string | null>(null);

  const activeMapping = beaconMappings[0] || {
    beaconMac: 'C3:44:88:A1:01:92',
    componentId: 'COMP-TB88-001',
    componentName: 'High-Pressure Turbine Blade',
    partNumber: 'TB-8840-HP',
    batteryPct: 92,
    batteryWarning: false,
    rssi: -64,
    lastSeenMs: Date.now(),
    sampleRateHz: 2.5
  };

  const handleAddMapping = (e: React.FormEvent) => {
    e.preventDefault();
    setMappingError(null);
    const res = assignBeaconToComponent(newMac, newCompId, newCompName, newPartNum);
    if (res.success) {
      setShowMappingModal(false);
    } else {
      setMappingError(res.error || 'Failed to map beacon.');
    }
  };

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 shadow-sm space-y-4 text-slate-900 dark:text-slate-100">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
        <div className="flex items-center gap-2">
          <Radio className="w-5 h-5 text-sky-500 dark:text-sky-400" />
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">BLE Beacon & Component Registry</h2>
        </div>
        <button
          onClick={() => setShowMappingModal(true)}
          className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700 dark:text-slate-300 dark:border-slate-700 text-xs font-medium rounded-lg border flex items-center gap-1 transition-colors"
        >
          <Plus className="w-3.5 h-3.5" />
          Map New Beacon
        </button>
      </div>

      {/* Main Active Beacon Card */}
      <div className="bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 rounded-lg p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Tag className="w-4 h-4 text-sky-500 dark:text-sky-400" />
            <span className="font-mono text-sm font-bold text-slate-900 dark:text-slate-100">{activeMapping.componentId}</span>
            <span className="text-xs text-slate-500 dark:text-slate-400 font-mono">({activeMapping.partNumber})</span>
          </div>
          <span className="text-xs font-mono px-2 py-0.5 rounded bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 shadow-xs">
            MAC: {activeMapping.beaconMac}
          </span>
        </div>

        <p className="text-xs text-slate-700 dark:text-slate-300 font-medium">
          {activeMapping.componentName}
        </p>

        {/* Telemetry Metrics Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-2 border-t border-slate-200 dark:border-slate-800">
          {/* Battery */}
          <div className="bg-white dark:bg-slate-900 p-2.5 rounded border border-slate-200 dark:border-slate-800 flex items-center gap-2.5 shadow-xs">
            {activeMapping.batteryWarning || ((activeMapping.batteryPct ?? activeMapping.batteryPercent ?? 92) < 20) ? (
              <BatteryWarning className="w-5 h-5 text-amber-500 dark:text-amber-400" />
            ) : (
              <Battery className="w-5 h-5 text-emerald-500 dark:text-emerald-400" />
            )}
            <div>
              <div className="text-[10px] text-slate-500 dark:text-slate-400 uppercase font-semibold">Battery</div>
              <div className={`text-xs font-mono font-bold ${
                (activeMapping.batteryPct ?? activeMapping.batteryPercent ?? 92) < 20 ? 'text-amber-600 dark:text-amber-400' : 'text-slate-900 dark:text-slate-100'
              }`}>
                {activeMapping.batteryPct ?? activeMapping.batteryPercent ?? 92}%
              </div>
            </div>
          </div>

          {/* RSSI Signal */}
          <div className="bg-white dark:bg-slate-900 p-2.5 rounded border border-slate-200 dark:border-slate-800 flex items-center gap-2.5 shadow-xs">
            <Signal className="w-5 h-5 text-sky-500 dark:text-sky-400" />
            <div>
              <div className="text-[10px] text-slate-500 dark:text-slate-400 uppercase font-semibold">BLE RSSI</div>
              <div className="text-xs font-mono font-bold text-slate-900 dark:text-slate-100">
                {activeMapping.rssi} dBm
              </div>
            </div>
          </div>

          {/* Rate */}
          <div className="bg-white dark:bg-slate-900 p-2.5 rounded border border-slate-200 dark:border-slate-800 flex items-center gap-2.5 shadow-xs">
            <RefreshCw className="w-5 h-5 text-indigo-500 dark:text-indigo-400" />
            <div>
              <div className="text-[10px] text-slate-500 dark:text-slate-400 uppercase font-semibold">Adv Rate</div>
              <div className="text-xs font-mono font-bold text-slate-900 dark:text-slate-100">
                ~{sampleRateHz.toFixed(1)} Hz
              </div>
            </div>
          </div>

          {/* Packet Age */}
          <div className={`p-2.5 rounded border flex items-center gap-2.5 shadow-xs ${
            isStale 
              ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-300 dark:border-amber-800 text-amber-800 dark:text-amber-300' 
              : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800'
          }`}>
            <Clock className={`w-5 h-5 ${isStale ? 'text-amber-500 dark:text-amber-400' : 'text-slate-400'}`} />
            <div>
              <div className="text-[10px] text-slate-500 dark:text-slate-400 uppercase font-semibold">Packet Age</div>
              <div className={`text-xs font-mono font-bold ${isStale ? 'text-amber-700 dark:text-amber-300' : 'text-slate-900 dark:text-slate-100'}`}>
                {packetAgeSec.toFixed(1)}s {isStale && '(STALE)'}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Registry Table / Multiple Mappings */}
      {beaconMappings.length > 1 && (
        <div className="space-y-1.5">
          <div className="text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400 font-semibold">
            Registered Beacons in Station Pool ({beaconMappings.length})
          </div>
          <div className="space-y-1 max-h-32 overflow-y-auto pr-1">
            {beaconMappings.map((m) => (
              <div key={m.beaconMac} className="flex items-center justify-between p-2 bg-slate-50 dark:bg-slate-950/40 border border-slate-200 dark:border-slate-800/80 rounded text-xs">
                <div className="flex items-center gap-2 font-mono">
                  <span className="text-sky-600 dark:text-sky-400 font-semibold">{m.componentId}</span>
                  <span className="text-slate-400">|</span>
                  <span className="text-slate-700 dark:text-slate-300">{m.beaconMac}</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    {m.batteryPercent ?? m.batteryPct ?? 92}% batt
                  </span>
                  <button
                    onClick={() => unassignBeacon(m.beaconMac)}
                    className="p-1 text-slate-400 hover:text-rose-600 transition-colors"
                    title="Unmap beacon"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Mapping Modal */}
      {showMappingModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm">
          <div className="bg-slate-900 border border-slate-700 rounded-xl max-w-md w-full p-5 space-y-4 shadow-2xl">
            <h3 className="text-sm font-semibold text-slate-100">Map Beacon to Component ID</h3>
            {mappingError && (
              <div className="p-2 bg-rose-950 border border-rose-800 rounded text-xs text-rose-300">
                {mappingError}
              </div>
            )}
            <form onSubmit={handleAddMapping} className="space-y-3">
              <div>
                <label className="block text-xs text-slate-400 mb-1">Beacon MAC Address</label>
                <input
                  type="text"
                  value={newMac}
                  onChange={(e) => setNewMac(e.target.value)}
                  required
                  placeholder="AA:BB:CC:DD:EE:FF"
                  className="w-full px-3 py-1.5 bg-slate-950 border border-slate-700 rounded text-xs text-slate-200 font-mono"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">Component ID</label>
                <input
                  type="text"
                  value={newCompId}
                  onChange={(e) => setNewCompId(e.target.value)}
                  required
                  placeholder="COMP-XXX-001"
                  className="w-full px-3 py-1.5 bg-slate-950 border border-slate-700 rounded text-xs text-slate-200 font-mono"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">Component Name</label>
                <input
                  type="text"
                  value={newCompName}
                  onChange={(e) => setNewCompName(e.target.value)}
                  required
                  className="w-full px-3 py-1.5 bg-slate-950 border border-slate-700 rounded text-xs text-slate-200"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">Part Number</label>
                <input
                  type="text"
                  value={newPartNum}
                  onChange={(e) => setNewPartNum(e.target.value)}
                  required
                  className="w-full px-3 py-1.5 bg-slate-950 border border-slate-700 rounded text-xs text-slate-200 font-mono"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowMappingModal(false)}
                  className="px-3 py-1.5 bg-slate-800 text-slate-300 text-xs rounded"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-3 py-1.5 bg-sky-600 text-white text-xs font-semibold rounded"
                >
                  Save Mapping
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
