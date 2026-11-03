import React, { useState } from 'react';
import { useAerospace } from '../../context/AerospaceContext';
import { ShieldCheck, X, AlertTriangle, FileText, CheckCircle2 } from 'lucide-react';

interface InspectorClearanceModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const InspectorClearanceModal: React.FC<InspectorClearanceModalProps> = ({ isOpen, onClose }) => {
  const { 
    quarantineReason, 
    quarantineEventId, 
    clearQuarantineByInspector,
    currentUserRole 
  } = useAerospace();

  const [inspectorName, setInspectorName] = useState('Sarah Jenkins');
  const [badgeNumber, setBadgeNumber] = useState('QA-8841');
  const [disposition, setDisposition] = useState<'CLEARED_USE_AS_IS' | 'REWORK_REQUIRED' | 'SCRAP' | 'RE-INSPECT'>('CLEARED_USE_AS_IS');
  const [reasonNotes, setReasonNotes] = useState('Visual inspection and eddy current check completed. Foam padding absorbed transient jolt within allowable threshold. No structural defect.');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inspectorName.trim() || !badgeNumber.trim() || !reasonNotes.trim()) {
      setErrorMsg('Inspector name, badge number, and clearance reason notes are mandatory.');
      return;
    }

    setSubmitting(true);
    setErrorMsg(null);
    try {
      const ok = await clearQuarantineByInspector(inspectorName, badgeNumber, disposition, reasonNotes);
      if (ok) {
        onClose();
      } else {
        setErrorMsg('Failed to clear quarantine. Please verify station connection.');
      }
    } catch (err: any) {
      setErrorMsg(err.message || 'Error executing clearance sign-off.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="bg-slate-900 border border-slate-700 rounded-xl max-w-lg w-full p-6 shadow-2xl space-y-5">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-800 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-amber-500/10 border border-amber-500/20 rounded-lg text-amber-400">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-100">Quality Inspector Clearance Sign-Off</h2>
              <p className="text-xs text-slate-400">AS9100 Rev D Quarantine Disposition & Release Authorization</p>
            </div>
          </div>
          <button 
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:text-slate-200 hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Breach Summary */}
        <div className="p-3 bg-rose-950/40 border border-rose-900/60 rounded-lg space-y-1">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-rose-300">
            <AlertTriangle className="w-4 h-4 text-rose-400" />
            <span>Active Quarantine Breach</span>
            {quarantineEventId && <span className="font-mono text-[11px] text-rose-400">({quarantineEventId})</span>}
          </div>
          <p className="text-xs text-rose-200/90 font-mono">
            {quarantineReason || 'Critical threshold or orientation breach recorded by station sensors.'}
          </p>
        </div>

        {errorMsg && (
          <div className="p-2.5 bg-rose-950 border border-rose-800 rounded text-xs text-rose-300">
            {errorMsg}
          </div>
        )}

        {/* Clearance Form */}
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">
                Inspector Name <span className="text-rose-400">*</span>
              </label>
              <input
                type="text"
                value={inspectorName}
                onChange={(e) => setInspectorName(e.target.value)}
                required
                className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-xs text-slate-200 focus:outline-none focus:border-sky-500"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">
                Badge / License # <span className="text-rose-400">*</span>
              </label>
              <input
                type="text"
                value={badgeNumber}
                onChange={(e) => setBadgeNumber(e.target.value)}
                required
                className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-xs text-slate-200 focus:outline-none focus:border-sky-500 font-mono"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1">
              Inspection Disposition <span className="text-rose-400">*</span>
            </label>
            <select
              value={disposition}
              onChange={(e) => setDisposition(e.target.value as any)}
              className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-xs text-slate-200 focus:outline-none focus:border-sky-500 font-mono"
            >
              <option value="CLEARED_USE_AS_IS">CLEARED_USE_AS_IS - No damage; within flight envelope</option>
              <option value="REWORK_REQUIRED">REWORK_REQUIRED - Requires bench inspection & rework</option>
              <option value="RE-INSPECT">RE-INSPECT - Secondary NDT ultrasonic scan required</option>
              <option value="SCRAP">SCRAP - Irreparable internal micro-cracking</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1">
              Mandatory Engineering Reason & Disposition Notes <span className="text-rose-400">*</span>
            </label>
            <textarea
              rows={3}
              value={reasonNotes}
              onChange={(e) => setReasonNotes(e.target.value)}
              required
              placeholder="State physical inspection observations, NDT results, and engineering justification for sign-off..."
              className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-xs text-slate-200 focus:outline-none focus:border-sky-500"
            />
          </div>

          <div className="pt-2 border-t border-slate-800 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700 dark:text-slate-300 dark:border-slate-700 text-xs font-semibold rounded-lg border transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold rounded-lg border border-emerald-400 flex items-center gap-1.5 transition-colors disabled:opacity-50 shadow-md"
            >
              <CheckCircle2 className="w-4 h-4" />
              {submitting ? 'Signing Clearance...' : 'Sign Off & Clear Quarantine'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
