import React, { useState } from 'react';
import { useAerospace, HandlingMonitorEvent } from '../context/AerospaceContext';
import {
  ShieldCheck,
  Search,
  Eye,
  Lock,
  CheckCircle2,
  Activity,
  Download,
} from 'lucide-react';
import { EventDetailModal } from './station/EventDetailModal';
import { InspectorClearanceModal } from './station/InspectorClearanceModal';

export const EventsQuarantineView: React.FC = () => {
  const {
    operatingMode,
    handlingMonitorEvents,
    quarantineLatched,
    quarantineReason,
    quarantineEventId,
  } = useAerospace();

  const [filter, setFilter] = useState<'ALL' | 'CRITICAL' | 'MODERATE' | 'QUARANTINED'>('ALL');
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedEvent, setSelectedEvent] = useState<HandlingMonitorEvent | null>(null);
  const [showClearanceModal, setShowClearanceModal] = useState(false);

  const filteredEvents = handlingMonitorEvents.filter((e: HandlingMonitorEvent) => {
    const matchesSearch =
      e.componentId.toLowerCase().includes(searchTerm.toLowerCase()) ||
      e.partNumber.toLowerCase().includes(searchTerm.toLowerCase()) ||
      e.id.toLowerCase().includes(searchTerm.toLowerCase());
    if (!matchesSearch) return false;
    if (filter === 'CRITICAL') return e.riskLevel === 'CRITICAL';
    if (filter === 'MODERATE') return e.riskLevel === 'MODERATE';
    if (filter === 'QUARANTINED') return e.status === 'QUARANTINED' || e.riskLevel === 'CRITICAL';
    return true;
  });

  return (
    <div className="space-y-6 pb-12">
      {/* Active Quarantine Alert if latched */}
      {quarantineLatched && (
        <div className="bg-rose-50 dark:bg-rose-950/80 border-2 border-rose-500 rounded-xl p-5 shadow-md flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="p-2.5 bg-rose-500/20 border border-rose-400 rounded-lg text-rose-700 dark:text-rose-300">
              <Lock className="w-6 h-6 animate-pulse" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-bold text-rose-900 dark:text-rose-100 uppercase tracking-wide">
                  Station Hardware Latched in Quarantine
                </h3>
                {quarantineEventId && (
                  <span className="font-mono text-xs text-rose-700 dark:text-rose-300 font-bold">({quarantineEventId})</span>
                )}
              </div>
              <p className="text-xs text-rose-800 dark:text-rose-200 mt-0.5">
                {quarantineReason || 'Unusual handling detected — inspection required. Release gate locked shut, diverter tray deployed.'}
              </p>
              <p className="text-[11px] text-rose-700 dark:text-rose-300/80 mt-1">
                Unusual handling detected — inspection required. Station latch clears only via Inspector clearance (Policy Step e).
              </p>
            </div>
          </div>
          <button
            onClick={() => setShowClearanceModal(true)}
            className="px-4 py-2 bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold rounded-lg border border-rose-500 shadow-md flex items-center gap-1.5 transition-transform active:scale-95 shrink-0 cursor-pointer"
          >
            <ShieldCheck className="w-4 h-4" />
            Inspect &amp; Sign Off Clearance
          </button>
        </div>
      )}

      {/* Header & Filter Controls */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 shadow-sm space-y-4 text-slate-900 dark:text-slate-100">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <Activity className="w-5 h-5 text-sky-500 dark:text-sky-400" />
              Handling Events &amp; Quality Quarantine Register
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {operatingMode === 'live'
                ? 'Live Mode: Genuine handling events recorded from connected hardware APIs.'
                : 'Demo Mode: Deterministic shock classifications and simulated limit switch verification logs.'}
            </p>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-xs text-slate-500 dark:text-slate-400">Total Events: {handlingMonitorEvents.length}</span>
          </div>
        </div>

        {/* Filter bar */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1.5">
            <button
              onClick={() => setFilter('ALL')}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                filter === 'ALL'
                  ? 'bg-sky-600 text-white shadow-xs'
                  : 'bg-slate-100 text-slate-700 hover:text-slate-900 dark:bg-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              All Events ({handlingMonitorEvents.length})
            </button>
            <button
              onClick={() => setFilter('QUARANTINED')}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                filter === 'QUARANTINED'
                  ? 'bg-rose-600 text-white shadow-xs'
                  : 'bg-slate-100 text-slate-700 hover:text-slate-900 dark:bg-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              Quarantine / Breaches
            </button>
            <button
              onClick={() => setFilter('CRITICAL')}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                filter === 'CRITICAL'
                  ? 'bg-amber-600 text-white shadow-xs'
                  : 'bg-slate-100 text-slate-700 hover:text-slate-900 dark:bg-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              Critical Only
            </button>
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search component or event ID..."
              className="w-full pl-8 pr-3 py-1.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg text-xs text-slate-900 dark:text-slate-200 focus:outline-none focus:border-sky-500"
            />
          </div>
        </div>

        {/* Events Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] text-slate-500 dark:text-slate-400 uppercase tracking-wider font-semibold">
                <th className="py-2.5 px-3">Event / Window ID</th>
                <th className="py-2.5 px-3">Timestamp / Age</th>
                <th className="py-2.5 px-3">Component / Part</th>
                <th className="py-2.5 px-3">Model Result (Uncalibrated)</th>
                <th className="py-2.5 px-3">Policy Decision</th>
                <th className="py-2.5 px-3 text-right">Peak G / Jerk</th>
                <th className="py-2.5 px-3">Switch Status</th>
                <th className="py-2.5 px-3">Resolution</th>
                <th className="py-2.5 px-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60 font-mono">
              {filteredEvents.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-8 text-center text-slate-500 dark:text-slate-400 font-sans">
                    {handlingMonitorEvents.length === 0 && operatingMode === 'live'
                      ? 'No live handling events recorded from connected hardware yet.'
                      : 'No events match the selected filter.'}
                  </td>
                </tr>
              ) : (
                filteredEvents.map((evt: HandlingMonitorEvent) => (
                  <tr key={evt.id} className="hover:bg-slate-50 dark:hover:bg-slate-850/50 transition-colors">
                    <td className="py-2.5 px-3">
                      <div className="flex items-center gap-1.5">
                        <span className="text-sky-600 dark:text-sky-400 font-bold">{evt.id}</span>
                        {evt.replay && (
                          <span className="px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-800 text-[9px] font-bold">
                            REPLAY
                          </span>
                        )}
                      </div>
                      <div className="text-[10px] text-slate-500 dark:text-slate-400">
                        Win: {evt.windowId || evt.id} · Src: {evt.dataSource || (evt.replay ? 'REPLAY' : 'SYNTHETIC')}
                      </div>
                    </td>
                    <td className="py-2.5 px-3 text-slate-600 dark:text-slate-400 text-[11px]">
                      <div>{new Date(evt.timestamp).toLocaleTimeString()}</div>
                      <div className="text-[10px] text-slate-500">
                        Age: {evt.dataAgeSec !== undefined ? `${evt.dataAgeSec.toFixed(2)}s` : '0.00s'}
                      </div>
                    </td>
                    <td className="py-2.5 px-3 font-sans">
                      <div className="font-mono text-slate-900 dark:text-slate-200 font-semibold">{evt.componentId}</div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">{evt.partNumber}</div>
                    </td>
                    <td className="py-2.5 px-3 font-sans">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold font-mono ${
                          evt.classification === 'IMPACT' || evt.riskLevel === 'CRITICAL'
                            ? 'bg-rose-100 text-rose-800 border border-rose-300 dark:bg-rose-950 dark:text-rose-300 dark:border-rose-800'
                            : evt.classification === 'REPEATED_ROUGH_HANDLING' || evt.classification === 'REVIEW_REQUIRED'
                            ? 'bg-amber-100 text-amber-800 border border-amber-300 dark:bg-amber-950 dark:text-amber-300 dark:border-amber-800'
                            : 'bg-emerald-100 text-emerald-800 border border-emerald-300 dark:bg-emerald-950 dark:text-emerald-300 dark:border-emerald-800'
                        }`}
                      >
                        {evt.classification}
                      </span>
                      <div className="text-[10px] font-mono text-slate-500 dark:text-slate-400 mt-1">
                        {evt.modelVersion || 'd2_rf_v2.0.0'} ·{' '}
                        {evt.score !== null && evt.score !== undefined
                          ? `uncalibrated score: ${evt.score.toFixed(2)}`
                          : evt.modelStatus || 'score unavailable'}
                      </div>
                    </td>
                    <td className="py-2.5 px-3 font-sans">
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold font-mono bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 border border-slate-300 dark:border-slate-700">
                        {evt.decision || (evt.riskLevel === 'CRITICAL' ? 'INSPECTION_REQUIRED' : 'ELIGIBLE_FOR_RELEASE')}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-right">
                      <div className="font-bold text-slate-900 dark:text-slate-200">{evt.peakG.toFixed(2)} g</div>
                      <div className="text-[10px] text-slate-500">{evt.peakJerk.toFixed(1)} g/s</div>
                    </td>
                    <td className="py-2.5 px-3 font-sans">
                      <span
                        className={`px-1.5 py-0.5 rounded text-[10px] font-mono font-semibold ${
                          evt.verificationStatus === 'VERIFIED'
                            ? 'text-emerald-700 bg-emerald-50 dark:text-emerald-400 dark:bg-emerald-950/60'
                            : evt.verificationStatus === 'FAULT'
                            ? 'text-rose-700 bg-rose-50 dark:text-rose-400 dark:bg-rose-950/60'
                            : 'text-amber-700 bg-amber-50 dark:text-amber-400 dark:bg-amber-950/60'
                        }`}
                      >
                        {evt.verificationStatus}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 font-sans">
                      {evt.clearedBy ? (
                        <div className="flex items-center gap-1 text-[11px] text-emerald-700 dark:text-emerald-400 font-mono font-semibold">
                          <CheckCircle2 className="w-3 h-3" />
                          <span>Cleared ({evt.clearedBy})</span>
                        </div>
                      ) : evt.riskLevel === 'CRITICAL' ? (
                        <span className="text-[11px] text-rose-700 dark:text-rose-400 font-bold font-mono">
                          QUARANTINED
                        </span>
                      ) : (
                        <span className="text-[11px] text-slate-600 dark:text-slate-400 font-mono">Routine Pass</span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-right font-sans">
                      <div className="inline-flex items-center gap-1.5">
                        <a
                          href={`/api/station/events/${encodeURIComponent(evt.id)}/report.pdf`}
                          target="_blank"
                          rel="noreferrer"
                          className="px-2 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700 dark:text-slate-200 dark:border-slate-700 text-xs rounded border inline-flex items-center gap-1 transition-colors"
                          title="Download D2 Event PDF Report"
                        >
                          <Download className="w-3 h-3 text-cyan-600 dark:text-cyan-400" />
                          PDF
                        </a>
                        <button
                          onClick={() => setSelectedEvent(evt)}
                          className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-800 border-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700 dark:text-slate-200 dark:border-slate-700 text-xs rounded border inline-flex items-center gap-1 transition-colors cursor-pointer"
                        >
                          <Eye className="w-3 h-3 text-sky-600 dark:text-sky-400" />
                          Details
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modals */}
      <EventDetailModal event={selectedEvent} onClose={() => setSelectedEvent(null)} />
      <InspectorClearanceModal isOpen={showClearanceModal} onClose={() => setShowClearanceModal(false)} />
    </div>
  );
};
