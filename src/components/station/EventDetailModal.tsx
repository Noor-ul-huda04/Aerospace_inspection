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
    window.open(`/api/station/events/${encodeURIComponent(event.id)}/report.json`, '_blank', 'noopener');
  };

  const exportPdf = () => {
    window.open(`/api/station/events/${encodeURIComponent(event.id)}/report.pdf`, '_blank', 'noopener');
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
            <span className="text-slate-400 text-[10px] uppercase font-semibold">Component / Window</span>
            <div className="font-mono font-bold text-slate-200">{event.componentId}</div>
            <div className="font-mono text-[10px] text-slate-400">{event.windowId || '--'}</div>
          </div>
          <div>
            <span className="text-slate-400 text-[10px] uppercase font-semibold">Model &amp; Source</span>
            <div className="font-mono text-slate-300">{event.modelVersion || 'unavailable'}</div>
            <div className="font-mono text-[10px] text-slate-400">
              {event.dataSource || 'SYNTHETIC'} &bull; age {(event.dataAgeSec ?? 0).toFixed(2)}s
            </div>
          </div>
          <div>
            <span className="text-slate-400 text-[10px] uppercase font-semibold">Peak Magnitude</span>
            <div className="font-mono font-bold text-rose-400">{event.peakG.toFixed(2)} g</div>
            <div className="font-mono text-[10px] text-slate-400">
              score: {event.score !== null && event.score !== undefined ? `${event.score.toFixed(3)} (uncalibrated)` : 'null'}
            </div>
          </div>
          <div>
            <span className="text-slate-400 text-[10px] uppercase font-semibold">Peak Jerk</span>
            <div className="font-mono font-bold text-amber-400">{event.peakJerk.toFixed(1)} g/s</div>
            <div className="font-mono text-[10px] text-slate-400">
              {event.latencyMs !== undefined ? `${event.latencyMs}ms latency` : ''}
            </div>
          </div>
        </div>

        {/* 6-Stage Timeline */}
        <div className="space-y-4 relative before:absolute before:left-3 before:top-2 before:bottom-2 before:w-0.5 before:bg-slate-800 pl-8">
          {/* Stage 1: Ingestion */}
          <div className="relative">
            <span className="absolute -left-8 top-1 w-4 h-4 rounded-full bg-sky-500/20 border-2 border-sky-400"></span>
            <div className="text-xs font-semibold text-slate-200">1. Complete 400 Hz Event Window Ingestion</div>
            <p className="text-[11px] text-slate-400 mt-0.5">
              Window {event.windowId || event.id} recorded at {new Date(event.timestamp).toISOString()} from MAC {event.beaconMac}. Pulse duration: {event.durationMs.toFixed(0)} ms.
            </p>
          </div>

          {/* Stage 2: Learned Model Result vs Deterministic Policy Decision */}
          <div className="relative">
            <span className="absolute -left-8 top-1 w-4 h-4 rounded-full bg-indigo-500/20 border-2 border-indigo-400"></span>
            <div className="text-xs font-semibold text-slate-200">2. Model Result vs. Deterministic Policy</div>
            <p className="text-[11px] text-slate-400 mt-0.5">
              Model Result: <strong className="text-slate-200">{event.classification}</strong> (uncalibrated score:{' '}
              {event.score !== null && event.score !== undefined ? event.score.toFixed(3) : 'null'}) &bull; Policy Decision:{' '}
              <strong className="text-slate-200">{event.decision || (event.status === 'QUARANTINED' ? 'INSPECTION_REQUIRED' : 'ELIGIBLE_FOR_RELEASE')}</strong>.
            </p>
          </div>

          {/* Stage 3: Gemini Narration of Logged Decision */}
          <div className="relative">
            <span className="absolute -left-8 top-1 w-4 h-4 rounded-full bg-purple-500/20 border-2 border-purple-400"></span>
            <div className="text-xs font-semibold text-purple-300 flex items-center gap-1">
              <Sparkles className="w-3.5 h-3.5 text-purple-400" />
              <span>3. Gemini Narration of Logged Decision (Non-Commanding)</span>
            </div>
            <div className="mt-1 p-2.5 bg-purple-950/30 border border-purple-900/50 rounded text-xs text-purple-200 leading-relaxed font-sans">
              {event.aiExplanation || 'Unusual handling detected — inspection required. Demonstration rig, not a certified aerospace safety system.'}
            </div>
          </div>

          {/* Stage 4: ESP32 Actuation */}
          <div className="relative">
            <span className="absolute -left-8 top-1 w-4 h-4 rounded-full bg-amber-500/20 border-2 border-amber-400"></span>
            <div className="text-xs font-semibold text-slate-200">4. ESP32 Explicit Set-State Commands &amp; Feedback</div>
            {event.commands && event.commands.length > 0 ? (
              <div className="mt-1 space-y-1 text-[11px] font-mono text-slate-300">
                {event.commands.map((c) => (
                  <div key={c.command_id}>
                    {c.command_id}: {c.action} &rarr; <span className="text-emerald-400">{c.feedback}</span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-[11px] text-slate-400 mt-0.5 font-mono">
                Command: {event.riskLevel === 'CRITICAL' ? 'OPEN_INSPECTION_TRAY & SET_RELEASE_GATE(CLOSED)' : 'SET_RELEASE_GATE(CLOSED)'}
              </p>
            )}
          </div>

          {/* Stage 5: Switch Verification & Camera Frames */}
          <div className="relative">
            <span className="absolute -left-8 top-1 w-4 h-4 rounded-full bg-emerald-500/20 border-2 border-emerald-400"></span>
            <div className="text-xs font-semibold text-slate-200">5. Switch Verification &amp; Camera Inspection</div>
            <p className="text-[11px] text-emerald-400 mt-0.5 font-mono">
              Switch: {event.verificationStatus} &bull; Disposition: {event.finalDisposition || event.decision || event.status}
            </p>
            {event.cameraResult && (
              <p className="text-[11px] text-cyan-300 mt-0.5 font-mono">
                Camera: {event.cameraResult.decision} ({event.cameraResult.image_quality}, conf: {event.cameraConfidence ?? '--'})
              </p>
            )}
            {event.frames && event.frames.length > 0 && (
              <div className="mt-1 space-y-0.5 text-[10px] font-mono text-slate-400">
                {event.frames.map((fr) => (
                  <div key={fr.frame_id} className="truncate">
                    {fr.frame_id} &bull; SHA-256: {fr.sha256}
                  </div>
                ))}
              </div>
            )}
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
        <div className="pt-3 border-t border-slate-800 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <button
              onClick={exportJson}
              className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 border-slate-700 text-xs font-semibold rounded-lg border flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Report JSON
            </button>
            <button
              onClick={exportPdf}
              className="px-3 py-1.5 bg-cyan-600 hover:bg-cyan-500 text-white border-cyan-500 text-xs font-semibold rounded-lg border flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Report PDF
            </button>
          </div>

          <button
            onClick={onClose}
            className="px-4 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 border-slate-700 text-xs font-semibold rounded-lg border transition-colors cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
