import React, { useState } from 'react';
import { useAerospace } from '../context/AerospaceContext';
import { FaultInjectionItem } from '../types/d2Handling';
import {
  ShieldAlert,
  Play,
  CheckCircle2,
  XCircle,
  Clock,
  RefreshCw,
} from 'lucide-react';

const FAULT_CATALOG: Array<{ id: string; name: string; expected: string }> = [
  {
    id: 'sensor_disconnect',
    name: '1. Sensor disconnect / stale telemetry lock',
    expected: 'Release blocked with STALE fault message; gate closed',
  },
  {
    id: 'frozen_sequence_counter',
    name: '2. Frozen sequence counter',
    expected: 'duplicate_packets >= 4 detected and logged',
  },
  {
    id: 'stale_old_packet',
    name: '3. Stale / old packet (> 5.0 s)',
    expected: 'is_stale=True and packet_age_ms > 5000',
  },
  {
    id: 'duplicate_command_id',
    name: '4. Duplicate command_id idempotency',
    expected: 'Second command returns idempotent_replay=True without re-actuating',
  },
  {
    id: 'expired_command',
    name: '5. Expired command rejection',
    expected: 'command_status=EXPIRED, success=False',
  },
  {
    id: 'missing_limit_switch_feedback',
    name: '6. Missing limit-switch feedback timeout',
    expected: 'ACCEPTED -> TIMEOUT fault, release_blocked_by_timeout=True',
  },
  {
    id: 'camera_offline',
    name: '7. Camera offline fault',
    expected: 'status=FAULT, auto_released=False, gate=CLOSED_LOCKED',
  },
  {
    id: 'poor_image',
    name: '8. POOR image quality with 2 retries',
    expected: 'image_quality=POOR, retries_used=2, auto_released=False',
  },
  {
    id: 'uncertain_camera_result',
    name: '9. UNCERTAIN camera result / low confidence',
    expected: 'decision=UNCERTAIN, auto_released=False, exception raised',
  },
  {
    id: 'estop_active',
    name: '10. E-Stop active & mandatory new session reset',
    expected: 'Gate blocked while active and after HW reset until new session reset',
  },
  {
    id: 'controller_heartbeat_loss',
    name: '11. Controller heartbeat loss (> 5.0 s)',
    expected: 'Release blocked due to stale heartbeat',
  },
  {
    id: 'restart_while_latched',
    name: '12. Station restart while latched',
    expected: 'Latch persists across restart, gate stays CLOSED_LOCKED',
  },
];

