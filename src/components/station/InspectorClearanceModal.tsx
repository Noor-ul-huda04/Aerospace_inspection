import React, { useState, useEffect } from 'react';
import { useAerospace } from '../../context/AerospaceContext';
import { ShieldCheck, X, AlertTriangle, CheckCircle2 } from 'lucide-react';

interface InspectorClearanceModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const InspectorClearanceModal: React.FC<InspectorClearanceModalProps> = ({ isOpen, onClose }) => {
  const { operatingMode, quarantineReason, quarantineEventId, clearQuarantineByInspector } = useAerospace();

  const [inspectorName, setInspectorName] = useState(() =>
    operatingMode === 'live' ? '' : 'Quality Inspector'
  );
  const [badgeNumber, setBadgeNumber] = useState('');
  const [disposition, setDisposition] = useState<'RELEASE_AUTHORIZED' | 'REWORK_REQUIRED' | 'REINSPECT' | 'SCRAP'>('RELEASE_AUTHORIZED');
  const [reasonNotes, setReasonNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (operatingMode === 'live' && inspectorName === 'Quality Inspector') {
      setInspectorName('');
    } else if (operatingMode === 'demo' && !inspectorName) {
      setInspectorName('Quality Inspector');
    }
  }, [operatingMode]);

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
        setErrorMsg('Failed to clear quarantine. Verify active role is Quality Inspector or Administrator.');
      }
    } catch (err: any) {
      setErrorMsg(err.message || 'Error executing clearance sign-off.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-xs">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl max-w-lg w-full p-6 shadow-2xl space-y-5 text-slate-900 dark:text-slate-100">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/20 rounded-lg text-amber-600 dark:text-amber-400">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Inspector Clearance
              </h2>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-slate-200 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Breach Summary */}
        <div className="p-3 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 rounded-lg space-y-1">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-rose-800 dark:text-rose-300">
            <AlertTriangle className="w-4 h-4 text-rose-600 dark:text-rose-400" />
            <span>Active Quarantine Latch</span>
            {quarantineEventId && <span className="font-mono text-[11px]">({quarantineEventId})</span>}
          </div>
          <p className="text-xs text-rose-700 dark:text-rose-200/90 font-mono">
            {quarantineReason || 'Critical threshold or orientation breach recorded by station sensors.'}
          </p>
        </div>

        {errorMsg && (
          <div className="p-2.5 bg-rose-50 dark:bg-rose-950 border border-rose-300 dark:border-rose-800 rounded text-xs text-rose-700 dark:text-rose-300">
            {errorMsg}
          </div>
        )}

        {/* Clearance Form */}
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Inspector Name <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                value={inspectorName}
                onChange={(e) => setInspectorName(e.target.value)}
                required
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg text-xs text-slate-900 dark:text-slate-200 focus:outline-none focus:border-cyan-500"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Badge / License # <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                value={badgeNumber}
                onChange={(e) => setBadgeNumber(e.target.value)}
                required
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg text-xs text-slate-900 dark:text-slate-200 focus:outline-none focus:border-cyan-500 font-mono"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Inspection Disposition <span className="text-rose-500">*</span>
            </label>
            <select
              value={disposition}
              onChange={(e) => setDisposition(e.target.value as any)}
              className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg text-xs text-slate-900 dark:text-slate-200 focus:outline-none focus:border-cyan-500 font-mono"
            >
              <option value="RELEASE_AUTHORIZED">RELEASE_AUTHORIZED</option>
              <option value="REWORK_REQUIRED">REWORK_REQUIRED</option>
              <option value="REINSPECT">REINSPECT</option>
              <option value="SCRAP">SCRAP</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Clearance Notes <span className="text-rose-500">*</span>
            </label>
            <textarea
              rows={3}
              value={reasonNotes}
              onChange={(e) => setReasonNotes(e.target.value)}
              required
              className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg text-xs text-slate-900 dark:text-slate-200 focus:outline-none focus:border-cyan-500"
            />
          </div>

          <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700 dark:text-slate-300 dark:border-slate-700 text-xs font-semibold rounded-lg border transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold rounded-lg border border-emerald-500 flex items-center gap-1.5 transition-colors disabled:opacity-50 shadow-sm cursor-pointer"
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
