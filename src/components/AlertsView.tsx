import React, { useState } from 'react';
import { usePhysicalAi } from '../context/AerospaceContext';
import { 
  Bell, 
  Search, 
  Filter, 
  AlertTriangle, 
  CheckCircle2, 
  ShieldAlert, 
  Info, 
  Check, 
  X, 
  Radio, 
  Clock 
} from 'lucide-react';

export const AlertsView: React.FC = () => {
  const { alerts, acknowledgeAlert, dismissAlert, setSelectedComponentForInspection, setActiveTab } = usePhysicalAi();
  const [filterSeverity, setFilterSeverity] = useState<string>('ALL');
  const [filterCategory, setFilterCategory] = useState<string>('ALL');
  const [search, setSearch] = useState('');

  const unacknowledgedCount = alerts.filter(a => !a.acknowledged).length;

  const filtered = alerts.filter((a) => {
    const titleOrType = a.title || a.type || '';
    const matchSearch =
      titleOrType.toLowerCase().includes(search.toLowerCase()) ||
      (a.message || '').toLowerCase().includes(search.toLowerCase()) ||
      (a.componentId ? a.componentId.toLowerCase().includes(search.toLowerCase()) : false);

    const matchSev = filterSeverity === 'ALL' || a.severity?.toUpperCase() === filterSeverity.toUpperCase();
    const matchCat = filterCategory === 'ALL' || (a.category ? a.category === filterCategory : true);

    return matchSearch && matchSev && matchCat;
  });

  return (
    <div className="p-4 lg:p-6 space-y-6 max-w-[1720px] mx-auto w-full">
      {/* Top Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white dark:bg-[#0e1627] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm transition-colors">
        <div>
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-amber-50 dark:bg-amber-950/80 border border-amber-300 dark:border-amber-700 flex items-center justify-center shrink-0">
              <Bell className="w-4 h-4 text-amber-600 dark:text-amber-400" />
            </div>
            <h1 className="text-base font-bold text-slate-900 dark:text-white">
              Intelligent Operations &amp; Quality Alert Center
            </h1>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 leading-relaxed">
            Real-time event prioritization covering unauthorized part transit, AI defect detections, and RFID beacon interlocks.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <span className="text-xs font-mono font-bold text-amber-900 dark:text-amber-200 bg-amber-100 dark:bg-amber-950/80 border border-amber-300 dark:border-amber-700 px-3.5 py-2 rounded-xl shadow-sm whitespace-nowrap flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-amber-500 animate-ping shrink-0" />
            <span className="font-extrabold text-sm text-amber-950 dark:text-amber-100">{unacknowledgedCount}</span>
            <span>Unacknowledged Alerts</span>
          </span>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="bg-white dark:bg-[#0e1627] border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-sm font-mono text-xs transition-colors">
        <div className="flex flex-col md:flex-row items-center gap-3">
          <div className="relative flex-1 w-full">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search alert title, message, or component ID..."
              className="w-full bg-slate-50 dark:bg-[#131d2f] border border-slate-300 dark:border-slate-700 rounded-xl pl-9 pr-4 py-2 text-xs text-slate-900 dark:text-slate-100 placeholder-slate-400 dark:placeholder-slate-500 focus:border-cyan-500 focus:outline-none transition-colors"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2 w-full md:w-auto">
            <select
              value={filterSeverity}
              onChange={(e) => setFilterSeverity(e.target.value)}
              className="bg-slate-50 dark:bg-[#131d2f] border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 font-bold text-xs rounded-xl px-3 py-2 focus:border-cyan-500 focus:outline-none cursor-pointer transition-colors"
            >
              <option value="ALL">All Severities</option>
              <option value="CRITICAL">CRITICAL</option>
              <option value="WARNING">WARNING</option>
              <option value="INFORMATION">INFORMATION</option>
            </select>

            <select
              value={filterCategory}
              onChange={(e) => setFilterCategory(e.target.value)}
              className="bg-slate-50 dark:bg-[#131d2f] border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 font-bold text-xs rounded-xl px-3 py-2 focus:border-cyan-500 focus:outline-none cursor-pointer transition-colors"
            >
              <option value="ALL">All Categories</option>
              <option value="AI Defect Detection">AI Defect Detection</option>
              <option value="Workflow Anomaly">Workflow Anomaly</option>
              <option value="Security / Movement">Security / Movement</option>
              <option value="Sensor / RFID">Sensor / RFID</option>
              <option value="Compliance">Compliance</option>
            </select>
          </div>
        </div>
      </div>

      {/* Alerts Grid / List */}
      <div className="space-y-3 font-mono">
        {filtered.length === 0 ? (
          <div className="p-12 bg-white dark:bg-[#0e1627] border border-slate-200 dark:border-slate-800 rounded-2xl text-center text-slate-500 text-xs">
            No matching system alerts in active buffer.
          </div>
        ) : (
          filtered.map((alt) => (
            <div
              key={alt.id}
              className={`p-4 rounded-2xl transition-all border ${
                alt.acknowledged
                  ? 'bg-slate-50 dark:bg-[#0e1627]/60 border-slate-200 dark:border-slate-800/80 opacity-75'
                  : 'bg-white dark:bg-[#111c30] border-amber-300 dark:border-amber-700/60 shadow-md ring-1 ring-amber-400/20'
              }`}
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-2">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className={`px-2.5 py-0.5 rounded-lg text-[10px] font-bold tracking-wide ${
                    (alt.severity === 'CRITICAL' || alt.severity === 'Critical') ? 'bg-rose-100 dark:bg-rose-950/80 text-rose-800 dark:text-rose-200 border border-rose-300 dark:border-rose-700' :
                    (alt.severity === 'WARNING' || alt.severity === 'Warning') ? 'bg-amber-100 dark:bg-amber-950/80 text-amber-800 dark:text-amber-200 border border-amber-300 dark:border-amber-700' :
                    'bg-cyan-100 dark:bg-cyan-950/80 text-cyan-800 dark:text-cyan-200 border border-cyan-300 dark:border-cyan-700'
                  }`}>
                    {alt.severity}
                  </span>
                  <span className="text-xs font-bold text-slate-900 dark:text-white">{alt.title || alt.type || 'Alert'}</span>
                  {alt.category && (
                    <span className="text-[10px] text-slate-500 dark:text-slate-400 font-semibold">[{alt.category}]</span>
                  )}
                </div>

                <div className="flex items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
                  <span className="flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5" />
                    <span>{alt.timestamp}</span>
                  </span>
                  {alt.location && (
                    <span className="text-slate-500 dark:text-slate-400 font-medium">· {alt.location}</span>
                  )}
                </div>
              </div>

              <p className="text-slate-700 dark:text-slate-200 font-sans text-xs leading-relaxed mb-3">
                {alt.message}
              </p>

              <div className="flex items-center justify-between pt-2 border-t border-slate-200 dark:border-slate-800/80 text-xs">
                {alt.componentId ? (
                  <button
                    onClick={() => {
                      setActiveTab('components');
                    }}
                    className="text-cyan-700 dark:text-cyan-400 hover:text-cyan-800 dark:hover:text-cyan-300 flex items-center gap-1 font-bold cursor-pointer hover:underline"
                  >
                    <span>Target: {alt.componentId} →</span>
                  </button>
                ) : (
                  <span className="text-slate-500 dark:text-slate-400 font-sans text-[11px]">System Wide Notification</span>
                )}

                <div className="flex items-center gap-2">
                  {!alt.acknowledged && (
                    <button
                      onClick={() => acknowledgeAlert(alt.id)}
                      className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs rounded-xl flex items-center gap-1.5 shadow-sm transition-colors cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>Acknowledge</span>
                    </button>
                  )}
                  <button
                    onClick={() => dismissAlert(alt.id)}
                    className="px-2.5 py-1.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-bold rounded-xl border border-slate-300 dark:border-slate-700 transition-colors cursor-pointer"
                    title="Dismiss Alert"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
};
