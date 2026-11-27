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
  Thermometer,
} from 'lucide-react';

export const BeaconHealthPanel: React.FC = () => {
  const {
    operatingMode,
    beaconMappings,
    liveBeacons,
    liveConnectionDetails,
    packetAgeSec,
    isStale,
    sampleRateHz,
    assignBeaconToComponent,
    unassignBeacon,
  } = useAerospace();

  const [showMappingModal, setShowMappingModal] = useState(false);
  const [newMac, setNewMac] = useState('');
  const [newCompId, setNewCompId] = useState('');
  const [newCompName, setNewCompName] = useState('');
  const [newPartNum, setNewPartNum] = useState('');
  const [mappingError, setMappingError] = useState<string | null>(null);

  const handleAddMapping = (e: React.FormEvent) => {
    e.preventDefault();
    setMappingError(null);
    const res = assignBeaconToComponent(newMac, newCompId, newCompName, newPartNum);
    if (res.success) {
      setShowMappingModal(false);
      setNewMac('');
      setNewCompId('');
      setNewCompName('');
      setNewPartNum('');
    } else {
      setMappingError(res.error || 'Failed to map beacon.');
    }
  };

  // LIVE MODE: Display only genuine beacons received from connected gateway API
  if (operatingMode === 'live') {
    const hasKkm = liveBeacons.some((b) => b.is_kkm);
    return (
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 shadow-sm space-y-4 text-slate-900 dark:text-slate-100">
        <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
          <div className="flex items-center gap-2">
            <Radio className={`w-5 h-5 ${liveBeacons.length > 0 ? 'text-emerald-500' : 'text-slate-400'}`} />
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Live BLE Beacons ({liveBeacons.length})
            </h2>
          </div>
          <div className="flex items-center gap-2">
            <span
              className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded border ${
                liveConnectionDetails.gatewayStatus === 'ONLINE' && liveBeacons.length > 0
                  ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                  : liveConnectionDetails.gatewayStatus === 'OFFLINE'
                  ? 'bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800'
                  : 'bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800'
              }`}
            >
              {liveConnectionDetails.gatewayConnected && liveBeacons.length === 0
                ? 'WAITING FOR DATA'
                : liveConnectionDetails.gatewayStatus}
            </span>
            {hasKkm && (
              <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
                ~2.5 Hz ID/Tilt
              </span>
            )}
            {liveConnectionDetails.gatewayMac && (
              <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                GW: {liveConnectionDetails.gatewayMac}
              </span>
            )}
          </div>
        </div>

        {liveBeacons.length === 0 ? (
          <div className="p-6 text-center rounded-lg border border-dashed border-slate-300 dark:border-slate-700 text-xs text-slate-500 dark:text-slate-400">
            No live data available.
          </div>
        ) : (
          <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
            {liveBeacons.map((b) => (
              <div
                key={b.dmac}
                className="p-3 bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 rounded-lg space-y-2 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono font-bold text-slate-900 dark:text-slate-100">{b.dmac}</span>
                  <span
                    className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded ${
                      b.is_kkm
                        ? 'bg-cyan-100 dark:bg-cyan-950 text-cyan-800 dark:text-cyan-300 border border-cyan-300 dark:border-cyan-800'
                        : 'bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {b.is_kkm ? (b.has_accel ? 'KKM S5 (ACCEL)' : 'KKM TLM') : `BLE TYPE ${b.first_type ?? b.types?.[0] ?? '--'}`}
                  </span>
                </div>

                <div className="grid grid-cols-4 gap-2 text-[11px] font-mono">
                  <div className="flex items-center gap-1 text-slate-600 dark:text-slate-300">
                    <Signal className="w-3 h-3 text-sky-500" />
                    <span>{b.rssi} dBm</span>
                  </div>
                  <div className="flex items-center gap-1 text-slate-600 dark:text-slate-300">
                    <Battery className="w-3 h-3 text-emerald-500" />
                    <span>{b.battery_pct !== undefined ? `${b.battery_pct}%` : '--'}</span>
                  </div>
                  <div className="flex items-center gap-1 text-slate-600 dark:text-slate-300">
                    <Thermometer className="w-3 h-3 text-amber-500" />
                    <span>{b.temp_c !== undefined ? `${b.temp_c.toFixed(1)}°C` : '--'}</span>
                  </div>
                  <div className="text-right text-slate-500 dark:text-slate-400">
                    {b.packet_count ?? 1} pkt
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  // DEMO MODE: Simulated beacon mappings
  const activeMapping = beaconMappings[0];

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 shadow-sm space-y-4 text-slate-900 dark:text-slate-100">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3 gap-2">
        <div className="flex items-center gap-2">
          <Radio className="w-5 h-5 text-sky-500 dark:text-sky-400" />
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            BLE Beacon Health
          </h2>
          <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
            ~2.5 Hz ID/Tilt
          </span>
        </div>
        <button
          onClick={() => setShowMappingModal(true)}
          className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700 dark:text-slate-300 dark:border-slate-700 text-xs font-medium rounded-lg border flex items-center gap-1 transition-colors cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          Map Beacon
        </button>
      </div>

      {/* Main Active Beacon Card */}
      {!activeMapping ? (
        <div className="p-6 text-center rounded-lg border border-dashed border-slate-300 dark:border-slate-700 text-xs text-slate-500">
          No beacons mapped.
        </div>
      ) : (
        <div className="bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 rounded-lg p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Tag className="w-4 h-4 text-sky-500 dark:text-sky-400" />
              <span className="font-mono text-sm font-bold text-slate-900 dark:text-slate-100">
                {activeMapping.componentId}
              </span>
              <span className="text-xs text-slate-500 dark:text-slate-400 font-mono">
                ({activeMapping.partNumber})
              </span>
            </div>
            <span className="text-xs font-mono px-2 py-0.5 rounded bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 shadow-xs">
              MAC: {activeMapping.beaconMac}
            </span>
          </div>

          <p className="text-xs text-slate-700 dark:text-slate-300 font-medium">{activeMapping.componentName}</p>

          {/* Telemetry Metrics Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-2 border-t border-slate-200 dark:border-slate-800">
            <div className="bg-white dark:bg-slate-900 p-2.5 rounded border border-slate-200 dark:border-slate-800 flex items-center gap-2.5 shadow-xs">
              {activeMapping.batteryWarning || ((activeMapping.batteryPct ?? activeMapping.batteryPercent ?? 92) < 20) ? (
                <BatteryWarning className="w-5 h-5 text-amber-500 dark:text-amber-400" />
              ) : (
                <Battery className="w-5 h-5 text-emerald-500 dark:text-emerald-400" />
              )}
              <div>
                <div className="text-[10px] text-slate-500 dark:text-slate-400 uppercase font-semibold">Battery</div>
                <div
                  className={`text-xs font-mono font-bold ${
                    (activeMapping.batteryPct ?? activeMapping.batteryPercent ?? 92) < 20
                      ? 'text-amber-600 dark:text-amber-400'
                      : 'text-slate-900 dark:text-slate-100'
                  }`}
                >
                  {activeMapping.batteryPct ?? activeMapping.batteryPercent ?? 92}%
                </div>
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 p-2.5 rounded border border-slate-200 dark:border-slate-800 flex items-center gap-2.5 shadow-xs">
              <Signal className="w-5 h-5 text-sky-500 dark:text-sky-400" />
              <div>
                <div className="text-[10px] text-slate-500 dark:text-slate-400 uppercase font-semibold">BLE RSSI</div>
                <div className="text-xs font-mono font-bold text-slate-900 dark:text-slate-100">
                  {activeMapping.rssi} dBm
                </div>
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 p-2.5 rounded border border-slate-200 dark:border-slate-800 flex items-center gap-2.5 shadow-xs">
              <RefreshCw className="w-5 h-5 text-indigo-500 dark:text-indigo-400" />
              <div>
                <div className="text-[10px] text-slate-500 dark:text-slate-400 uppercase font-semibold">Adv Rate</div>
                <div className="text-xs font-mono font-bold text-slate-900 dark:text-slate-100">
                  ~{sampleRateHz.toFixed(1)} Hz
                </div>
              </div>
            </div>

            <div
              className={`p-2.5 rounded border flex items-center gap-2.5 shadow-xs ${
                isStale
                  ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-300 dark:border-amber-800 text-amber-800 dark:text-amber-300'
                  : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800'
              }`}
            >
              <Clock className={`w-5 h-5 ${isStale ? 'text-amber-500 dark:text-amber-400' : 'text-slate-400'}`} />
              <div>
                <div className="text-[10px] text-slate-500 dark:text-slate-400 uppercase font-semibold">Packet Age</div>
                <div
                  className={`text-xs font-mono font-bold ${
                    isStale ? 'text-amber-700 dark:text-amber-300' : 'text-slate-900 dark:text-slate-100'
                  }`}
                >
                  {packetAgeSec.toFixed(1)}s {isStale && '(STALE)'}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Registry Table / Multiple Mappings */}
      {beaconMappings.length > 1 && (
        <div className="space-y-1.5">
          <div className="text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400 font-semibold">
            Mapped Beacons ({beaconMappings.length})
          </div>
          <div className="space-y-1 max-h-32 overflow-y-auto pr-1">
            {beaconMappings.map((m) => (
              <div
                key={m.beaconMac}
                className="flex items-center justify-between p-2 bg-slate-50 dark:bg-slate-950/40 border border-slate-200 dark:border-slate-800/80 rounded text-xs"
              >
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
                    className="p-1 text-slate-400 hover:text-rose-600 transition-colors cursor-pointer"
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
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl max-w-md w-full p-5 space-y-4 shadow-2xl">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Map Beacon to Component ID</h3>
            {mappingError && (
              <div className="p-2 bg-rose-50 dark:bg-rose-950 border border-rose-300 dark:border-rose-800 rounded text-xs text-rose-700 dark:text-rose-300">
                {mappingError}
              </div>
            )}
            <form onSubmit={handleAddMapping} className="space-y-3">
              <div>
                <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">Beacon MAC Address</label>
                <input
                  type="text"
                  value={newMac}
                  onChange={(e) => setNewMac(e.target.value)}
                  required
                  className="w-full px-3 py-1.5 bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded text-xs text-slate-900 dark:text-slate-200 font-mono"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">Component ID</label>
                <input
                  type="text"
                  value={newCompId}
                  onChange={(e) => setNewCompId(e.target.value)}
                  required
                  className="w-full px-3 py-1.5 bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded text-xs text-slate-900 dark:text-slate-200 font-mono"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">Component Name</label>
                <input
                  type="text"
                  value={newCompName}
                  onChange={(e) => setNewCompName(e.target.value)}
                  required
                  className="w-full px-3 py-1.5 bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded text-xs text-slate-900 dark:text-slate-200"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">Part Number</label>
                <input
                  type="text"
                  value={newPartNum}
                  onChange={(e) => setNewPartNum(e.target.value)}
                  required
                  className="w-full px-3 py-1.5 bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded text-xs text-slate-900 dark:text-slate-200 font-mono"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowMappingModal(false)}
                  className="px-3 py-1.5 bg-slate-200 dark:bg-slate-800 text-slate-800 dark:text-slate-200 text-xs rounded font-medium cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-3 py-1.5 bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold rounded cursor-pointer"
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