export const FaultInjectionView: React.FC = () => {
  const { operatingMode, faultInjectionReport, runFaultInjection } = useAerospace();
  const [runningAll, setRunningAll] = useState(false);
  const [runningSingleId, setRunningSingleId] = useState<string | null>(null);
  const [singleResults, setSingleResults] = useState<Record<string, FaultInjectionItem>>({});
  const isLiveMode = operatingMode === 'live';

  const handleRunAll = async () => {
    setRunningAll(true);
    try {
      const report = await runFaultInjection();
      if (report?.results) {
        const nextMap: Record<string, FaultInjectionItem> = {};
        report.results.forEach((item) => {
          nextMap[item.id] = item;
        });
        setSingleResults(nextMap);
      }
    } finally {
      setRunningAll(false);
    }
  };

  const handleRunSingle = async (faultId: string) => {
    setRunningSingleId(faultId);
    try {
      const report = await runFaultInjection(faultId);
      if (report?.results?.[0]) {
        const item = report.results[0];
        setSingleResults((prev) => ({ ...prev, [item.id]: item }));
      }
    } finally {
      setRunningSingleId(null);
    }
  };

  const mergedRows = FAULT_CATALOG.map((cat) => {
    const fromSingle = singleResults[cat.id];
    const fromFull = faultInjectionReport?.results?.find((r) => r.id === cat.id);
    const active = fromSingle || fromFull;
    return {
      ...cat,
      actual: active?.actual ?? null,
      passed: active?.passed ?? null,
      duration_ms: active?.duration_ms ?? null,
    };
  });

  const executedCount = mergedRows.filter((r) => r.passed !== null).length;
  const passedCount = mergedRows.filter((r) => r.passed === true).length;

  return (
    <div className="space-y-6 max-w-6xl mx-auto pb-12 font-sans">
      {/* Header Banner */}
      <div className="bg-white dark:bg-[#0c1322] border border-slate-200 dark:border-slate-800 rounded-xl p-5 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-2">
          <ShieldAlert className="w-5 h-5 text-rose-500" />
          <h1 className="text-base font-bold text-slate-900 dark:text-white">
            Fault-Injection Verification (12 Checks)
          </h1>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          {executedCount > 0 && (
            <span
              className={`px-3 py-1.5 rounded-lg text-xs font-mono font-bold border ${
                passedCount === executedCount
                  ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-300 dark:border-emerald-800'
                  : 'bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border-rose-300 dark:border-rose-800'
              }`}
            >
              {passedCount} / {executedCount} PASSED
            </span>
          )}

          <button
            onClick={handleRunAll}
            disabled={runningAll || isLiveMode}
            className="px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold flex items-center gap-2 transition cursor-pointer shadow-sm disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {runningAll ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4 fill-current" />}
            <span>{runningAll ? 'Running...' : 'Run All 12 Tests'}</span>
          </button>
        </div>
      </div>

      {isLiveMode && (
        <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 text-xs font-mono text-amber-900 dark:text-amber-200">
          Simulation and synthetic fault-injection tests are disabled in Live Mode.
        </div>
      )}

      {/* Results Table */}
      <div className="bg-white dark:bg-[#0c1322] border border-slate-200 dark:border-slate-800 rounded-xl shadow-sm overflow-hidden">
        <div className="px-5 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
            Verification Matrix
          </span>
          {faultInjectionReport && (
            <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
              Last Run: {faultInjectionReport.timestamp_utc} &bull; Total Latency: {faultInjectionReport.total_duration_ms}ms
            </span>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 text-[11px] text-slate-500 dark:text-slate-400 uppercase tracking-wider font-semibold">
                <th className="py-3 px-4">Fault Scenario</th>
                <th className="py-3 px-4">Expected Outcome</th>
                <th className="py-3 px-4">Actual Outcome</th>
                <th className="py-3 px-4 text-right">Duration</th>
                <th className="py-3 px-4 text-center">Status</th>
                <th className="py-3 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
              {mergedRows.map((row) => (
                <tr key={row.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-900/40 transition-colors">
                  <td className="py-3 px-4 font-semibold text-slate-900 dark:text-slate-100">
                    <div>{row.name}</div>
                    <div className="text-[10px] font-mono text-slate-500">{row.id}</div>
                  </td>
                  <td className="py-3 px-4 text-slate-600 dark:text-slate-300 font-mono text-[11px]">
                    {row.expected}
                  </td>
                  <td className="py-3 px-4 font-mono text-[11px] text-slate-800 dark:text-slate-200">
                    {row.actual ?? <span className="text-slate-400 italic font-sans">Not run yet</span>}
                  </td>
                  <td className="py-3 px-4 text-right font-mono text-slate-500 dark:text-slate-400 whitespace-nowrap">
                    {row.duration_ms !== null ? `${row.duration_ms.toFixed(1)} ms` : '--'}
                  </td>
                  <td className="py-3 px-4 text-center">
                    {row.passed === true ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800 font-mono font-bold text-[10px]">
                        <CheckCircle2 className="w-3 h-3" /> PASS
                      </span>
                    ) : row.passed === false ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-rose-100 dark:bg-rose-950 text-rose-800 dark:text-rose-300 border border-rose-300 dark:border-rose-800 font-mono font-bold text-[10px]">
                        <XCircle className="w-3 h-3" /> FAIL
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 font-mono text-[10px]">
                        <Clock className="w-3 h-3" /> PENDING
                      </span>
                    )}
                  </td>
                  <td className="py-3 px-4 text-right">
                    <button
                      onClick={() => handleRunSingle(row.id)}
                      disabled={isLiveMode || runningAll || runningSingleId === row.id}
                      className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200 font-mono text-[11px] font-semibold cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      {runningSingleId === row.id ? 'Running...' : 'Run Test'}
                    </button>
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
