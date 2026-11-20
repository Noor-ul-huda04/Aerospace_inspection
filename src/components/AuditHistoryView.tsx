import React, { useState } from 'react';
import { usePhysicalAi } from '../context/AerospaceContext';
import {
  FileCheck2,
  Search,
  Printer,
  FileSpreadsheet,
} from 'lucide-react';

export const AuditHistoryView: React.FC = () => {
  const { operatingMode, auditLogs, inspections } = usePhysicalAi();
  const [searchQuery, setSearchQuery] = useState('');
  const [activeTab, setActiveTab] = useState<'audit_trail' | 'inspection_reports'>('audit_trail');

  const filteredLogs = auditLogs.filter((log) => {
    const query = searchQuery.toLowerCase();
    return (
      (log.action?.toLowerCase() || '').includes(query) ||
      (log.details?.toLowerCase() || '').includes(query) ||
      (log.userName?.toLowerCase() || '').includes(query) ||
      (log.partNumber?.toLowerCase() || '').includes(query) ||
      (log.componentId?.toLowerCase() || '').includes(query)
    );
  });

  const exportAuditCsv = () => {
    const headers = ['ID', 'Timestamp', 'User', 'Role', 'Action', 'Part Number', 'Component ID', 'Details'];
    const rows = auditLogs.map((l) => [
      l.id,
      `"${l.timestamp}"`,
      `"${l.userName || l.userId}"`,
      `"${l.userRole}"`,
      `"${l.action}"`,
      `"${l.partNumber}"`,
      `"${l.componentId}"`,
      `"${(l.details || '').replace(/"/g, '""')}"`,
    ]);

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `D2_Audit_Ledger_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    link.remove();
  };

  const exportInspectionPdfReport = () => {
    window.print();
  };

  return (
    <div className="space-y-5 max-w-[1600px] mx-auto font-sans">
      {/* Header Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white dark:bg-[#0c1322] border border-slate-200 dark:border-slate-800 rounded-xl p-4 shadow-sm transition-colors">
        <div>
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-emerald-100 dark:bg-emerald-950 border border-emerald-300 dark:border-emerald-800 flex items-center justify-center shrink-0">
              <FileCheck2 className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
            </div>
            <div>
              <h1 className="text-base font-bold text-slate-900 dark:text-white">
                D2 Inspection &amp; Custody Audit Ledger
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {operatingMode === 'live'
                  ? 'Live Mode: Chronological custody and event records persisted to Cloud SQL backend.'
                  : 'Demo Mode: Simulated audit ledger of handling windows, events, and clearances.'}
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            onClick={exportAuditCsv}
            disabled={auditLogs.length === 0}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 rounded-lg text-xs font-semibold transition cursor-pointer disabled:opacity-50"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
            <span>Export CSV</span>
          </button>
          <button
            onClick={exportInspectionPdfReport}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-cyan-600 hover:bg-cyan-500 text-white rounded-lg text-xs font-bold transition cursor-pointer shadow-sm"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Print / PDF Report</span>
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-2 border-b border-slate-200 dark:border-slate-800 pb-2">
        <button
          onClick={() => setActiveTab('audit_trail')}
          className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
            activeTab === 'audit_trail'
              ? 'bg-cyan-600 text-white shadow'
              : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          Immutable Audit Trail ({auditLogs.length})
        </button>
        <button
          onClick={() => setActiveTab('inspection_reports')}
          className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
            activeTab === 'inspection_reports'
              ? 'bg-cyan-600 text-white shadow'
              : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          Inspection Records ({inspections.length})
        </button>
      </div>

      {activeTab === 'audit_trail' ? (
        <div className="bg-white dark:bg-[#0c1322] border border-slate-200 dark:border-slate-800 rounded-xl shadow-sm overflow-hidden space-y-3 p-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-sm">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter action, part, user..."
                className="w-full pl-9 pr-3 py-1.5 text-xs bg-slate-100 dark:bg-[#131d31] border border-slate-300 dark:border-slate-700 rounded-lg text-slate-800 dark:text-slate-200 focus:outline-none"
              />
            </div>
            <span className="text-xs text-slate-500 font-mono">Showing {filteredLogs.length} events</span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-[#111a2e] text-slate-500 font-semibold border-y border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="py-2.5 px-3">Timestamp</th>
                  <th className="py-2.5 px-3">Action</th>
                  <th className="py-2.5 px-3">Part #</th>
                  <th className="py-2.5 px-3">User &amp; Role</th>
                  <th className="py-2.5 px-3">Details</th>
                  <th className="py-2.5 px-3 font-mono">Hash</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {filteredLogs.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-slate-500 dark:text-slate-400">
                      {auditLogs.length === 0 && operatingMode === 'live'
                        ? 'No live audit logs recorded yet.'
                        : 'No audit events matching criteria.'}
                    </td>
                  </tr>
                ) : (
                  filteredLogs.map((log, index) => (
                    <tr key={`${log.id}-${index}`} className="hover:bg-slate-50 dark:hover:bg-[#111a2e]/60 transition">
                      <td className="py-2.5 px-3 whitespace-nowrap text-slate-500 font-mono text-[11px]">
                        {log.timestamp}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap font-bold text-slate-900 dark:text-slate-100">
                        {log.action.replace(/_/g, ' ')}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap font-mono text-cyan-600 dark:text-cyan-400 font-bold">
                        {log.partNumber}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap text-slate-600 dark:text-slate-300">
                        {log.userName || log.userId}{' '}
                        <span className="text-[10px] text-slate-400">({log.userRole})</span>
                      </td>
                      <td className="py-2.5 px-3 text-slate-600 dark:text-slate-400 max-w-xs truncate">{log.details}</td>
                      <td className="py-2.5 px-3 whitespace-nowrap font-mono text-[10px] text-slate-400">
                        {log.hash?.slice(0, 8)}...
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="bg-white dark:bg-[#0c1322] border border-slate-200 dark:border-slate-800 rounded-xl shadow-sm p-4 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-900 dark:text-white">
              Visual Inspection Records ({inspections.length})
            </h2>
            <span className="text-xs text-slate-500">D2 Rig Optical Inspection Sign-Offs</span>
          </div>

          {inspections.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
              {operatingMode === 'live'
                ? 'No live inspection records saved in PostgreSQL yet.'
                : 'No inspections recorded yet. Use "AI Scan" to analyze a part and sign off findings.'}
            </div>
          ) : (
            <div className="space-y-3">
              {inspections.map((insp) => (
                <div
                  key={insp.id}
                  className="p-4 rounded-lg bg-slate-50 dark:bg-[#111a2e] border border-slate-200 dark:border-slate-800 space-y-2 text-xs"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-2">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-slate-900 dark:text-white">{insp.partNumber}</span>
                      <span className="font-mono text-slate-500">SN: {insp.serialNumber}</span>
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                          insp.humanResult === 'Approved'
                            ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                            : insp.humanResult === 'Quarantined'
                            ? 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300'
                            : 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                        }`}
                      >
                        Human Disposition: {insp.humanResult}
                      </span>
                    </div>
                    <span className="text-slate-400 font-mono text-[11px]">{insp.date}</span>
                  </div>

                  <div className="flex flex-wrap gap-4 text-[11px] text-slate-600 dark:text-slate-400">
                    <span>
                      AI Classification: <strong>{insp.aiResult}</strong>
                    </span>
                    <span>
                      Inspector: <strong>{insp.inspector}</strong>
                    </span>
                    <span>
                      Findings Detected: <strong>{insp.findings.length}</strong>
                    </span>
                  </div>

                  {insp.notes && (
                    <div className="text-[11px] text-slate-700 dark:text-slate-300 bg-white dark:bg-[#0c1322] p-2 rounded border border-slate-200 dark:border-slate-800/80">
                      Notes: {insp.notes}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
