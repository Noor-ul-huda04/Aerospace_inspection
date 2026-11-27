import React from 'react';
import { HandlingMonitorEvent } from '../../context/AerospaceContext';
import { X, Download, Sparkles } from 'lucide-react';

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
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-xs">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl max-w-xl w-full p-6 shadow-2xl space-y-5 max-h-[90vh] overflow-y-auto text-slate-900 dark:text-slate-100">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
          <div>
            <div className="flex items-center gap-2">
              <span className="font-mono text-xs text-cyan-600 dark:text-sky-400 font-semibold">{event.id}</span>
              <span
                className={`text-[10px] px-2 py-0.5 rounded font-mono font-bold ${
                  event.riskLevel === 'CRITICAL'
                    ? 'bg-rose-100 text-rose-800 border border-rose-300 dark:bg-rose-950 dark:text-rose-300 dark:border-rose-800'
                    : event.riskLevel === 'MODERATE'
                    ? 'bg-amber-100 text-amber-800 border border-amber-300 dark:bg-amber-950 dark:text-amber-300 dark:border-amber-800'
                    : 'bg-emerald-100 text-emerald-800 border border-emerald-300 dark:bg-emerald-950 dark:text-emerald-300 dark:border-emerald-800'
                }`}
              >
                {event.riskLevel}
              </span>
            </div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
              Event Timeline
            </h2>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-slate-200 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Component & Sensor Context */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 p-3.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-xs">
          <div className="min-w-0">
            <span className="text-slate-500 dark:text-slate-400 text-[10px] uppercase font-semibold">Component</span>
            <div className="font-mono font-bold text-slate-900 dark:text-slate-200 truncate">{event.componentId}</div>
            <div className="font-mono text-[10px] text-slate-500 truncate">{event.windowId || '--'}</div>
          </div>
          <div className="min-w-0">
            <span className="text-slate-500 dark:text-slate-400 text-[10px] uppercase font-semibold">Model &amp; Source</span>
            <div className="font-mono text-slate-700 dark:text-slate-300 truncate">{event.modelVersion || 'unavailable'}</div>
            <div className="font-mono text-[10px] text-slate-500">
              {event.dataSource || '--'} &bull; {(event.dataAgeSec ?? 0).toFixed(2)}s
            </div>
          </div>
          <div className="min-w-0">
            <span className="text-slate-500 dark:text-slate-400 text-[10px] uppercase font-semibold">Peak Accel</span>
            <div className="font-mono font-bold text-rose-600 dark:text-rose-400 tabular-nums">{event.peakG.toFixed(2)} g</div>
            <div className="font-mono text-[10px] text-slate-500">
              Score: {event.score !== null && event.score !== undefined ? event.score.toFixed(3) : 'null'}
            </div>
          </div>
          <div className="min-w-0">
            <span className="text-slate-500 dark:text-slate-400 text-[10px] uppercase font-semibold">Peak Jerk</span>
            <div className="font-mono font-bold text-amber-600 dark:text-amber-400 tabular-nums">{event.peakJerk.toFixed(1)} g/s</div>
            <div className="font-mono text-[10px] text-slate-500">
              {event.latencyMs !== undefined ? `${event.latencyMs}ms` : ''}
            </div>
          </div>
        </div>

        {/* 6-Stage Timeline */}
        <div className="space-y-4 relative before:absolute before:left-3 before:top-2 before:bottom-2 before:w-0.5 before:bg-slate-200 dark:before:bg-slate-800 pl-8">
          <div className="relative">
            <span className="absolute -left-8 top-1 w-4 h-4 rounded-full bg-sky-100 dark:bg-sky-500/20 border-2 border-sky-500"></span>
            <div className="text-xs font-semibold text-slate-900 dark:text-slate-200">1. 400 Hz Event Window</div>
            <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5 font-mono">
              {event.windowId || event.id} &bull; {event.timestamp ? new Date(event.timestamp).toISOString() : '--'} &bull; {event.beaconMac || '--'} &bull; {event.durationMs.toFixed(0)} ms
            </p>
          </div>

          <div className="relative">
            <span className="absolute -left-8 top-1 w-4 h-4 rounded-full bg-indigo-100 dark:bg-indigo-500/20 border-2 border-indigo-500"></span>
            <div className="text-xs font-semibold text-slate-900 dark:text-slate-200">2. Classifier vs. Policy</div>
            <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5">
              Model: <strong className="text-slate-900 dark:text-slate-200">{event.classification}</strong> ({event.score !== null && event.score !== undefined ? event.score.toFixed(3) : 'null'}) &bull; Policy:{' '}
              <strong className="text-slate-900 dark:text-slate-200">
                {event.decision || (event.status === 'QUARANTINED' ? 'INSPECTION_REQUIRED' : 'ELIGIBLE_FOR_RELEASE')}
              </strong>
            </p>
          </div>

          <div className="relative">
            <span className="absolute -left-8 top-1 w-4 h-4 rounded-full bg-purple-100 dark:bg-purple-500/20 border-2 border-purple-500"></span>
            <div className="text-xs font-semibold text-purple-700 dark:text-purple-300 flex items-center gap-1">
              <Sparkles className="w-3.5 h-3.5 text-purple-500 dark:text-purple-400" />
              <span>3. Summary</span>
            </div>
            <div className="mt-1 p-2.5 bg-purple-50 dark:bg-purple-950/30 border border-purple-200 dark:border-purple-900/50 rounded text-xs text-purple-900 dark:text-purple-200 leading-relaxed font-sans">
              {event.aiExplanation || 'No summary recorded.'}
            </div>
          </div>

          <div className="relative">
            <span className="absolute -left-8 top-1 w-4 h-4 rounded-full bg-amber-100 dark:bg-amber-500/20 border-2 border-amber-500"></span>
            <div className="text-xs font-semibold text-slate-900 dark:text-slate-200">4. ESP32 Commands</div>
            {event.commands && event.commands.length > 0 ? (
              <div className="mt-1 space-y-1 text-[11px] font-mono text-slate-700 dark:text-slate-300">
                {event.commands.map((c) => (
                  <div key={c.command_id}>
                    {c.command_id}: {c.action} &rarr; <span className="text-emerald-600 dark:text-emerald-400">{c.feedback}</span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5 font-mono">
                {event.riskLevel === 'CRITICAL' ? 'OPEN_INSPECTION_TRAY & SET_RELEASE_GATE(CLOSED)' : 'SET_RELEASE_GATE(CLOSED)'}
              </p>
            )}
          </div>

          <div className="relative">
            <span className="absolute -left-8 top-1 w-4 h-4 rounded-full bg-emerald-100 dark:bg-emerald-500/20 border-2 border-emerald-500"></span>
            <div className="text-xs font-semibold text-slate-900 dark:text-slate-200">5. Switch &amp; Camera Verification</div>
            <p className="text-[11px] text-emerald-700 dark:text-emerald-400 mt-0.5 font-mono">
              Switch: {event.verificationStatus} &bull; Disposition: {event.finalDisposition || event.decision || event.status}
            </p>
            {event.cameraResult && (
              <p className="text-[11px] text-cyan-700 dark:text-cyan-300 mt-0.5 font-mono">
                Camera: {event.cameraResult.decision} ({event.cameraResult.image_quality}, {event.cameraConfidence ?? '--'})
              </p>
            )}
            {event.frames && event.frames.length > 0 && (
              <div className="mt-1 space-y-0.5 text-[10px] font-mono text-slate-500 dark:text-slate-400">
                {event.frames.map((fr) => (
                  <div key={fr.frame_id} className="truncate">
                    {fr.frame_id} &bull; {fr.sha256}
                  </div>
                ))}
              </div>
            )}
          </div>

          {event.clearedBy && (
            <div className="relative">
              <span className="absolute -left-8 top-1 w-4 h-4 rounded-full bg-sky-100 dark:bg-sky-500/20 border-2 border-sky-500"></span>
              <div className="text-xs font-semibold text-slate-900 dark:text-slate-200">6. Inspector Clearance</div>
              <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5 font-mono">
                {event.clearedBy}
              </p>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <button
              onClick={exportJson}
              className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 border-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700 dark:text-slate-200 dark:border-slate-700 text-xs font-semibold rounded-lg border flex items-center gap-1.5 transition-colors cursor-pointer"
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
            className="px-4 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 border-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700 dark:text-slate-200 dark:border-slate-700 text-xs font-semibold rounded-lg border transition-colors cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
