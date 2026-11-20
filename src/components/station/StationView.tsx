import React, { useState } from 'react';
import { useAerospace } from '../../context/AerospaceContext';
import { StationStatusBanner } from './StationStatusBanner';
import { LiveGForceTelemetryChart } from './LiveGForceTelemetryChart';
import { ActuatorVerificationPanel } from './ActuatorVerificationPanel';
import { StationControls } from './StationControls';
import { BeaconHealthPanel } from './BeaconHealthPanel';
import { InspectorClearanceModal } from './InspectorClearanceModal';
import { CalibrationModal } from './CalibrationModal';
import { CollectionPrompt } from '../../types/d2Handling';
import {
  WifiOff,
  RefreshCw,
  Sliders,
  Cpu,
  ShieldCheck,
  PlayCircle,
  AlertTriangle,
  Camera,
  Database,
  Play,
  CheckCircle2,
  XCircle,
} from 'lucide-react';

export const StationView: React.FC = () => {
  const {
    operatingMode,
    isLiveConnected,
    liveConnectionDetails,
    retryLiveConnection,
    setOperatingMode,
    latestModelResult,
    latestPolicyDecision,
    activeWindowId,
    dataAgeSec,
    dataSource,
    replayWindows,
    isReplayActive,
    activeReplayMeta,
    runReplayWindow,
    automationMode,
    cameraStatus,
    latestCameraInspection,
    captureCameraReference,
    runCameraInspection,
    collectionRuns,
    recordCollectionWindow,
    retrainFromCollections,
    scriptedCycleReport,
    runScriptedCycle,
    servoTrayState,
  } = useAerospace();

  const [showClearanceModal, setShowClearanceModal] = useState(false);
  const [showCalibrationModal, setShowCalibrationModal] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const [replayingId, setReplayingId] = useState<string | null>(null);
  const [recordingPrompt, setRecordingPrompt] = useState<CollectionPrompt | null>(null);
  const [retraining, setRetraining] = useState(false);
  const [retrainResult, setRetrainResult] = useState<any>(null);
  const [colOperator, setColOperator] = useState('OP-D2-01');
  const [colSession, setColSession] = useState(`SESS-${new Date().toISOString().slice(0, 10)}`);
  const [colOrientation, setColOrientation] = useState('0-deg-nominal');
  const [inspectingCamera, setInspectingCamera] = useState(false);
  const [runningCycles, setRunningCycles] = useState<number | null>(null);

  const handleRetry = async () => {
    setRetrying(true);
    try {
      await retryLiveConnection();
    } finally {
      setRetrying(false);
    }
  };

  const handleReplay = async (winId: string) => {
    setReplayingId(winId);
    try {
      await runReplayWindow(winId);
    } finally {
      setReplayingId(null);
    }
  };

  const handleRecordPrompt = async (prompt: CollectionPrompt) => {
    setRecordingPrompt(prompt);
    try {
      await recordCollectionWindow(prompt, {
        operator: colOperator,
        session: colSession,
        orientation: colOrientation,
      });
    } finally {
      setRecordingPrompt(null);
    }
  };

  const handleRetrain = async () => {
    setRetraining(true);
    try {
      const out = await retrainFromCollections();
      setRetrainResult(out);
    } finally {
      setRetraining(false);
    }
  };

  const handleCameraInspect = async () => {
    setInspectingCamera(true);
    try {
      await runCameraInspection();
    } finally {
      setInspectingCamera(false);
    }
  };

  const handleRunCycles = async (count: 1 | 10) => {
    setRunningCycles(count);
    try {
      await runScriptedCycle(count);
    } finally {
      setRunningCycles(null);
    }
  };

  // Strict Live Mode Isolation: when no real API/hardware is connected, keep the dashboard empty and show a clear message
  if (operatingMode === 'live' && !isLiveConnected) {
    return (
      <div className="space-y-6 pb-12 max-w-4xl mx-auto">
        <div className="bg-white dark:bg-[#0d1629] border-2 border-rose-300 dark:border-rose-800/80 rounded-2xl p-8 shadow-sm text-center space-y-5">
          <div className="w-14 h-14 rounded-2xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 flex items-center justify-center mx-auto text-rose-600 dark:text-rose-400">
            <WifiOff className="w-7 h-7" />
          </div>

          <div className="space-y-2 max-w-xl mx-auto">
            <span className="inline-block px-3 py-1 rounded-full text-[11px] font-bold uppercase tracking-wider bg-rose-100 dark:bg-rose-950 text-rose-800 dark:text-rose-300 border border-rose-300 dark:border-rose-800">
              Live Mode &bull; Disconnected
            </span>
            <h2 className="text-xl font-bold text-slate-900 dark:text-white">
              No Live Data Source Currently Connected
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              Live Mode displays only genuine real-time telemetry received from connected hardware or backend APIs. No simulated or sample data is shown here.
            </p>
            {liveConnectionDetails.error && (
              <div className="mt-3 p-3 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs font-mono text-rose-700 dark:text-rose-300">
                Connection Status: {liveConnectionDetails.error}
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 max-w-2xl mx-auto text-left text-xs">
            <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800">
              <div className="text-slate-500 uppercase text-[10px] font-bold">BLE Gateway API</div>
              <div className="font-mono font-bold text-rose-600 dark:text-rose-400 mt-1">Disconnected</div>
            </div>
            <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800">
              <div className="text-slate-500 uppercase text-[10px] font-bold">ESP32 Controller</div>
              <div className="font-mono font-bold text-rose-600 dark:text-rose-400 mt-1">Not Connected</div>
            </div>
            <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800">
              <div className="text-slate-500 uppercase text-[10px] font-bold">PostgreSQL Backend</div>
              <div
                className={`font-mono font-bold mt-1 ${
                  liveConnectionDetails.databaseConnected
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-rose-600 dark:text-rose-400'
                }`}
              >
                {liveConnectionDetails.databaseConnected ? 'Online' : 'Offline'}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <button
              onClick={handleRetry}
              disabled={retrying}
              className="px-4 py-2 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-bold flex items-center gap-2 transition cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-4 h-4 ${retrying ? 'animate-spin' : ''}`} />
              <span>{retrying ? 'Checking Live APIs...' : 'Retry Live Connection'}</span>
            </button>
            <button
              onClick={() => setOperatingMode('demo')}
              className="px-4 py-2 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold flex items-center gap-2 transition cursor-pointer"
            >
              <Sliders className="w-4 h-4" />
              <span>Switch to Demo Mode</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  const previewFrame = cameraStatus?.latest_preview_frame;
  const activeSourceLabel = latestModelResult?.data_source || dataSource;

  return (
    <div className="space-y-5 pb-10">
      {/* Visible REPLAY Banner (never presented as live physical demo) */}
      {isReplayActive && (
        <div
          role="status"
          className="px-4 py-2.5 rounded-xl bg-amber-100 dark:bg-amber-950/70 border-2 border-amber-400 dark:border-amber-700 text-amber-900 dark:text-amber-200 flex flex-wrap items-center justify-between gap-2 text-xs font-semibold"
        >
          <div className="flex items-center gap-2">
            <span className="px-2 py-0.5 rounded bg-amber-600 text-white font-mono text-[11px] font-bold tracking-wider">
              REPLAY
            </span>
            <span>
              REPLAY DATA ACTIVE &mdash; Recorded 400 Hz window ({activeReplayMeta?.window_id || activeWindowId || 'REPLAY'}), not a live physical demonstration.
            </span>
          </div>
          {activeReplayMeta?.label && (
            <span className="font-mono text-[11px] text-amber-800 dark:text-amber-300">
              Scenario: {activeReplayMeta.label}
            </span>
          )}
        </div>
      )}

      {/* Master Status Banner */}
      <StationStatusBanner onOpenClearanceModal={() => setShowClearanceModal(true)} />

      {/* PANEL 3: Decision (Model Result vs. Policy Decision clearly separated) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Model Result Card */}
        <div className="lg:col-span-5 bg-white dark:bg-[#0d1629] border border-slate-200 dark:border-slate-800 rounded-xl p-4 shadow-sm space-y-2.5">
          <div className="flex items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-2">
            <div className="flex items-center gap-2">
              <Cpu className="w-4 h-4 text-cyan-500" />
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-900 dark:text-slate-100">
                Panel 3A &bull; Model Result (Classifier)
              </h3>
            </div>
            <div className="flex items-center gap-1.5">
              <span
                className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded border ${
                  activeSourceLabel === 'LIVE'
                    ? 'bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 border-emerald-300 dark:border-emerald-800'
                    : activeSourceLabel === 'REPLAY'
                    ? 'bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300 border-amber-300 dark:border-amber-800'
                    : 'bg-sky-100 dark:bg-sky-950 text-sky-800 dark:text-sky-300 border-sky-300 dark:border-sky-800'
                }`}
              >
                {activeSourceLabel}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5 text-xs">
            <div>
              <div className="text-[10px] uppercase text-slate-500 font-semibold">Classification</div>
              <div className="font-mono font-bold text-slate-900 dark:text-slate-100 mt-0.5">
                {latestModelResult?.classification || 'AWAITING_400HZ_WINDOW'}
              </div>
            </div>
            <div>
              <div className="text-[10px] uppercase text-slate-500 font-semibold">Uncalibrated Score</div>
              <div className="font-mono font-bold text-cyan-600 dark:text-cyan-400 mt-0.5">
                {latestModelResult?.score !== null && latestModelResult?.score !== undefined
                  ? `${latestModelResult.score.toFixed(3)} (uncalibrated score)`
                  : 'null (Unavailable)'}
              </div>
            </div>
            <div>
              <div className="text-[10px] uppercase text-slate-500 font-semibold">Model Version &amp; Mode</div>
              <div className="font-mono text-[11px] text-slate-700 dark:text-slate-300 mt-0.5">
                {latestModelResult?.model_version || 'unavailable'} &bull; {latestModelResult?.model_status || automationMode}
              </div>
            </div>
            <div>
              <div className="text-[10px] uppercase text-slate-500 font-semibold">Window ID &amp; Data Age</div>
              <div className="font-mono text-[11px] text-slate-700 dark:text-slate-300 mt-0.5">
                {latestModelResult?.window_id || activeWindowId || '--'} &bull; {(latestModelResult?.data_age_sec ?? dataAgeSec).toFixed(2)}s
              </div>
            </div>
          </div>

          {latestModelResult?.baseline_label && (
            <div className="text-[11px] font-mono text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 rounded px-2.5 py-1">
              Mode Note: {latestModelResult.baseline_label}
            </div>
          )}
        </div>

        {/* Policy Decision Card */}
        <div className="lg:col-span-7 bg-white dark:bg-[#0d1629] border border-slate-200 dark:border-slate-800 rounded-xl p-4 shadow-sm space-y-2.5">
          <div className="flex items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-2">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-indigo-500" />
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-900 dark:text-slate-100">
                Panel 3B &bull; Policy Decision (Deterministic Hierarchy a &rarr; d)
              </h3>
            </div>
            <span
              className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded border ${
                latestPolicyDecision?.latch_state === 'LATCHED'
                  ? 'bg-rose-100 dark:bg-rose-950 text-rose-700 dark:text-rose-300 border-rose-300 dark:border-rose-800'
                  : 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
              }`}
            >
              Latch: {latestPolicyDecision?.latch_state || 'NONE'}
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
            <div>
              <div className="text-[10px] uppercase text-slate-500 font-semibold">Allowed Decision</div>
              <div className="font-mono font-bold text-slate-900 dark:text-slate-100 mt-0.5">
                {latestPolicyDecision?.decision || 'AWAITING_CLASSIFICATION'}
              </div>
            </div>
            <div>
              <div className="text-[10px] uppercase text-slate-500 font-semibold">Tray Action</div>
              <div className="font-mono text-[11px] text-slate-700 dark:text-slate-300 mt-0.5">
                {latestPolicyDecision?.tray_action || 'CLOSE_INSPECTION_TRAY'}
              </div>
            </div>
            <div>
              <div className="text-[10px] uppercase text-slate-500 font-semibold">Gate Action</div>
              <div className="font-mono text-[11px] text-slate-700 dark:text-slate-300 mt-0.5">
                {latestPolicyDecision?.release_gate_action || 'CLOSED_BLOCKED'}
              </div>
            </div>
            <div>
              <div className="text-[10px] uppercase text-slate-500 font-semibold">Limits Override</div>
              <div className="font-mono text-[11px] text-slate-700 dark:text-slate-300 mt-0.5">
                {latestPolicyDecision?.deterministic_override ? 'ACTIVE (2.5g / 12g/s / 45°)' : 'Standard Policy'}
              </div>
            </div>
          </div>

          {/* Demo Replay Triggers (400 Hz Event Windows) */}
          {operatingMode === 'demo' && replayWindows.length > 0 && (
            <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 flex items-center gap-1">
                <PlayCircle className="w-3.5 h-3.5 text-amber-500" />
                400 Hz REPLAY Windows:
              </span>
              {(['NORMAL_HANDLING', 'IMPACT', 'REPEATED_ROUGH_HANDLING']
                .map((cls) => replayWindows.find((w) => (w.true_label || w.label) === cls))
                .filter((w): w is NonNullable<typeof w> => Boolean(w))
                .concat(
                  replayWindows.every((w) => !w.true_label && !w.label) ? replayWindows.slice(0, 3) : []
                )
              ).map((rw, idx) => {
                const winKey = rw.window_id || rw.sequence_id || rw.event_id || `replay-${idx}`;
                return (
                  <button
                    key={winKey}
                    onClick={() => handleReplay(winKey)}
                    disabled={replayingId === winKey}
                    className="px-2.5 py-1 rounded bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/50 dark:hover:bg-amber-900/60 border border-amber-300 dark:border-amber-800 text-amber-900 dark:text-amber-200 text-[11px] font-mono font-semibold cursor-pointer disabled:opacity-50"
                  >
                    {replayingId === winKey ? 'Running...' : `REPLAY: ${rw.label || rw.true_label || winKey}`}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* C6 Inspection & Safety Notice */}
      <div className="px-3.5 py-2 rounded-lg bg-slate-100 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 text-[11px] text-slate-600 dark:text-slate-400 flex items-center gap-2">
        <AlertTriangle className="w-3.5 h-3.5 text-amber-500 shrink-0" />
        <span>
          Unusual handling indicates &quot;inspection required&quot; only &mdash; never proof of damage or airworthiness. Demonstration design, not a certified aerospace inspection or safety system.
        </span>
      </div>

      {/* 4-Panel Operational Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Column (7 cols): Panel 2 Live Measurements, Collection Mode, Controls & D3 Automation */}
        <div className="lg:col-span-7 space-y-6">
          {/* PANEL 2: Live Measurements */}
          <LiveGForceTelemetryChart />

          {/* Part A4: Real-Run Collection Mode & One-Command Retrain */}
          {operatingMode === 'demo' && (
            <div className="bg-white dark:bg-[#0d1629] border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 shadow-sm space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-2.5">
                <div className="flex items-center gap-2">
                  <Database className="w-4 h-4 text-sky-500" />
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-900 dark:text-slate-100">
                    Panel 2B &bull; 400 Hz Collection Mode &amp; Retrain ({collectionRuns.length} saved runs)
                  </h3>
                </div>
                <button
                  onClick={handleRetrain}
                  disabled={retraining || collectionRuns.length === 0}
                  className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-[11px] font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${retraining ? 'animate-spin' : ''}`} />
                  <span>{retraining ? 'Retraining...' : 'Retrain Model'}</span>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                <div>
                  <label className="block text-[10px] uppercase font-bold text-slate-500 mb-1">Operator</label>
                  <input
                    type="text"
                    value={colOperator}
                    onChange={(e) => setColOperator(e.target.value)}
                    className="w-full px-2.5 py-1 rounded bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 font-mono text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[10px] uppercase font-bold text-slate-500 mb-1">Session ID</label>
                  <input
                    type="text"
                    value={colSession}
                    onChange={(e) => setColSession(e.target.value)}
                    className="w-full px-2.5 py-1 rounded bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 font-mono text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[10px] uppercase font-bold text-slate-500 mb-1">Orientation</label>
                  <input
                    type="text"
                    value={colOrientation}
                    onChange={(e) => setColOrientation(e.target.value)}
                    className="w-full px-2.5 py-1 rounded bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 font-mono text-xs"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {(['normal carry', 'padded jolt', 'rough handling'] as CollectionPrompt[]).map((prompt) => (
                  <button
                    key={prompt}
                    onClick={() => handleRecordPrompt(prompt)}
                    disabled={recordingPrompt !== null}
                    className="px-3 py-1.5 rounded-lg border border-sky-300 dark:border-sky-800 bg-sky-50 hover:bg-sky-100 dark:bg-sky-950/40 dark:hover:bg-sky-900/60 text-sky-900 dark:text-sky-200 text-xs font-mono font-semibold cursor-pointer disabled:opacity-50"
                  >
                    {recordingPrompt === prompt ? 'Recording...' : `Record: "${prompt}"`}
                  </button>
                ))}
              </div>

              {retrainResult && (
                <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-[11px] font-mono text-slate-700 dark:text-slate-300">
                  Retrain: <strong>{retrainResult.status}</strong> &bull; Version: {retrainResult.model_version} &bull; Mode: {retrainResult.recommended_automation_mode} &bull; Runs: {retrainResult.runs_count} ({retrainResult.sessions_count} sessions)
                </div>
              )}
            </div>
          )}

          {/* Station Controls */}
          <StationControls
            onOpenClearanceModal={() => setShowClearanceModal(true)}
            onOpenCalibrationModal={() => setShowCalibrationModal(true)}
          />

          {/* Part D3: Scripted Cycle & 10-Cycle Automated Demonstration */}
          {operatingMode === 'demo' && (
            <div className="bg-white dark:bg-[#0d1629] border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 shadow-sm space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-2.5">
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-900 dark:text-slate-100">
                    Automated End-to-End Cycle Verification (Part D3)
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Runs normal &rarr; flagged event &rarr; tray verified &rarr; camera inspection &rarr; pass/hold &rarr; reset.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => handleRunCycles(1)}
                    disabled={runningCycles !== null}
                    className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <Play className="w-3.5 h-3.5" />
                    <span>{runningCycles === 1 ? 'Running...' : 'Run scripted cycle'}</span>
                  </button>
                  <button
                    onClick={() => handleRunCycles(10)}
                    disabled={runningCycles !== null}
                    className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${runningCycles === 10 ? 'animate-spin' : ''}`} />
                    <span>{runningCycles === 10 ? 'Running 10...' : 'Run 10-Cycle Run'}</span>
                  </button>
                </div>
              </div>

              {scriptedCycleReport && (
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-mono">
                    <span className={scriptedCycleReport.all_passed ? 'text-emerald-600 dark:text-emerald-400 font-bold' : 'text-rose-600 dark:text-rose-400 font-bold'}>
                      {scriptedCycleReport.passed_cycles} / {scriptedCycleReport.total_cycles} CYCLES PASSED
                    </span>
                    <span className="text-slate-500">Total duration: {scriptedCycleReport.total_duration_ms}ms</span>
                  </div>
                  <div className="max-h-44 overflow-y-auto border border-slate-200 dark:border-slate-800 rounded-lg">
                    <table className="w-full text-left text-[11px] font-mono">
                      <thead>
                        <tr className="bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 text-slate-500">
                          <th className="py-1.5 px-2.5">#</th>
                          <th className="py-1.5 px-2.5">Camera</th>
                          <th className="py-1.5 px-2.5">Disposition</th>
                          <th className="py-1.5 px-2.5 text-right">Time</th>
                          <th className="py-1.5 px-2.5 text-center">Result</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                        {scriptedCycleReport.cycles.map((c) => (
                          <tr key={c.cycle}>
                            <td className="py-1.5 px-2.5 font-bold">{c.cycle}</td>
                            <td className="py-1.5 px-2.5">{c.camera_decision}</td>
                            <td className="py-1.5 px-2.5">{c.actual_disposition}</td>
                            <td className="py-1.5 px-2.5 text-right">{c.duration_ms}ms</td>
                            <td className="py-1.5 px-2.5 text-center">
                              {c.passed ? (
                                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 inline" />
                              ) : (
                                <XCircle className="w-3.5 h-3.5 text-rose-500 inline" />
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Right Column (5 cols): Panel 4 Action + Live Camera Preview + Panel 1 Identity */}
        <div className="lg:col-span-5 space-y-6">
          {/* PANEL 4A: Live Camera Inspection Preview & C5 Auto-Release */}
          <div className="bg-white dark:bg-[#0d1629] border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 shadow-sm space-y-3">
            <div className="flex items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-2.5">
              <div className="flex items-center gap-2">
                <Camera className="w-4 h-4 text-cyan-500" />
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-900 dark:text-slate-100">
                  Panel 4A &bull; Camera Inspection Preview
                </h3>
              </div>
              <span
                className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded border ${
                  cameraStatus?.source_type === 'LIVE'
                    ? 'bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 border-emerald-300 dark:border-emerald-800'
                    : 'bg-sky-100 dark:bg-sky-950 text-sky-800 dark:text-sky-300 border-sky-300 dark:border-sky-800'
                }`}
              >
                {cameraStatus?.source_type || 'SIMULATED'} ({cameraStatus?.source || 'SIMULATED'})
              </span>
            </div>

            <div className="relative rounded-lg overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-950 aspect-video flex items-center justify-center">
              {previewFrame?.image_data_url ? (
                <img
                  src={previewFrame.image_data_url}
                  alt="D2 Inspection Camera Feed"
                  className="w-full h-full object-contain"
                />
              ) : (
                <div className="text-xs font-mono text-slate-400">Camera frame awaiting capture...</div>
              )}
              <div className="absolute bottom-1.5 left-2 right-2 flex items-center justify-between text-[10px] font-mono bg-slate-950/80 text-slate-200 px-2 py-1 rounded">
                <span>UTC: {previewFrame?.captured_at_utc || cameraStatus?.timestamp_utc || '--'}</span>
                <span>Tray: {servoTrayState}</span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={captureCameraReference}
                className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-200 cursor-pointer"
              >
                Capture Reference Frame
              </button>
              <button
                onClick={handleCameraInspect}
                disabled={inspectingCamera}
                className="px-3 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                {inspectingCamera ? 'Capturing 3 Frames...' : 'Run 3-Frame Auto-Inspection'}
              </button>
            </div>

            {cameraStatus?.reference_frame && (
              <div className="text-[10px] font-mono text-slate-500 dark:text-slate-400 truncate">
                Ref SHA-256: {cameraStatus.reference_frame.sha256}
              </div>
            )}

            {latestCameraInspection && (
              <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-1.5 text-xs">
                <div className="flex items-center justify-between font-mono font-bold">
                  <span>
                    Camera: {latestCameraInspection.decision} ({latestCameraInspection.image_quality})
                  </span>
                  <span className="text-cyan-600 dark:text-cyan-400">
                    conf: {(latestCameraInspection.confidence ?? 0).toFixed(2)}
                  </span>
                </div>
                {latestCameraInspection.auto_released ? (
                  <div className="p-2 rounded bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-300 dark:border-emerald-800 text-[11px] font-mono text-emerald-800 dark:text-emerald-300">
                    {latestCameraInspection.auto_release_log_message}
                  </div>
                ) : (
                  latestCameraInspection.blocking_reasons &&
                  latestCameraInspection.blocking_reasons.length > 0 && (
                    <div className="p-2 rounded bg-rose-50 dark:bg-rose-950/60 border border-rose-300 dark:border-rose-800 text-[11px] font-mono text-rose-800 dark:text-rose-300">
                      HOLD: {latestCameraInspection.blocking_reasons[0]}
                    </div>
                  )
                )}
                {latestCameraInspection.frames && latestCameraInspection.frames.length > 0 && (
                  <div className="space-y-0.5 text-[10px] font-mono text-slate-500">
                    {latestCameraInspection.frames.map((fr) => (
                      <div key={fr.frame_id} className="truncate">
                        {fr.frame_id} &bull; {fr.sha256.slice(0, 16)}...
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* PANEL 4B: Actuator Verification & Measured Switch Result */}
          <ActuatorVerificationPanel />

          {/* PANEL 1: Identity & Single Active Beacon */}
          <BeaconHealthPanel />
        </div>
      </div>

      {/* Modals */}
      <InspectorClearanceModal isOpen={showClearanceModal} onClose={() => setShowClearanceModal(false)} />

      <CalibrationModal isOpen={showCalibrationModal} onClose={() => setShowCalibrationModal(false)} />
    </div>
  );
};
