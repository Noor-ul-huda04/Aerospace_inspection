import React, { useState, useMemo } from 'react';
import { useAerospace, HandlingMonitorEvent } from '../context/AerospaceContext';
import { InspectionRecord } from '../types/aerospace';
import {
  ShieldCheck,
  Search,
  Eye,
  Lock,
  CheckCircle2,
  Activity,
  Download,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  History,
  Camera,
  Clock,
  AlertTriangle,
  X,
} from 'lucide-react';
import { EventDetailModal } from './station/EventDetailModal';
import { InspectorClearanceModal } from './station/InspectorClearanceModal';

const PAGE_SIZE = 10;

export const EventsQuarantineView: React.FC = () => {
  const {
    operatingMode,
    handlingMonitorEvents,
    inspections,
    components,
    quarantineLatched,
    quarantineReason,
    quarantineEventId,
    setActiveTab,
    setSelectedComponentForInspection,
  } = useAerospace();

  const [viewTab, setViewTab] = useState<'events' | 'inspections'>('events');
  const [classFilter, setClassFilter] = useState<string>('ALL');
  const [componentFilter, setComponentFilter] = useState<string>('ALL');
  const [dateFilter, setDateFilter] = useState<string>('');
  const [searchTerm, setSearchTerm] = useState('');
  const [sortBy, setSortBy] = useState<'timestamp' | 'peakG'>('timestamp');
  const [sortAsc, setSortAsc] = useState(false);
  const [page, setPage] = useState(1);
  const [selectedEvent, setSelectedEvent] = useState<HandlingMonitorEvent | null>(null);
  const [selectedInspection, setSelectedInspection] = useState<InspectionRecord | null>(null);
  const [showClearanceModal, setShowClearanceModal] = useState(false);

  const uniqueComponentIds = useMemo(() => {
    const ids = new Set<string>(handlingMonitorEvents.map((e) => e.componentId));
    components.forEach((c) => ids.add(c.id));
    return Array.from(ids);
  }, [handlingMonitorEvents, components]);

  const filteredEvents = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    const list = handlingMonitorEvents.filter((e: HandlingMonitorEvent) => {
      if (classFilter === 'QUARANTINED' && e.status !== 'QUARANTINED' && e.riskLevel !== 'CRITICAL') return false;
      if (classFilter === 'NORMAL_HANDLING' && e.classification !== 'NORMAL_HANDLING') return false;
      if (classFilter === 'IMPACT' && e.classification !== 'IMPACT') return false;
      if (classFilter === 'REPEATED_ROUGH_HANDLING' && e.classification !== 'REPEATED_ROUGH_HANDLING') return false;
      if (componentFilter !== 'ALL' && e.componentId !== componentFilter) return false;
      if (dateFilter && !String(e.timestamp).startsWith(dateFilter)) return false;
      if (!q) return true;
      return (
        e.componentId.toLowerCase().includes(q) ||
        e.partNumber.toLowerCase().includes(q) ||
        e.id.toLowerCase().includes(q) ||
        (e.windowId || '').toLowerCase().includes(q)
      );
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'peakG') {
        return sortAsc ? a.peakG - b.peakG : b.peakG - a.peakG;
      }
      const ta = new Date(a.timestamp).getTime() || 0;
      const tb = new Date(b.timestamp).getTime() || 0;
      return sortAsc ? ta - tb : tb - ta;
    });
  }, [handlingMonitorEvents, classFilter, componentFilter, dateFilter, searchTerm, sortBy, sortAsc]);

  const filteredInspections = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return inspections.filter((rec) => {
      if (componentFilter !== 'ALL' && rec.componentId !== componentFilter) return false;
      if (!q) return true;
      return (
        rec.id.toLowerCase().includes(q) ||
        rec.componentId.toLowerCase().includes(q) ||
        rec.partNumber.toLowerCase().includes(q) ||
        (rec.inspector || '').toLowerCase().includes(q)
      );
    });
  }, [inspections, componentFilter, searchTerm]);

  const totalPages = Math.max(
    1,
    Math.ceil((viewTab === 'events' ? filteredEvents.length : filteredInspections.length) / PAGE_SIZE)
  );
  const safePage = Math.min(page, totalPages);
  const paginatedEvents = filteredEvents.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);
  const paginatedInspections = filteredInspections.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const handleExportJson = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      operatingMode,
      handlingEvents: handlingMonitorEvents,
      inspections,
    };
    const dataStr = 'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(payload, null, 2));
    const downloadAnchor = document.createElement('a');
    downloadAnchor.setAttribute('href', dataStr);
    downloadAnchor.setAttribute('download', `d2_handling_history_${new Date().toISOString().slice(0, 10)}.json`);
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();
  };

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
                  Quarantine Latched
                </h3>
                {quarantineEventId && (
                  <span className="font-mono text-xs text-rose-700 dark:text-rose-300 font-bold">({quarantineEventId})</span>
                )}
              </div>
              <p className="text-xs text-rose-800 dark:text-rose-200 mt-0.5">
                {quarantineReason || 'Inspection required. Release gate locked.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setShowClearanceModal(true)}
            className="px-4 py-2 bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold rounded-lg border border-rose-500 shadow-md flex items-center gap-1.5 transition-transform active:scale-95 shrink-0 cursor-pointer"
          >
            <ShieldCheck className="w-4 h-4" />
            Clear Quarantine
          </button>
        </div>
      )}

      {/* Main Card */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 shadow-sm space-y-4 text-slate-900 dark:text-slate-100">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-4">
          <div className="flex items-center gap-2.5 flex-wrap">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              {viewTab === 'events' ? (
                <Activity className="w-5 h-5 text-cyan-600 dark:text-cyan-400" />
              ) : (
                <History className="w-5 h-5 text-cyan-600 dark:text-cyan-400" />
              )}
              Handling Events &amp; Inspection History
            </h2>
            {operatingMode === 'live' && (
              <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-mono font-semibold text-slate-600 dark:text-slate-300">
                Historical Database Records
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center bg-slate-100 dark:bg-slate-950 p-1 rounded-lg border border-slate-200 dark:border-slate-800 text-xs">
              <button
                type="button"
                onClick={() => {
                  setViewTab('events');
                  setPage(1);
                }}
                className={`px-3 py-1 rounded-md font-semibold cursor-pointer ${
                  viewTab === 'events'
                    ? 'bg-cyan-600 text-white'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                Events ({handlingMonitorEvents.length})
              </button>
              <button
                type="button"
                onClick={() => {
                  setViewTab('inspections');
                  setPage(1);
                }}
                className={`px-3 py-1 rounded-md font-semibold cursor-pointer ${
                  viewTab === 'inspections'
                    ? 'bg-cyan-600 text-white'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                Inspections ({inspections.length})
              </button>
            </div>

            <button
              type="button"
              onClick={handleExportJson}
              className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400" />
              Export JSON
            </button>
          </div>
        </div>

        {/* Filter bar */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          {viewTab === 'events' ? (
            <div className="flex flex-wrap items-center gap-1.5">
              {[
                { id: 'ALL', label: `All (${handlingMonitorEvents.length})` },
                { id: 'NORMAL_HANDLING', label: 'NORMAL_HANDLING' },
                { id: 'IMPACT', label: 'IMPACT' },
                { id: 'REPEATED_ROUGH_HANDLING', label: 'REPEATED_ROUGH_HANDLING' },
                { id: 'QUARANTINED', label: 'Quarantined' },
              ].map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setClassFilter(item.id);
                    setPage(1);
                  }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                    classFilter === item.id
                      ? 'bg-cyan-600 text-white shadow-xs font-bold'
                      : 'bg-slate-100 text-slate-700 hover:text-slate-900 dark:bg-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          ) : (
            <div />
          )}

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={componentFilter}
              onChange={(e) => {
                setComponentFilter(e.target.value);
                setPage(1);
              }}
              className="px-2.5 py-1.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg text-xs text-slate-800 dark:text-slate-200"
            >
              <option value="ALL">All Components</option>
              {uniqueComponentIds.map((id) => (
                <option key={id} value={id}>
                  {id}
                </option>
              ))}
            </select>

            {viewTab === 'events' && (
              <input
                type="date"
                value={dateFilter}
                onChange={(e) => {
                  setDateFilter(e.target.value);
                  setPage(1);
                }}
                className="px-2.5 py-1.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg text-xs text-slate-800 dark:text-slate-200"
              />
            )}

            <div className="relative w-full sm:w-56">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => {
                  setSearchTerm(e.target.value);
                  setPage(1);
                }}
                placeholder="Search..."
                className="w-full pl-8 pr-3 py-1.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg text-xs text-slate-900 dark:text-slate-200 focus:outline-none focus:border-cyan-500"
              />
            </div>
          </div>
        </div>

        {viewTab === 'events' && (
          <div className="flex items-center justify-end gap-2 text-xs">
            <button
              type="button"
              onClick={() => {
                if (sortBy === 'timestamp') setSortAsc((p) => !p);
                else {
                  setSortBy('timestamp');
                  setSortAsc(false);
                }
              }}
              className="px-2.5 py-1 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-semibold inline-flex items-center gap-1 cursor-pointer"
            >
              <ArrowUpDown className="w-3 h-3" />
              Sort Time {sortBy === 'timestamp' ? (sortAsc ? '↑' : '↓') : ''}
            </button>
            <button
              type="button"
              onClick={() => {
                if (sortBy === 'peakG') setSortAsc((p) => !p);
                else {
                  setSortBy('peakG');
                  setSortAsc(false);
                }
              }}
              className="px-2.5 py-1 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-semibold inline-flex items-center gap-1 cursor-pointer"
            >
              <ArrowUpDown className="w-3 h-3" />
              Sort Peak G {sortBy === 'peakG' ? (sortAsc ? '↑' : '↓') : ''}
            </button>
          </div>
        )}

        {/* Table Body */}
        {viewTab === 'events' ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] text-slate-500 dark:text-slate-400 uppercase tracking-wider font-semibold">
                  <th className="py-2.5 px-2.5">Event ID</th>
                  <th className="py-2.5 px-2.5">Window / Source</th>
                  <th className="py-2.5 px-2.5">Timestamp / Age</th>
                  <th className="py-2.5 px-2.5">Component</th>
                  <th className="py-2.5 px-2.5">Model Result</th>
                  <th className="py-2.5 px-2.5">Policy Decision</th>
                  <th className="py-2.5 px-2.5 text-right">Peak G</th>
                  <th className="py-2.5 px-2.5 text-right">Jerk</th>
                  <th className="py-2.5 px-2.5">Switch Status</th>
                  <th className="py-2.5 px-2.5">Resolution</th>
                  <th className="py-2.5 px-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60 font-mono">
                {paginatedEvents.length === 0 ? (
                  <tr>
                    <td colSpan={11} className="py-8 text-center text-slate-500 dark:text-slate-400 font-sans">
                      {operatingMode === 'live' ? 'No live data available.' : 'No handling events.'}
                    </td>
                  </tr>
                ) : (
                  paginatedEvents.map((evt: HandlingMonitorEvent) => (
                    <tr key={evt.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors">
                      <td className="py-2.5 px-2.5">
                        <span className="text-cyan-700 dark:text-cyan-400 font-bold">{evt.id}</span>
                      </td>
                      <td className="py-2.5 px-2.5 text-[10px] text-slate-600 dark:text-slate-400">
                        <div>{evt.windowId || evt.id}</div>
                        <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[9px] font-bold">
                          {evt.dataSource || (evt.replay ? 'REPLAY' : operatingMode === 'live' ? 'LIVE_DB' : 'SYNTHETIC')}
                        </span>
                      </td>
                      <td className="py-2.5 px-2.5 text-slate-600 dark:text-slate-400 text-[11px]">
                        <div>{evt.timestamp ? new Date(evt.timestamp).toLocaleTimeString() : '--'}</div>
                        <div className="text-[10px] text-slate-500">
                          {evt.dataAgeSec !== undefined ? `${evt.dataAgeSec.toFixed(2)}s` : '--'}
                        </div>
                      </td>
                      <td className="py-2.5 px-2.5 font-sans">
                        <div className="font-mono text-slate-900 dark:text-slate-200 font-semibold">{evt.componentId}</div>
                        <div className="text-[10px] text-slate-500">{evt.partNumber}</div>
                      </td>
                      <td className="py-2.5 px-2.5 font-sans">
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
                        <div className="text-[10px] font-mono text-slate-500 dark:text-slate-400 mt-0.5">
                          {evt.score !== null && evt.score !== undefined
                            ? `uncalibrated: ${evt.score.toFixed(2)}`
                            : evt.modelStatus || 'unavailable'}
                        </div>
                      </td>
                      <td className="py-2.5 px-2.5 font-sans">
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold font-mono bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 border border-slate-300 dark:border-slate-700">
                          {evt.decision || (evt.riskLevel === 'CRITICAL' ? 'INSPECTION_REQUIRED' : operatingMode === 'live' ? '--' : 'ELIGIBLE_FOR_RELEASE')}
                        </span>
                      </td>
                      <td className="py-2.5 px-2.5 text-right font-bold text-slate-900 dark:text-slate-200">
                        {evt.peakG.toFixed(2)} g
                      </td>
                      <td className="py-2.5 px-2.5 text-right text-slate-600 dark:text-slate-400">
                        {evt.peakJerk.toFixed(1)} g/s
                      </td>
                      <td className="py-2.5 px-2.5 font-sans">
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
                      <td className="py-2.5 px-2.5 font-sans">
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
                      <td className="py-2.5 px-2.5 text-right font-sans whitespace-nowrap">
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
                            type="button"
                            onClick={() => setSelectedEvent(evt)}
                            className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-800 border-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700 dark:text-slate-200 dark:border-slate-700 text-xs rounded border inline-flex items-center gap-1 transition-colors cursor-pointer"
                          >
                            <Eye className="w-3 h-3 text-cyan-600 dark:text-cyan-400" />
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
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] font-mono text-slate-500 uppercase tracking-wider">
                  <th className="py-2.5 px-3">Inspection ID</th>
                  <th className="py-2.5 px-3">Component ID</th>
                  <th className="py-2.5 px-3">AI Classification</th>
                  <th className="py-2.5 px-3">Camera Evidence</th>
                  <th className="py-2.5 px-3">Inspection Decision</th>
                  <th className="py-2.5 px-3">Reviewer</th>
                  <th className="py-2.5 px-3">Timestamp</th>
                  <th className="py-2.5 px-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {paginatedInspections.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-8 text-center text-slate-500">
                      {operatingMode === 'live' ? 'No live data available.' : 'No inspection records.'}
                    </td>
                  </tr>
                ) : (
                  paginatedInspections.map((rec) => {
                    const isApproved = rec.humanResult === 'Approved';
                    const isQuarantined = rec.humanResult === 'Quarantined' || rec.humanResult === 'Rejected';
                    return (
                      <tr
                        key={rec.id}
                        onClick={() => setSelectedInspection(rec)}
                        className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition cursor-pointer"
                      >
                        <td className="py-3 px-3 font-mono font-bold text-cyan-700 dark:text-cyan-400">{rec.id}</td>
                        <td className="py-3 px-3">
                          <div className="font-mono font-semibold text-slate-900 dark:text-slate-100">{rec.componentId}</div>
                          <div className="text-[10px] font-mono text-slate-500">{rec.partNumber}</div>
                        </td>
                        <td className="py-3 px-3">
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold ${
                              rec.aiResult === 'Normal'
                                ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                                : rec.aiResult === 'Anomaly Detected'
                                ? 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300'
                                : 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                            }`}
                          >
                            {rec.aiResult}
                          </span>
                        </td>
                        <td className="py-3 px-3">
                          <span className="inline-flex items-center gap-1.5 text-[11px] text-cyan-700 dark:text-cyan-400 font-semibold">
                            <Camera className="w-3.5 h-3.5" />
                            {rec.imageUri ? 'Frame Attached' : 'Review Log'}
                          </span>
                        </td>
                        <td className="py-3 px-3">
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-mono font-bold ${
                              isApproved
                                ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                                : isQuarantined
                                ? 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300'
                                : 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                            }`}
                          >
                            {isApproved ? (
                              <CheckCircle2 className="w-3 h-3" />
                            ) : isQuarantined ? (
                              <AlertTriangle className="w-3 h-3" />
                            ) : (
                              <Clock className="w-3 h-3" />
                            )}
                            {rec.humanResult}
                          </span>
                        </td>
                        <td className="py-3 px-3 text-slate-700 dark:text-slate-300">{rec.inspector}</td>
                        <td className="py-3 px-3 font-mono text-[11px] text-slate-500">{rec.date}</td>
                        <td className="py-3 px-3 font-mono text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                          {rec.status}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination */}
        <div className="flex items-center justify-between pt-3 border-t border-slate-200 dark:border-slate-800 text-xs text-slate-500">
          <span>
            Page {safePage} of {totalPages}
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

      {/* Inspection Detail Modal */}
      {selectedInspection && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-2xl w-full p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-mono font-bold text-xs px-2 py-0.5 rounded bg-cyan-100 dark:bg-cyan-950 text-cyan-800 dark:text-cyan-300">
                    {selectedInspection.id}
                  </span>
                  <span className="font-mono text-xs text-slate-500">{selectedInspection.componentId}</span>
                </div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white mt-1">{selectedInspection.type}</h2>
              </div>
              <button
                type="button"
                onClick={() => setSelectedInspection(null)}
                className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden bg-slate-950 aspect-video flex items-center justify-center">
                {selectedInspection.imageUri ? (
                  <img
                    src={selectedInspection.imageUri}
                    alt={selectedInspection.componentId}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="text-slate-400 font-mono text-[11px] flex flex-col items-center gap-1.5">
                    <Camera className="w-6 h-6" />
                    <span>No visual snapshot buffer attached</span>
                  </div>
                )}
              </div>

              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 space-y-2">
                <div className="flex justify-between">
                  <span className="text-slate-500">AI Classification</span>
                  <span className="font-bold text-slate-900 dark:text-white">{selectedInspection.aiResult}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Human Decision</span>
                  <span className="font-bold text-cyan-700 dark:text-cyan-400">{selectedInspection.humanResult}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Reviewer</span>
                  <span className="font-semibold text-slate-800 dark:text-slate-200">{selectedInspection.inspector}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Timestamp</span>
                  <span className="font-mono text-slate-600 dark:text-slate-400">{selectedInspection.date}</span>
                </div>
              </div>
            </div>

            {selectedInspection.notes && (
              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 text-xs text-slate-700 dark:text-slate-300">
                <div className="text-[10px] font-mono uppercase font-bold text-slate-500 mb-1">Inspector Notes</div>
                {selectedInspection.notes}
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() => {
                  const comp = components.find((c) => c.id === selectedInspection.componentId) || null;
                  if (comp) setSelectedComponentForInspection(comp);
                  setSelectedInspection(null);
                  setActiveTab('ai_inspection');
                }}
                className="px-3.5 py-2 bg-cyan-600 hover:bg-cyan-500 text-white rounded-lg text-xs font-semibold cursor-pointer"
              >
                Open in AI Inspection
              </button>
              <button
                type="button"
                onClick={() => setSelectedInspection(null)}
                className="px-4 py-2 bg-slate-200 dark:bg-slate-800 text-slate-800 dark:text-slate-200 rounded-lg text-xs font-semibold cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modals */}
      <EventDetailModal event={selectedEvent} onClose={() => setSelectedEvent(null)} />
      <InspectorClearanceModal isOpen={showClearanceModal} onClose={() => setShowClearanceModal(false)} />
    </div>
  );
};
