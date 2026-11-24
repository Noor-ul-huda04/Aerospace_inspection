import React from 'react';
import { useAerospace } from '../context/AerospaceContext';
import { INITIAL_INSPECTIONS } from '../data/aerospaceData';
import { Cpu, ShieldCheck, Camera, CheckCircle2, AlertTriangle, Radio, Eye } from 'lucide-react';

export const AiInspectionWorkspace: React.FC = () => {
  const { latestModelResult, latestPolicyDecision, activeWindowId, cameraStatus, latestCameraInspection } = useAerospace();

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 shadow-sm flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <Cpu className="w-6 h-6 text-sky-500 dark:text-sky-400" />
            <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100">AI Inspection &amp; Physical Intelligence Workspace</h1>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Real-time learned classifier outputs, high-rate accelerometer window evaluation, multi-spectral camera inspection, and deterministic policy decisions.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <span className="px-3 py-1 bg-sky-100 dark:bg-sky-950 text-sky-800 dark:text-sky-300 border border-sky-300 dark:border-sky-800 rounded-lg text-xs font-mono font-bold">
            Model: v2.4-learned-d2
          </span>
          <span className="px-3 py-1 bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800 rounded-lg text-xs font-mono font-bold">
            Status: READY
          </span>
        </div>
      </div>

      {/* Grid Overview */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Left: Latest Learned Classifier & Policy Decision */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 shadow-sm space-y-4">
          <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
            <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100 uppercase tracking-wider">
              Learned Classifier &amp; Policy Decision Chain
            </h2>
            <span className="text-xs font-mono text-slate-500">Window ID: {(activeWindowId || 'WIN-DEFAULT').slice(0, 16)}...</span>
          </div>

          <div className="grid grid-cols-2 gap-4 text-xs font-sans">
            <div className="p-4 bg-slate-50 dark:bg-slate-950/70 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2">
              <div className="text-[11px] font-mono uppercase text-slate-500">Learned Handling Class</div>
              <div className="text-base font-bold font-mono text-sky-600 dark:text-sky-400">
                {latestModelResult?.classification || 'NORMAL_HANDLING'}
              </div>
              <div className="text-[11px] text-slate-500">
                Score: {latestModelResult?.score !== null && latestModelResult?.score !== undefined ? latestModelResult.score.toFixed(3) : 'null (Baseline)'}
              </div>
            </div>

            <div className="p-4 bg-slate-50 dark:bg-slate-950/70 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2">
              <div className="text-[11px] font-mono uppercase text-slate-500">Deterministic Policy Action</div>
              <div className="text-base font-bold font-mono text-emerald-600 dark:text-emerald-400">
                {latestPolicyDecision?.decision || 'ALLOW_NORMAL'}
              </div>
              <div className="text-[11px] text-slate-500">
                Reason: {latestPolicyDecision?.reason || 'Nominal handling envelope verified.'}
              </div>
            </div>
          </div>

          <div className="p-3 bg-slate-50 dark:bg-slate-950/60 rounded-xl border border-slate-200 dark:border-slate-800 text-[11px] font-mono text-slate-600 dark:text-slate-400 space-y-1">
            <div className="font-bold text-slate-700 dark:text-slate-300">Safety &amp; Airworthiness Notice:</div>
            <div>Acceleration indicates &ldquo;inspection required&rdquo;, never proof of damage or airworthiness. AI/Gemini never sends actuator commands.</div>
          </div>
        </div>

        {/* Right: Camera Inspection & 3 Hashed Frames */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 shadow-sm space-y-4">
          <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
            <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100 uppercase tracking-wider flex items-center gap-2">
              <Camera className="w-4 h-4 text-sky-500" /> Automated Camera Inspection &amp; SHA-256 Hashes
            </h2>
            <span
              className={`text-xs font-mono font-bold px-2 py-0.5 rounded ${
                latestCameraInspection?.decision === 'PASS'
                  ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                  : 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300'
              }`}
            >
              {latestCameraInspection?.decision || 'PENDING'} ({latestCameraInspection?.image_quality || 'GOOD'})
            </span>
          </div>

          <div className="space-y-3">
            <div className="grid grid-cols-3 gap-2">
              {latestCameraInspection?.frames && latestCameraInspection.frames.map((fr, idx) => (
                <div key={fr.frame_id || idx} className="rounded-lg bg-slate-950 border border-slate-800 p-2 text-center space-y-1">
                  <div className="aspect-video bg-slate-900 rounded overflow-hidden flex items-center justify-center">
                    <img src={fr.image_data_url || 'https://images.unsplash.com/photo-1581092160607-ee22621dd758?w=400'} alt={`Frame ${idx}`} className="w-full h-full object-cover opacity-90" />
                  </div>
                  <div className="text-[10px] font-mono text-slate-400 truncate">{fr.frame_id}</div>
                  <div className="text-[9px] font-mono text-sky-400 truncate" title={fr.sha256}>
                    {fr.sha256.slice(0, 12)}...
                  </div>
                </div>
              ))}
            </div>

            <div className="p-3 bg-slate-50 dark:bg-slate-950/60 rounded-xl border border-slate-200 dark:border-slate-800 text-xs font-mono">
              Confidence: <strong>{(latestCameraInspection?.confidence ?? 0).toFixed(2)}</strong> &bull; Auto-Released:{' '}
              {latestCameraInspection?.auto_released ? 'YES' : 'NO'}
            </div>
          </div>
        </div>
      </div>

      {/* Historical Inspections Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 shadow-sm space-y-4">
        <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100 uppercase tracking-wider">
          Recent Certified Inspection Records &amp; Findings
        </h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 dark:bg-slate-950/80 border-b border-slate-200 dark:border-slate-800 font-mono text-slate-500 uppercase tracking-wider">
                <th className="py-2.5 px-3">Inspection ID</th>
                <th className="py-2.5 px-3">Component / Serial</th>
                <th className="py-2.5 px-3">Type</th>
                <th className="py-2.5 px-3">AI Result</th>
                <th className="py-2.5 px-3">Inspector Sign-off</th>
                <th className="py-2.5 px-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800 font-sans">
              {INITIAL_INSPECTIONS.map((insp) => (
                <tr key={insp.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40 transition">
                  <td className="py-2.5 px-3 font-mono font-bold text-sky-600 dark:text-sky-400">{insp.id}</td>
                  <td className="py-2.5 px-3 font-mono">
                    <div>{insp.componentId}</div>
                    <div className="text-[10px] text-slate-500">{insp.serialNumber}</div>
                  </td>
                  <td className="py-2.5 px-3">{insp.type}</td>
                  <td className="py-2.5 px-3 font-mono">{insp.aiResult}</td>
                  <td className="py-2.5 px-3">{insp.inspector}</td>
                  <td className="py-2.5 px-3">
                    <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                      {insp.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
