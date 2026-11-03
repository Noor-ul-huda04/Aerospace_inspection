import React from 'react';
import { HandlingMonitorEvent } from '../../context/AerospaceContext';
import { 
  X, 
  Clock, 
  Cpu, 
  ShieldCheck, 
  Wrench, 
  Download, 
  Sparkles, 
  AlertTriangle,
  CheckCircle2,
  Lock
} from 'lucide-react';

interface EventDetailModalProps {
  event: HandlingMonitorEvent | null;
  onClose: () => void;
}

export const EventDetailModal: React.FC<EventDetailModalProps> = ({ event, onClose }) => {
  if (!event) return null;

  const exportJson = () => {
    const dataStr = 'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(event, null, 2));
    const downloadAnchor = document.createElement('a');
    downloadAnchor.setAttribute('href', dataStr);
    downloadAnchor.setAttribute('download', `d2-event-${event.id}.json`);
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="bg-slate-900 border border-slate-700 rounded-xl max-w-xl w-full p-6 shadow-2xl space-y-5 max-h-[90vh] overflow-y-auto">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-800 pb-3">
          <div>
            <div className="flex items-center gap-2">
              <span className="font-mono text-xs text-sky-400 font-semibold">{event.id}</span>
              <span className={`text-[10px] px-2 py-0.5 rounded font-mono font-bold ${
                event.riskLevel === 'CRITICAL' 
                  ? 'bg-rose-950 text-rose-300 border border-rose-800' 
                  : event.riskLevel === 'MODERATE'
                  ? 'bg-amber-950 text-amber-300 border border-amber-800'
                  : 'bg-emerald-950 text-emerald-300 border border-emerald-800'
              }`}>
                {event.riskLevel}
              </span>
            </div>
            <h2 className="text-base font-semibold text-slate-100 mt-0.5">
              Event Timeline & Interlock Lifecycle
            </h2>
          </div>
          <button 
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:text-slate-200 hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Component & Sensor Context */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 p-3.5 bg-slate-950 border border-slate-800 rounded-lg text-xs">
          <div>
            <span className="text-slate-400 text-[10px] uppercase font-semibold">Component</span>
            <div className="font-mono font-bold text-slate-200">{event.componentId}</div>
          </div>
          <div>
            <span className="text-slate-400 text-[10px] uppercase font-semibold">Part Number</span>
            <div className="font-mono text-slate-300">{event.partNumber}</div>
          </div>
          <div>
            <span className="text-slate-400 text-[10px] uppercase font-semibold">Peak Magnitude</span>
            <div className="font-mono font-bold text-rose-400">{event.peakG.toFixed(2)} G</div>
          </div>
          <div>
            <span className="text-slate-400 text-[10px] uppercase font-semibold">Peak Jerk</span>
            <div className="font-mono font-bold text-amber-400">{event.peakJerk.toFixed(1)} G/s</div>
          </div>
        </div>

        {/* 6-Stage Timeline */}
        <div className="space-y-4 relative before:absolute before:left-3 before:top-2 before:bottom-2 before:w-0.5 before:bg-slate-800 pl-8">
          {/* Stage 1: Ingestion */}
          <div className="relative">
            <span className="absolute -left-8 top-1 w-4 h-4 rounded-full bg-sky-500/20 border-2 border-sky-400"></span>
            <div className="text-xs font-semibold text-slate-200">1. GAO 217030 Gateway Ingestion</div>
            <p className="text-[11px] text-slate-400 mt-0.5">
              Packet received at {new Date(event.timestamp).toLocaleTimeString()} from beacon MAC {event.beaconMac}. Duration: {event.durationMs.toFixed(0)} ms.
            </p>
          </div>

          {/* Stage 2: Deterministic Rules Engine */}
          <div className="relative">
            <span className="absolute -left-8 top-1 w-4 h-4 rounded-full bg-indigo-500/20 border-2 border-indigo-400"></span>
            <div className="text-xs font-semibold text-slate-200">2. Deterministic Rules Engine (Immediate)</div>
            <p className="text-[11px] text-slate-400 mt-0.5">
              Classification: <strong className="text-slate-200">{event.classification}</strong>. Decision executed immediately without waiting for AI.
            </p>
          </div>

          {/* Stage 3: Gemini AI Advisory */}
          <div className="relative">
            <span className="absolute -left-8 top-1 w-4 h-4 rounded-full bg-purple-500/20 border-2 border-purple-400"></span>
            <div className="text-xs font-semibold text-purple-300 flex items-center gap-1">
              <Sparkles className="w-3.5 h-3.5 text-purple-400" />
              <span>3. Gemini AI Advisory Reasoning (Non-Actuating)</span>
            </div>
            <div className="mt-1 p-2.5 bg-purple-950/30 border border-purple-900/50 rounded text-xs text-purple-200 leading-relaxed font-sans">
              {event.aiExplanation || 'Handling transient analyzed. AI advisory confirms severe vertical shock likely caused by sudden drop or rapid deceleration.'}
            </div>
          </div>

          {/* Stage 4: ESP32 Actuation */}
          <div className="relative">
            <span className="absolute -left-8 top-1 w-4 h-4 rounded-full bg-amber-500/20 border-2 border-amber-400"></span>
            <div className="text-xs font-semibold text-slate-200">4. ESP32 Controller Command</div>
            <p className="text-[11px] text-slate-400 mt-0.5 font-mono">
              Command: {event.riskLevel === 'CRITICAL' ? 'OPEN_TRAY (Divert) & CLOSE_GATE (Lock)' : 'HOLD_CLOSED'}
            </p>
          </div>

          {/* Stage 5: Switch Verification */}
          <div className="relative">
            <span className="absolute -left-8 top-1 w-4 h-4 rounded-full bg-emerald-500/20 border-2 border-emerald-400"></span>
            <div className="text-xs font-semibold text-slate-200">5. ME-8108 Limit Switch Verification</div>
            <p className="text-[11px] text-emerald-400 mt-0.5 font-mono">
              Status: {event.verificationStatus} (Electro-mechanical contact confirmed)
            </p>
          </div>

          {/* Stage 6: Clearance / Resolution */}
          {event.clearedBy && (
            <div className="relative">
              <span className="absolute -left-8 top-1 w-4 h-4 rounded-full bg-sky-500/20 border-2 border-sky-400"></span>
              <div className="text-xs font-semibold text-slate-200">6. Quality Inspector Clearance</div>
              <p className="text-[11px] text-slate-300 mt-0.5 font-mono">
                Signed off by: {event.clearedBy}
              </p>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="pt-3 border-t border-slate-800 flex items-center justify-between">
          <button
            onClick={exportJson}
            className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700 dark:text-slate-300 dark:border-slate-700 text-xs font-semibold rounded-lg border flex items-center gap-1.5 transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
            Export Event JSON
          </button>

          <button
            onClick={onClose}
            className="px-4 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700 dark:text-slate-200 dark:border-slate-700 text-xs font-semibold rounded-lg border transition-colors"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
