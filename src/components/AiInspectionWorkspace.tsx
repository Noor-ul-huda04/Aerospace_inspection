import React, { useState, useEffect } from 'react';
import { useAerospace } from '../context/AerospaceContext';
import {
  Cpu,
  Camera,
  CheckCircle2,
  AlertTriangle,
  ShieldCheck,
  RefreshCw,
  PauseCircle,
  SearchCheck,
  Lock,
} from 'lucide-react';

export const AiInspectionWorkspace: React.FC = () => {
  const {
    operatingMode,
    components,
    inspections,
    selectedComponentForInspection,
    setSelectedComponentForInspection,
    latestModelResult,
    latestPolicyDecision,
    latestFeatures,
    activeWindowId,
    cameraStatus,
    latestCameraInspection,
    captureCameraReference,
    runCameraInspection,
    submitHumanInspectionReview,
    currentUserRole,
    setActiveTab,
    telemetrySamples,
  } = useAerospace();

  const [selectedComponentId, setSelectedComponentId] = useState<string>(
    selectedComponentForInspection?.id || components[0]?.id || ''
  );
  const [reviewerName, setReviewerName] = useState(() =>
    operatingMode === 'live' ? '' : 'Quality Inspector'
  );
  const [reviewNotes, setReviewNotes] = useState('');
  const [submittingDecision, setSubmittingDecision] = useState<string | null>(null);
  const [reviewFeedback, setReviewFeedback] = useState<{ ok: boolean; msg: string } | null>(null);
  const [capturing, setCapturing] = useState(false);

  useEffect(() => {
    if (operatingMode === 'live' && reviewerName === 'Quality Inspector') {
      setReviewerName('');
    } else if (operatingMode === 'demo' && !reviewerName) {
      setReviewerName('Quality Inspector');
    }
  }, [operatingMode]);

  useEffect(() => {
    if (selectedComponentForInspection?.id) {
      setSelectedComponentId(selectedComponentForInspection.id);
    } else if (!components.some((c) => c.id === selectedComponentId)) {
      setSelectedComponentId(components[0]?.id || '');
    }
  }, [selectedComponentForInspection, components, selectedComponentId]);

  const activeComponent = components.find((c) => c.id === selectedComponentId) || components[0] || null;
  const previewFrame = cameraStatus?.latest_preview_frame;
  const capturedFrames = latestCameraInspection?.frames || [];
  const mainImageUrl = previewFrame?.image_data_url || capturedFrames[0]?.image_data_url || '';

  const handleCaptureAndInspect = async () => {
    setCapturing(true);
    try {
      await runCameraInspection({ event_id: activeWindowId || undefined });
    } finally {
      setCapturing(false);
    }
  };

  const handleDecision = async (decision: 'APPROVED' | 'FURTHER_INSPECTION' | 'HOLD') => {
    if (!activeComponent) return;
    setSubmittingDecision(decision);
    setReviewFeedback(null);
    try {
      const res = await submitHumanInspectionReview({
        componentId: activeComponent.id,
        eventId: activeWindowId || undefined,
        decision,
        notes:
          reviewNotes.trim() ||
          `Reviewer disposition recorded from AI Inspection workspace: ${decision}.`,
        inspectorName: reviewerName,
      });
      if (res.success) {
        setReviewFeedback({
          ok: true,
          msg: `Disposition ${decision} recorded for ${activeComponent.id}. Audit trail & history updated.`,
        });
        setReviewNotes('');
      } else {
        setReviewFeedback({
          ok: false,
          msg: res.error || 'Failed to record inspection decision.',
        });
      }
    } finally {
      setSubmittingDecision(null);
    }
  };

  const hasLiveTelemetry = operatingMode === 'demo' || telemetrySamples.length > 0;
  const classificationLabel =
    latestModelResult?.classification || (operatingMode === 'live' ? '--' : 'AWAITING_400HZ_WINDOW');
  const policyLabel =
    latestPolicyDecision?.decision || (operatingMode === 'live' ? '--' : 'AWAITING_CLASSIFICATION');
  const cameraConfigured =
    operatingMode === 'live'
      ? (cameraStatus?.configured ??
        (cameraStatus?.source !== 'NOT_CONFIGURED' && cameraStatus?.source_type !== 'NOT_CONFIGURED'))
      : true;
  const cameraOnline =
    operatingMode === 'live'
      ? cameraConfigured && cameraStatus?.camera_online === true
      : cameraStatus?.camera_online !== false;
  const cameraBadgeLabel =
    operatingMode === 'live'
      ? !cameraConfigured
        ? 'NOT CONFIGURED'
        : cameraOnline
        ? cameraStatus?.source || 'ONLINE'
        : 'OFFLINE'
      : cameraOnline
      ? cameraStatus?.source || 'SIMULATED'
      : 'OFFLINE';

  return (
    <div className="space-y-6 pb-10">
      {/* Top Component & Model Context Bar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 shadow-xs flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="min-w-[220px]">
            <label className="block text-[10px] font-mono uppercase text-slate-500 mb-0.5">
              Component
            </label>
            <select
              value={selectedComponentId}
              onChange={(e) => {
                setSelectedComponentId(e.target.value);
                const found = components.find((c) => c.id === e.target.value) || null;
                setSelectedComponentForInspection(found);
              }}
              className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-xs font-mono text-slate-900 dark:text-slate-100"
            >
              {components.length === 0 ? (
                <option value="">
                  {operatingMode === 'live' ? 'No live data available.' : 'No components registered'}
                </option>
              ) : (
                components.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.id} — {c.partNumber} ({c.status})
                  </option>
                ))
              )}
            </select>
          </div>

          <div className="flex items-center gap-2 pt-3 lg:pt-0">
            <span className="px-2.5 py-1 bg-sky-50 dark:bg-sky-950 text-sky-800 dark:text-sky-300 border border-sky-200 dark:border-sky-800 rounded-lg text-xs font-mono font-bold">
              Model: {latestModelResult?.model_version || (operatingMode === 'live' ? '--' : 'unavailable')}
            </span>
            <span
              className={`px-2.5 py-1 rounded-lg text-xs font-mono font-bold border ${
                !cameraConfigured
                  ? 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-700'
                  : cameraOnline
                  ? 'bg-emerald-50 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                  : 'bg-rose-50 dark:bg-rose-950 text-rose-800 dark:text-rose-300 border-rose-200 dark:border-rose-800'
              }`}
            >
              Camera: {cameraBadgeLabel}
            </span>
          </div>
        </div>
      </div>

      {/* Main Two-Column Inspection Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* LEFT COLUMN (6 cols): Camera Evidence Capture & Gallery */}
        <div className="lg:col-span-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 shadow-xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <Camera className="w-4 h-4 text-cyan-600 dark:text-cyan-400" />
              Camera Evidence
            </h3>
            <div className="flex items-center gap-2">
              <span
                className={`text-[11px] font-mono font-bold px-2 py-0.5 rounded border ${
                  latestCameraInspection?.decision === 'PASS'
                    ? 'bg-emerald-50 text-emerald-800 border-emerald-300 dark:bg-emerald-950 dark:text-emerald-300 dark:border-emerald-800'
                    : latestCameraInspection?.decision
                    ? 'bg-rose-50 text-rose-800 border-rose-300 dark:bg-rose-950 dark:text-rose-300 dark:border-rose-800'
                    : 'bg-slate-100 text-slate-700 border-slate-300 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700'
                }`}
              >
                {latestCameraInspection?.decision || (operatingMode === 'live' ? cameraBadgeLabel : 'AWAITING CAPTURE')}
                {latestCameraInspection?.image_quality ? ` (${latestCameraInspection.image_quality})` : ''}
              </span>
            </div>
          </div>

          {/* Primary Camera Preview */}
          <div className="relative rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-950 aspect-video flex items-center justify-center">
            {mainImageUrl ? (
              <img src={mainImageUrl} alt="D2 Station Camera Evidence" className="w-full h-full object-contain" />
            ) : (
              <div className="text-center p-6 space-y-2">
                <Camera className="w-8 h-8 text-slate-500 mx-auto" />
                <div className="text-xs font-mono text-slate-400">
                  {operatingMode === 'live'
                    ? !cameraConfigured
                      ? 'NOT CONFIGURED'
                      : !cameraOnline
                      ? 'OFFLINE'
                      : 'No live data available.'
                    : 'No frame captured'}
                </div>
              </div>
            )}
            <div className="absolute bottom-2 left-2 right-2 flex items-center justify-between text-[10px] font-mono bg-slate-950/85 text-slate-200 px-2.5 py-1 rounded">
              <span>UTC: {previewFrame?.captured_at_utc || cameraStatus?.timestamp_utc || '--'}</span>
              <span>
                Source:{' '}
                {operatingMode === 'live'
                  ? cameraConfigured
                    ? cameraStatus?.source_type || (cameraOnline ? 'LIVE' : 'OFFLINE')
                    : 'NOT CONFIGURED'
                  : cameraStatus?.source_type || 'SIMULATED'}
              </span>
            </div>
          </div>

          {/* Camera Actions */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={captureCameraReference}
                disabled={operatingMode === 'live' && (!cameraConfigured || !cameraOnline)}
                className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-200 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed transition"
              >
                Capture Ref
              </button>
              <button
                onClick={handleCaptureAndInspect}
                disabled={capturing || (operatingMode === 'live' && (!cameraConfigured || !cameraOnline))}
                className="px-3.5 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed transition"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${capturing ? 'animate-spin' : ''}`} />
                <span>{capturing ? 'Capturing...' : 'Capture & Inspect (3 Frames)'}</span>
              </button>
            </div>

            <button
              onClick={() => setActiveTab('settings')}
              className="text-xs font-semibold text-cyan-600 dark:text-cyan-400 hover:underline cursor-pointer"
            >
              Camera Settings &rarr;
            </button>
          </div>

          {/* Evidence Gallery (Captured 3 Frames) */}
          <div className="space-y-2">
            <div className="text-[11px] font-mono uppercase text-slate-500 font-semibold">
              Evidence Frames ({capturedFrames.length})
            </div>
            {capturedFrames.length === 0 ? (
              <div className="p-4 rounded-lg bg-slate-50 dark:bg-slate-950/60 border border-dashed border-slate-300 dark:border-slate-800 text-center text-xs text-slate-500">
                No evidence frames captured.
              </div>
            ) : (
              <div className="grid grid-cols-3 gap-2.5">
                {capturedFrames.map((fr, idx) => (
                  <div
                    key={fr.frame_id || idx}
                    className="rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-2 space-y-1"
                  >
                    <div className="aspect-video bg-slate-900 rounded overflow-hidden flex items-center justify-center">
                      {fr.image_data_url ? (
                        <img src={fr.image_data_url} alt={`Evidence Frame ${idx + 1}`} className="w-full h-full object-cover" />
                      ) : (
                        <Camera className="w-4 h-4 text-slate-600" />
                      )}
                    </div>
                    <div className="text-[10px] font-mono text-slate-700 dark:text-slate-300 truncate">{fr.frame_id}</div>
                    <div className="text-[9px] font-mono text-cyan-700 dark:text-cyan-400 truncate" title={fr.sha256}>
                      SHA: {fr.sha256.slice(0, 14)}...
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* RIGHT COLUMN (6 cols): AI Handling Assessment + Policy + Human Reviewer Form */}
        <div className="lg:col-span-6 space-y-5">
          {/* AI Handling Assessment */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 shadow-xs space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-900 dark:text-slate-100">
                {operatingMode === 'live' ? 'Live Telemetry & Assessment' : 'Telemetry & Assessment'}
              </h3>
              <span className="text-[11px] font-mono text-slate-500">
                Window: {activeWindowId || latestModelResult?.window_id || '--'}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="min-w-0 p-3.5 bg-slate-50 dark:bg-slate-950/70 rounded-xl border border-slate-200 dark:border-slate-800 space-y-1">
                <div className="text-[10px] font-mono uppercase text-slate-500">Classification</div>
                <div className="text-sm font-bold font-mono text-cyan-700 dark:text-cyan-400 [overflow-wrap:anywhere] leading-snug">
                  {classificationLabel}
                </div>
                <div className="text-[11px] font-mono text-slate-500">
                  Score:{' '}
                  {latestModelResult?.score !== null && latestModelResult?.score !== undefined
                    ? `${latestModelResult.score.toFixed(3)} (uncalibrated)`
                    : '--'}
                </div>
              </div>

              <div className="min-w-0 p-3.5 bg-slate-50 dark:bg-slate-950/70 rounded-xl border border-slate-200 dark:border-slate-800 space-y-1">
                <div className="text-[10px] font-mono uppercase text-slate-500">Policy Action</div>
                <div className="text-sm font-bold font-mono text-emerald-700 dark:text-emerald-400 [overflow-wrap:anywhere] leading-snug">
                  {policyLabel}
                </div>
                <div className="text-[11px] text-slate-500 [overflow-wrap:anywhere]">
                  {latestPolicyDecision?.reason || (operatingMode === 'live' ? 'No live data available.' : 'Awaiting 400 Hz window')}
                </div>
              </div>
            </div>

            {/* Dynamic Feature Metrics */}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs">
              <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-950/50 border border-slate-200 dark:border-slate-800">
                <div className="text-[10px] uppercase text-slate-500">Peak Dynamic Accel</div>
                <div className="font-mono font-bold text-slate-900 dark:text-white mt-0.5 tabular-nums">
                  {hasLiveTelemetry ? `${latestFeatures.peakG.toFixed(2)} g` : '--'}
                </div>
              </div>
              <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-950/50 border border-slate-200 dark:border-slate-800">
                <div className="text-[10px] uppercase text-slate-500">RMS Vibration</div>
                <div className="font-mono font-bold text-slate-900 dark:text-white mt-0.5 tabular-nums">
                  {hasLiveTelemetry ? `${latestFeatures.rmsVibration.toFixed(3)} g` : '--'}
                </div>
              </div>
              <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-950/50 border border-slate-200 dark:border-slate-800">
                <div className="text-[10px] uppercase text-slate-500">Peak Jerk</div>
                <div className="font-mono font-bold text-slate-900 dark:text-white mt-0.5 tabular-nums">
                  {hasLiveTelemetry ? `${latestFeatures.peakJerk.toFixed(1)} g/s` : '--'}
                </div>
              </div>
              <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-950/50 border border-slate-200 dark:border-slate-800">
                <div className="text-[10px] uppercase text-slate-500">Orientation Change</div>
                <div className="font-mono font-bold text-slate-900 dark:text-white mt-0.5 tabular-nums">
                  {hasLiveTelemetry ? `${latestFeatures.tiltChangeDeg.toFixed(1)}°` : '--'}
                </div>
              </div>
              <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-950/50 border border-slate-200 dark:border-slate-800">
                <div className="text-[10px] uppercase text-slate-500">Pulse Duration</div>
                <div className="font-mono font-bold text-slate-900 dark:text-white mt-0.5 tabular-nums">
                  {hasLiveTelemetry ? `${latestFeatures.impactDurationMs.toFixed(0)} ms` : '--'}
                </div>
              </div>
              <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-950/50 border border-slate-200 dark:border-slate-800">
                <div className="text-[10px] uppercase text-slate-500">Camera Confidence</div>
                <div className="font-mono font-bold text-cyan-700 dark:text-cyan-400 mt-0.5 tabular-nums">
                  {latestCameraInspection?.confidence !== undefined
                    ? `${(latestCameraInspection.confidence * 100).toFixed(0)}%`
                    : '--'}
                </div>
              </div>
            </div>
          </div>

          {/* Human Reviewer Disposition Form */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 shadow-xs space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-2.5">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-900 dark:text-slate-100">
                  Reviewer Disposition
                </h3>
              </div>
              <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                Role: {currentUserRole}
              </span>
            </div>

            {reviewFeedback && (
              <div
                className={`p-2.5 rounded-lg border text-xs font-medium ${
                  reviewFeedback.ok
                    ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-300 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
                    : 'bg-rose-50 dark:bg-rose-950/60 border-rose-300 dark:border-rose-800 text-rose-800 dark:text-rose-200'
                }`}
              >
                {reviewFeedback.msg}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Reviewer Name
                </label>
                <input
                  type="text"
                  value={reviewerName}
                  onChange={(e) => setReviewerName(e.target.value)}
                  className="w-full px-3 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Selected Component
                </label>
                <div className="px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 font-mono text-xs truncate">
                  {activeComponent ? `${activeComponent.id} (${activeComponent.partNumber})` : 'None'}
                </div>
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Reviewer Notes
              </label>
              <textarea
                rows={2}
                value={reviewNotes}
                onChange={(e) => setReviewNotes(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-xs"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <button
                onClick={() => handleDecision('APPROVED')}
                disabled={!activeComponent || submittingDecision !== null}
                className="px-3 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 transition"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>{submittingDecision === 'APPROVED' ? 'Saving...' : 'Approve'}</span>
              </button>
              <button
                onClick={() => handleDecision('FURTHER_INSPECTION')}
                disabled={!activeComponent || submittingDecision !== null}
                className="px-3 py-2 rounded-lg bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 transition"
              >
                <SearchCheck className="w-3.5 h-3.5" />
                <span>{submittingDecision === 'FURTHER_INSPECTION' ? 'Saving...' : 'Further Inspection'}</span>
              </button>
              <button
                onClick={() => handleDecision('HOLD')}
                disabled={!activeComponent || submittingDecision !== null}
                className="px-3 py-2 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 transition"
              >
                <Lock className="w-3.5 h-3.5" />
                <span>{submittingDecision === 'HOLD' ? 'Holding...' : 'Hold'}</span>
              </button>
            </div>

            <div className="p-2.5 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 text-[11px] text-amber-900 dark:text-amber-200 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
              <span>
                Flags inspection required only &mdash; release requires verified limit switches and human sign-off.
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Mode-Scoped Inspection Records Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 shadow-xs space-y-3">
        <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-2.5">
          <div className="flex items-center gap-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-900 dark:text-slate-100">
              Recent Inspections ({inspections.length})
            </h3>
            {operatingMode === 'live' && (
              <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-mono font-semibold text-slate-600 dark:text-slate-300">
                Historical Database Records
              </span>
            )}
          </div>
          <button
            onClick={() => setActiveTab('events')}
            className="text-xs font-semibold text-cyan-600 dark:text-cyan-400 hover:underline cursor-pointer"
          >
            View History &rarr;
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 dark:bg-slate-950/80 border-b border-slate-200 dark:border-slate-800 font-mono text-[11px] text-slate-500 uppercase">
                <th className="py-2.5 px-3">ID</th>
                <th className="py-2.5 px-3">Component / Serial</th>
                <th className="py-2.5 px-3">AI Result</th>
                <th className="py-2.5 px-3">Disposition</th>
                <th className="py-2.5 px-3">Reviewer</th>
                <th className="py-2.5 px-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {inspections.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-6 text-center text-slate-500">
                    {operatingMode === 'live' ? 'No live data available.' : 'No inspection records.'}
                  </td>
                </tr>
              ) : (
                inspections.slice(0, 6).map((insp) => (
                  <tr key={insp.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition">
                    <td className="py-2.5 px-3 font-mono font-bold text-cyan-700 dark:text-cyan-400">{insp.id}</td>
                    <td className="py-2.5 px-3 font-mono">
                      <div className="font-semibold text-slate-900 dark:text-slate-100">{insp.componentId}</div>
                      <div className="text-[10px] text-slate-500">{insp.serialNumber}</div>
                    </td>
                    <td className="py-2.5 px-3 font-mono">{insp.aiResult}</td>
                    <td className="py-2.5 px-3 font-semibold">{insp.humanResult}</td>
                    <td className="py-2.5 px-3">{insp.inspector}</td>
                    <td className="py-2.5 px-3">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold ${
                          insp.status === 'Completed'
                            ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                            : insp.status === 'Quarantined'
                            ? 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300'
                            : 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                        }`}
                      >
                        {insp.status}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
