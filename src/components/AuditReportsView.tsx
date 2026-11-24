import React, { useState } from 'react';
import { INITIAL_AUDIT_LOGS, INITIAL_ALERTS } from '../data/aerospaceData';
import { FileSpreadsheet, ShieldCheck, Download, AlertTriangle, FileText, CheckCircle2 } from 'lucide-react';

export const AuditReportsView: React.FC = () => {
  const [logs] = useState(INITIAL_AUDIT_LOGS);
  const [alerts] = useState(INITIAL_ALERTS);

  const handleExportJson = () => {
    const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify({ logs, alerts }, null, 2));
    const downloadAnchor = document.createElement('a');
    downloadAnchor.setAttribute("href", dataStr);
    downloadAnchor.setAttribute("download", `d2_aerospace_audit_report_${new Date().toISOString().slice(0, 10)}.json`);
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 shadow-sm">
        <div>
          <div className="flex items-center gap-2">
            <FileSpreadsheet className="w-6 h-6 text-sky-500 dark:text-sky-400" />
            <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100">Audit Trails &amp; FAA Compliance Reports</h1>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Tamper-resistant audit logs, quality inspector sign-offs, system alert history, and exportable JSON/PDF reports.
          </p>
        </div>

        <button
          onClick={handleExportJson}
          className="px-4 py-2 bg-sky-600 hover:bg-sky-500 text-white rounded-lg text-xs font-semibold flex items-center gap-2 shadow-sm transition cursor-pointer"
        >
          <Download className="w-4 h-4" />
          Export Audit Report (JSON)
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Audit Logs Table */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 shadow-sm space-y-4">
          <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100 uppercase tracking-wider">
            Immutable Audit Trail Logs
          </h2>
          <div className="space-y-2.5">
            {logs.map((log) => (
              <div key={log.id} className="p-3 bg-slate-50 dark:bg-slate-950/60 rounded-xl border border-slate-200 dark:border-slate-800 space-y-1 text-xs font-sans">
                <div className="flex items-center justify-between">
                  <span className="font-mono font-bold text-sky-600 dark:text-sky-400">{log.id}</span>
                  <span className="font-mono text-[10px] text-slate-400">{log.timestamp}</span>
                </div>
                <div className="font-semibold text-slate-800 dark:text-slate-200">
                  {log.user} ({log.role}): {log.action}
                </div>
                <div className="text-[11px] font-mono text-slate-500">
                  Target: {log.objectType} {log.objectId} &bull; {log.previousStatus} &rarr; {log.newStatus}
                </div>
                <div className="text-slate-600 dark:text-slate-400 text-[11px] italic">{log.details}</div>
              </div>
            ))}
          </div>
        </div>

        {/* System Alerts */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 shadow-sm space-y-4">
          <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100 uppercase tracking-wider">
            System &amp; Safety Alerts
          </h2>
          <div className="space-y-2.5">
            {alerts.map((alt) => {
              const isCrit = alt.severity === 'CRITICAL';
              return (
                <div key={alt.id} className="p-3 bg-slate-50 dark:bg-slate-950/60 rounded-xl border border-slate-200 dark:border-slate-800 space-y-1 text-xs font-sans">
                  <div className="flex items-center justify-between">
                    <span
                      className={`font-mono text-[10px] font-bold px-2 py-0.5 rounded ${
                        isCrit ? 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300' : 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                      }`}
                    >
                      {alt.severity}: {alt.category}
                    </span>
                    <span className="font-mono text-[10px] text-slate-400">{alt.timestamp}</span>
                  </div>
                  <div className="font-bold text-slate-900 dark:text-slate-100">{alt.title}</div>
                  <div className="text-slate-600 dark:text-slate-400 text-[11px]">{alt.message}</div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
