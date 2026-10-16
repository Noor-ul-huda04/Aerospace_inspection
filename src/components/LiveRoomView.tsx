import React, { useState } from 'react';
import { usePhysicalAi } from '../context/AerospaceContext';
import { 
  Compass, 
  Boxes, 
  Radio, 
  ShieldAlert, 
  CheckCircle2, 
  MapPin, 
  Info,
  Maximize2,
  ExternalLink
} from 'lucide-react';
import { INITIAL_FACILITY_LOCATIONS } from '../data/aerospaceData';

export const LiveRoomView: React.FC = () => {
  const { components, setViewingComponentModal } = usePhysicalAi();
  const [selectedLocationId, setSelectedLocationId] = useState<string | null>(null);
  const [selectedComponentId, setSelectedComponentId] = useState<string | null>(null);

  const zones = INITIAL_FACILITY_LOCATIONS;

  const getComponentsInZone = (zoneName: string) => {
    return components.filter(c => 
      c.currentLocation.toLowerCase().includes(zoneName.toLowerCase()) ||
      zoneName.toLowerCase().includes(c.currentLocation.toLowerCase())
    );
  };

  const selectedComp = components.find(c => c.id === selectedComponentId);

  return (
    <div className="space-y-5 max-w-[1600px] mx-auto font-sans">
      {/* Header Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white dark:bg-[#0c1322] border border-slate-200 dark:border-slate-800 rounded-xl p-4 shadow-sm">
        <div>
          <div className="flex items-center gap-2">
            <Compass className="w-5 h-5 text-cyan-600 dark:text-cyan-400" />
            <h1 className="text-base font-bold text-slate-900 dark:text-white">
              Aerospace Cleanroom 2D Spatial Map &amp; RFID Tracking
            </h1>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Real-time component physical custody tracking across antenna portals, optical inspection booths, and quarantine containment cages.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-xs font-mono font-bold px-3 py-1.5 rounded-lg bg-cyan-100 dark:bg-cyan-950 text-cyan-800 dark:text-cyan-300 border border-cyan-300 dark:border-cyan-800">
            {components.length} TRACKED FLIGHT PARTS
          </span>
        </div>
      </div>

      {/* 2D Floor Map Grid & Details */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        
        {/* Floor Map Graphic (8 cols) */}
        <div className="lg:col-span-8 bg-white dark:bg-[#0c1322] border border-slate-200 dark:border-slate-800 rounded-xl p-5 shadow-sm space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-900 dark:text-white flex items-center gap-2">
              <Radio className="w-4 h-4 text-cyan-500" />
              Cleanroom Facility Map (2D Cartesian Grid)
            </span>
            <span className="text-[11px] font-mono text-slate-400">915 MHz UHF RFID Mesh</span>
          </div>

          {/* Interactive SVG / Coordinate Floor Map */}
          <div className="relative w-full h-[440px] bg-slate-950 rounded-xl border border-slate-800 overflow-hidden p-4">
            {/* Grid Lines */}
            <div className="absolute inset-0 opacity-15 bg-[radial-gradient(#38bdf8_1px,transparent_1px)] [background-size:24px_24px]" />

            {/* Zones / Rooms */}
            {zones.map((zone) => {
              const zoneParts = getComponentsInZone(zone.name);
              const isSelected = selectedLocationId === zone.id;

              return (
                <div
                  key={zone.id}
                  onClick={() => setSelectedLocationId(zone.id)}
                  style={{
                    left: `${zone.coordinates.x}%`,
                    top: `${zone.coordinates.y}%`,
                  }}
                  className={`absolute -translate-x-1/2 -translate-y-1/2 p-3 rounded-xl border transition-all cursor-pointer select-none ${
                    isSelected
                      ? 'bg-cyan-950/80 border-cyan-400 ring-2 ring-cyan-400/40 shadow-lg shadow-cyan-950 z-20'
                      : zone.id.includes('QUARANTINE')
                      ? 'bg-rose-950/60 border-rose-800/80 hover:border-rose-600'
                      : 'bg-slate-900/80 border-slate-800 hover:border-cyan-700/80'
                  }`}
                >
                  <div className="flex items-center gap-1.5 text-xs font-bold text-white whitespace-nowrap">
                    <MapPin className={`w-3.5 h-3.5 ${zone.id.includes('QUARANTINE') ? 'text-rose-400' : 'text-cyan-400'}`} />
                    <span>{zone.name.split('(')[0].trim()}</span>
                  </div>

                  <div className="flex items-center justify-between gap-3 mt-1 text-[10px] font-mono text-slate-400">
                    <span>{zone.frequency}</span>
                    <span className={`px-1.5 py-0.2 rounded font-bold ${
                      zoneParts.length > 0 ? 'bg-cyan-500/20 text-cyan-300' : 'text-slate-600'
                    }`}>
                      {zoneParts.length} parts
                    </span>
                  </div>

                  {/* Component mini badges in zone */}
                  {zoneParts.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-1">
                      {zoneParts.map(p => (
                        <button
                          key={p.id}
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedComponentId(p.id);
                          }}
                          className={`text-[9px] font-mono px-1.5 py-0.5 rounded cursor-pointer transition ${
                            p.status === 'Quarantine' ? 'bg-rose-900 text-rose-200' :
                            p.status === 'Approved' ? 'bg-emerald-900 text-emerald-200' :
                            'bg-cyan-900 text-cyan-200'
                          }`}
                        >
                          {p.partNumber.slice(0, 8)}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <div className="flex items-center justify-between text-xs text-slate-500 pt-1">
            <span>Click any bay or component chip to inspect real-time RFID transponder telemetry</span>
            <span className="font-mono text-cyan-500">ANTENNA POLARIZATION: CIRCULAR</span>
          </div>
        </div>

        {/* Right Column: Custody & Part Details (4 cols) */}
        <div className="lg:col-span-4 space-y-4">
          <div className="bg-white dark:bg-[#0c1322] border border-slate-200 dark:border-slate-800 rounded-xl p-4 shadow-sm space-y-3">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2.5">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-900 dark:text-white flex items-center gap-2">
                <Boxes className="w-4 h-4 text-cyan-500" />
                Custody &amp; Tag Details
              </span>
              {selectedComp && (
                <button
                  onClick={() => setViewingComponentModal(selectedComp)}
                  className="text-xs text-cyan-600 dark:text-cyan-400 font-semibold hover:underline flex items-center gap-1 cursor-pointer"
                >
                  <span>Full Record</span>
                  <ExternalLink className="w-3 h-3" />
                </button>
              )}
            </div>

            {selectedComp ? (
              <div className="space-y-3 text-xs">
                <div>
                  <div className="text-[10px] text-slate-500 uppercase font-semibold">Part Number &amp; Serial</div>
                  <div className="font-bold text-slate-900 dark:text-white text-sm">{selectedComp.partNumber}</div>
                  <div className="text-slate-500 font-mono text-[11px]">SN: {selectedComp.serialNumber}</div>
                </div>

                <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-[#111a2e] border border-slate-200 dark:border-slate-800 space-y-1">
                  <div className="text-slate-500 text-[10px]">Current Facility Bay:</div>
                  <div className="font-bold text-cyan-700 dark:text-cyan-300">{selectedComp.currentLocation}</div>
                </div>

                <div className="grid grid-cols-2 gap-2 text-[11px] font-mono">
                  <div className="p-2 rounded bg-slate-50 dark:bg-[#111a2e] border border-slate-200 dark:border-slate-800">
                    <span className="text-slate-400 text-[10px] block">Lifecycle Stage</span>
                    <span className="font-bold text-slate-800 dark:text-slate-200">{selectedComp.lifecycleStage}</span>
                  </div>
                  <div className="p-2 rounded bg-slate-50 dark:bg-[#111a2e] border border-slate-200 dark:border-slate-800">
                    <span className="text-slate-400 text-[10px] block">Status</span>
                    <span className={`font-bold ${
                      selectedComp.status === 'Quarantine' ? 'text-rose-600 dark:text-rose-400' :
                      selectedComp.status === 'Approved' ? 'text-emerald-600 dark:text-emerald-400' :
                      'text-cyan-600 dark:text-cyan-400'
                    }`}>
                      {selectedComp.status}
                    </span>
                  </div>
                </div>

                {selectedComp.rfidTag && (
                  <div className="space-y-1 pt-1 border-t border-slate-100 dark:border-slate-800 text-[11px]">
                    <span className="text-slate-500 text-[10px] uppercase font-bold block">UHF RFID Transponder:</span>
                    <div className="font-mono text-slate-700 dark:text-slate-300 text-[10px] bg-slate-100 dark:bg-slate-900 p-1.5 rounded truncate">
                      EPC: {selectedComp.rfidTag.epcHex}
                    </div>
                    <div className="flex justify-between text-[10px] text-slate-500">
                      <span>RSSI: {selectedComp.rfidTag.rssiDb} dBm</span>
                      <span>Last Seen: {selectedComp.rfidTag.lastDetected}</span>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="p-8 text-center text-xs text-slate-400 space-y-2">
                <MapPin className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto" />
                <p>Select any component chip or bay on the map to view chain of custody and RFID signal telemetry.</p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
