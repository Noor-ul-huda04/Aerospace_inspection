import React, { useState } from 'react';
import { usePhysicalAi } from '../context/AerospaceContext';
import { QuarantineRecord } from '../types/aerospace';
import { 
  Ban, 
  Search, 
  AlertTriangle, 
  FileCheck2, 
  CheckCircle2, 
  Wrench, 
  RotateCcw, 
  ShieldAlert, 
  Lock, 
  Check, 
  X,
  ExternalLink
} from 'lucide-react';

export const QuarantineReworkView: React.FC = () => {
  const { 
    quarantineRecords, 
    dispositionQuarantineRecord, 
    currentUserRole,
    setViewingComponentModal,
    getComponentById 
  } = usePhysicalAi();

  const [search, setSearch] = useState('');
  const [filterTab, setFilterTab] = useState<'ALL' | 'ACTIVE' | 'REWORK' | 'RELEASED'>('ACTIVE');
  const [selectedRecordForDisposition, setSelectedRecordForDisposition] = useState<QuarantineRecord | null>(null);
  const [dispositionNotes, setDispositionNotes] = useState('');
  const [dispositionChoice, setDispositionChoice] = useState<'RELEASE_AUTHORIZED' | 'REWORK_REQUIRED' | 'SCRAP_AUTHORIZED' | 'REINSPECT'>('RELEASE_AUTHORIZED');
  const [authError, setAuthError] = useState<string | null>(null);

  const canSignOff = currentUserRole === 'Quality Reviewer' || currentUserRole === 'Administrator';

  const filtered = quarantineRecords.filter(q => {
    const reasonText = q.quarantineReason || q.reason || '';
    const matchesSearch = 
      q.id.toLowerCase().includes(search.toLowerCase()) ||
      q.partNumber.toLowerCase().includes(search.toLowerCase()) ||
      q.serialNumber.toLowerCase().includes(search.toLowerCase()) ||
      reasonText.toLowerCase().includes(search.toLowerCase());

    if (!matchesSearch) return false;

    if (filterTab === 'ACTIVE') return q.status === 'Active' || q.status === 'Quarantined';
    if (filterTab === 'REWORK') return q.status === 'Rework In Progress' || q.status === 'Rework';
    if (filterTab === 'RELEASED') return q.status === 'Released' || q.status === 'Closed';
    return true;
  });

  const handleExecuteDisposition = () => {
    if (!selectedRecordForDisposition) return;

    if (!canSignOff) {
      setAuthError('AS9100 Rev D Authorization Policy: Only certified Quality Reviewers or Administrators can authorize quarantine release or scrap disposition.');
      return;
    }

    const success = dispositionQuarantineRecord(
      selectedRecordForDisposition.id,
      dispositionChoice,
      dispositionNotes || 'Standard MRB resolution protocol completed.'
    );

    if (success) {
      setSelectedRecordForDisposition(null);
      setDispositionNotes('');
      setAuthError(null);
    }
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto font-sans">
      {/* Top Banner */}
      <div className="bg-white dark:bg-[#0c1322] border border-slate-200 dark:border-slate-800 rounded-xl p-5 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <Ban className="w-5 h-5 text-rose-500" />
            <h1 className="text-lg font-bold text-slate-900 dark:text-white">
              Quality Review, Quarantine &amp; Rework Management
            </h1>
            <span className="px-2.5 py-0.5 rounded text-xs font-semibold bg-rose-100 dark:bg-rose-950 text-rose-800 dark:text-rose-300 border border-rose-300 dark:border-rose-800">
              Material Review Board (MRB)
            </span>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
            Formal containment ledger for defect-flagged or shock-breached flight components. Human disposition required for release.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <span className={`px-3 py-1.5 rounded-lg text-xs font-bold border ${
            canSignOff ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-300 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300' : 'bg-amber-50 dark:bg-amber-950/60 border-amber-300 dark:border-amber-800 text-amber-800 dark:text-amber-300'
          }`}>
            {canSignOff ? `Sign-off Authorized (${currentUserRole})` : `Read-Only Inspector Mode (${currentUserRole})`}
          </span>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="bg-white dark:bg-[#0c1322] border border-slate-200 dark:border-slate-800 rounded-xl p-4 shadow-sm flex flex-wrap items-center justify-between gap-4 text-xs">
        <div className="flex items-center gap-1.5 sm:gap-2">
          {(['ACTIVE', 'REWORK', 'RELEASED', 'ALL'] as const).map((tab) => {
            const isSelected = filterTab === tab;
            return (
              <button
                key={tab}
                onClick={() => setFilterTab(tab)}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition flex items-center justify-center ${
                  isSelected
                    ? 'bg-cyan-600 dark:bg-cyan-600 text-white shadow-sm ring-1 ring-cyan-500'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/80 font-medium'
                }`}
                style={{ color: isSelected ? '#ffffff' : undefined }}
              >
                {tab === 'ACTIVE' ? 'Active Quarantines' : tab === 'REWORK' ? 'Rework Queue' : tab === 'RELEASED' ? 'Resolved / Released' : 'All Cases'}
              </button>
            );
          })}
        </div>

        <div className="relative w-72">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            placeholder="Search record, part, or serial..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full bg-slate-50 dark:bg-[#11192d] border border-slate-200 dark:border-slate-700/80 rounded-lg pl-9 pr-3 py-1.5 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-cyan-500"
          />
        </div>
      </div>

      {/* Quarantine Cases List */}
      <div className="space-y-4">
        {filtered.length === 0 ? (
          <div className="bg-white dark:bg-[#0c1322] border border-slate-200 dark:border-slate-800 rounded-xl p-12 text-center space-y-3">
            <CheckCircle2 className="w-10 h-10 text-emerald-500 mx-auto" />
            <h3 className="font-bold text-slate-900 dark:text-white text-sm">
              No Quarantine Records in this Category
            </h3>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              All flight components in this filter are cleared. When handling shocks or visual inspection anomalies are triggered, cases appear here for MRB disposition.
            </p>
          </div>
        ) : (
          filtered.map((record) => {
            const comp = getComponentById(record.componentId);

            return (
              <div
                key={record.id}
                className="bg-white dark:bg-[#0c1322] border border-slate-200 dark:border-slate-800 rounded-xl p-5 shadow-sm space-y-4 transition"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3">
                  <div className="flex items-center gap-3">
                    <span className="font-mono font-bold text-slate-900 dark:text-white text-sm">
                      {record.id}
                    </span>
                    <span className={`px-2.5 py-0.5 rounded text-xs font-bold ${
                      (record.status === 'Active' || record.status === 'Quarantined') ? 'bg-rose-100 dark:bg-rose-950 text-rose-800 dark:text-rose-300 border border-rose-300 dark:border-rose-800' :
                      (record.status === 'Rework In Progress' || record.status === 'Rework') ? 'bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-800' :
                      'bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800'
                    }`}>
                      {record.status.toUpperCase()}
                    </span>
                    <span className="text-xs text-slate-500 font-mono">
                      Part: <strong className="text-slate-900 dark:text-white">{record.partNumber}</strong> (SN: {record.serialNumber})
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    {comp && (
                      <button
                        onClick={() => setViewingComponentModal(comp)}
                        className="flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs font-semibold cursor-pointer"
                      >
                        <span>View Custody</span>
                        <ExternalLink className="w-3 h-3" />
                      </button>
                    )}

                    {(record.status === 'Active' || record.status === 'Quarantined' || record.status === 'Rework In Progress' || record.status === 'Rework') && (
                      <button
                        onClick={() => {
                          setSelectedRecordForDisposition(record);
                          setAuthError(null);
                        }}
                        className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white font-bold text-xs shadow-sm cursor-pointer transition"
                      >
                        <FileCheck2 className="w-3.5 h-3.5" />
                        <span>MRB Disposition &rarr;</span>
                      </button>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                  <div className="space-y-1">
                    <span className="text-slate-500 font-semibold">Reason for Containment:</span>
                    <p className="font-semibold text-slate-900 dark:text-white">{record.quarantineReason || record.reason || 'Handling shock or visual flaw'}</p>
                    <span className="text-[11px] text-slate-500">Location: {record.quarantineLocation || record.location || 'Cage Q-1'}</span>
                  </div>

                  <div className="space-y-1">
                    <span className="text-slate-500 font-semibold">Initiated By &amp; Date:</span>
                    <p className="text-slate-800 dark:text-slate-200">{record.quarantinedBy || record.detectionSource || 'Quality Assurance'}</p>
                    <span className="text-[11px] text-slate-500">{record.quarantineDate || record.quarantinedDate || '2026-09-28'}</span>
                  </div>

                  <div className="space-y-1">
                    <span className="text-slate-500 font-semibold">Recommended Quality Action:</span>
                    <p className="text-slate-800 dark:text-slate-200">{record.recommendedAction || record.dispositionNotes || 'Visual inspection & NDT check'}</p>
                  </div>
                </div>

                {record.resolutionDate && (
                  <div className="p-3 bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/80 rounded-lg text-xs space-y-1">
                    <div className="flex items-center justify-between font-semibold text-emerald-800 dark:text-emerald-300">
                      <span>Resolution Sign-off: {record.resolvedBy}</span>
                      <span>{record.resolutionDate}</span>
                    </div>
                    <p className="text-slate-700 dark:text-slate-300">{record.resolutionNotes}</p>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Disposition Modal */}
      {selectedRecordForDisposition && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#0f172a] border border-slate-300 dark:border-slate-700 rounded-2xl max-w-lg w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <FileCheck2 className="w-5 h-5 text-cyan-500" />
                <h3 className="font-bold text-sm text-slate-900 dark:text-white">
                  Execute MRB Quality Disposition
                </h3>
              </div>
              <button
                onClick={() => setSelectedRecordForDisposition(null)}
                className="text-slate-400 hover:text-slate-200 font-bold text-sm cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="text-xs space-y-1">
              <div>Part Number: <strong className="text-slate-900 dark:text-white">{selectedRecordForDisposition.partNumber}</strong></div>
              <div>Serial: <strong className="text-slate-900 dark:text-white">{selectedRecordForDisposition.serialNumber}</strong></div>
              <div>Reason: <span className="text-rose-500 font-medium">{selectedRecordForDisposition.quarantineReason || selectedRecordForDisposition.reason || 'Anomaly containment'}</span></div>
            </div>

            {authError && (
              <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/60 border border-rose-300 dark:border-rose-800 text-rose-800 dark:text-rose-200 text-xs font-semibold flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{authError}</span>
              </div>
            )}

            {/* Decision selector */}
            <div className="space-y-2 text-xs">
              <label className="font-semibold text-slate-700 dark:text-slate-300">Material Review Board Decision:</label>
              <div className="grid grid-cols-2 gap-2">
                {[
                  { id: 'RELEASE_AUTHORIZED', label: 'Release / Clear (Pass)' },
                  { id: 'REWORK_REQUIRED', label: 'Route to Rework' },
                  { id: 'REINSPECT', label: 'Mandate Reinspection' },
                  { id: 'SCRAP_AUTHORIZED', label: 'Scrap Component' },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setDispositionChoice(opt.id as any)}
                    className={`p-2.5 rounded-lg border text-xs font-bold text-center cursor-pointer transition ${
                      dispositionChoice === opt.id
                        ? 'border-cyan-500 bg-cyan-50 dark:bg-cyan-950/60 text-cyan-800 dark:text-cyan-300 ring-2 ring-cyan-500/20'
                        : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:border-slate-400'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1 text-xs">
              <label className="font-semibold text-slate-700 dark:text-slate-300">Disposition Notes &amp; Justification:</label>
              <textarea
                rows={3}
                value={dispositionNotes}
                onChange={(e) => setDispositionNotes(e.target.value)}
                placeholder="Include NDT test report numbers, ultrasonic attenuation dB, or rework instructions..."
                className="w-full p-2.5 rounded-lg bg-slate-50 dark:bg-[#11192d] border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 text-xs focus:outline-none focus:border-cyan-500"
              />
            </div>

            <div className="pt-2 flex items-center justify-end gap-3">
              <button
                onClick={() => setSelectedRecordForDisposition(null)}
                className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={handleExecuteDisposition}
                className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs shadow cursor-pointer transition"
              >
                Sign Off &amp; Authorize
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
