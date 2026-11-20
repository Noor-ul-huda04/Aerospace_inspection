import React, { useState } from 'react';
import { useAerospace } from '../../context/AerospaceContext';
import {
  Play,
  RotateCcw,
  OctagonAlert,
  ShieldCheck,
  Radio,
  Wrench,
  Zap,
  AlertTriangle,
  Sliders,
  CheckCircle2,
  Lock,
  WifiOff,
} from 'lucide-react';

interface StationControlsProps {
  onOpenClearanceModal: () => void;
  onOpenCalibrationModal: () => void;
}

export const StationControls: React.FC<StationControlsProps> = ({
  onOpenClearanceModal,
  onOpenCalibrationModal,
}) => {
  const {
    operatingMode,
    esp32Controller,
    stationState,
    quarantineLatched,
    quarantineReason,
    emergencyStopped,
    isStale,
    trayVerificationStatus,
    gateVerificationStatus,
    requestComponentRelease,
    triggerEmergencyStop,
    resetStationSafety,
    actuateServoTray,
    servoTrayState,
    simulateHandlingShock,
    simulateStaleTelemetry,
    lastCommandFeedback,
  } = useAerospace();

  const [releaseLoading, setReleaseLoading] = useState(false);
  const [releaseFeedback, setReleaseFeedback] = useState<{ msg: string; isError: boolean } | null>(null);

  const isControllerOffline = operatingMode === 'live' && !esp32Controller.connected;
  const isTrayVerified = trayVerificationStatus === 'VERIFIED' || trayVerificationStatus === 'COMPLETE';
  const isGateVerified = gateVerificationStatus === 'VERIFIED' || gateVerificationStatus === 'COMPLETE';

  const isReleaseBlocked =
    isControllerOffline ||
    quarantineLatched ||
    emergencyStopped ||
    isStale ||
    stationState === 'FAULT' ||
    stationState === 'E_STOP' ||
    stationState === 'INSPECTION_REQUIRED' ||
    stationState === 'REVIEW_REQUIRED' ||
    stationState === 'QUARANTINED' ||
    !isTrayVerified ||
    !isGateVerified;

  const getReleaseBlockReason = () => {
    if (isControllerOffline) return 'Controller heartbeat stale or offline (>5.0s limit) in Live Mode.';
    if (emergencyStopped) return 'Physical E-Stop is engaged.';
    if (quarantineLatched || stationState === 'INSPECTION_REQUIRED' || stationState === 'REVIEW_REQUIRED')
      return `Latched (${stationState}): ${quarantineReason || 'Inspection/review required'}. Requires Quality Inspector clearance.`;
    if (isStale) return 'Telemetry stream is stale (>5.0s without packets).';
    if (!isTrayVerified || !isGateVerified) {
      return 'Actuator position is unverified or timed out at physical limit switches.';
    }
    return '';
  };

  const handleRelease = async () => {
    setReleaseLoading(true);
    setReleaseFeedback(null);
    try {
      const res = await requestComponentRelease();
      if (res.success) {
        setReleaseFeedback({ msg: 'Release gate commanded OPEN. Component cleared to advance.', isError: false });
      } else {
        setReleaseFeedback({ msg: res.error || 'Release command rejected by station interlock.', isError: true });
      }
    } finally {
      setReleaseLoading(false);
      setTimeout(() => setReleaseFeedback(null), 5000);
    }
  };

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 shadow-sm space-y-5 text-slate-900 dark:text-slate-100">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
        <div className="flex items-center gap-2">
          <Wrench className="w-5 h-5 text-sky-500 dark:text-sky-400" />
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Station Operations &amp; Hardware Controls
          </h2>
        </div>
        <button
          onClick={onOpenCalibrationModal}
          className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 border-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700 dark:text-slate-200 dark:border-slate-700 text-xs font-medium rounded-lg border flex items-center gap-1.5 transition-colors cursor-pointer"
        >
          <Sliders className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
          Calibrate Baseline
        </button>
      </div>

      {isControllerOffline && (
        <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-300 flex items-center gap-2">
          <WifiOff className="w-4 h-4 text-rose-500 shrink-0" />
          <span>No physical ESP32 station controller connected — actuator, release, and E-Stop commands disabled.</span>
        </div>
      )}

      {/* Primary Actions Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Release Component Button */}
        <div className="bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800/80 rounded-lg p-4 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-xs uppercase tracking-wider text-slate-500 dark:text-slate-400 font-semibold">
                Operator Release
              </span>
              {isReleaseBlocked ? (
                <span className="text-xs px-2 py-0.5 rounded bg-rose-100 dark:bg-rose-950/80 text-rose-700 dark:text-rose-300 border border-rose-300 dark:border-rose-800 flex items-center gap-1">
                  <Lock className="w-3 h-3" /> Interlocked
                </span>
              ) : (
                <span className="text-xs px-2 py-0.5 rounded bg-emerald-100 dark:bg-emerald-950/80 text-emerald-700 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800 flex items-center gap-1">
                  Ready to Advance
                </span>
              )}
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400 mb-3">
              Actuates Servo 2 (Release Gate) to allow cleared components to pass. Blocked automatically if any safety interlock is triggered.
            </p>
          </div>

          <div>
            {isReleaseBlocked && (
              <div className="mb-2 p-2 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 rounded text-xs text-rose-700 dark:text-rose-300 flex items-start gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5 text-rose-500 shrink-0 mt-0.5" />
                <span>{getReleaseBlockReason()}</span>
              </div>
            )}

            <button
              onClick={handleRelease}
              disabled={isReleaseBlocked || releaseLoading}
              className={`w-full py-2.5 px-4 rounded-lg font-semibold text-sm flex items-center justify-center gap-2 transition-all shadow-md ${
                isReleaseBlocked
                  ? 'bg-slate-200 text-slate-500 dark:bg-slate-800 dark:text-slate-500 cursor-not-allowed border border-slate-300 dark:border-slate-700'
                  : 'bg-emerald-600 hover:bg-emerald-500 text-white border border-emerald-500 cursor-pointer'
              }`}
            >
              <Play className="w-4 h-4 fill-current" />
              {releaseLoading ? 'Commanding ESP32...' : 'Release Component (Open Gate)'}
            </button>
          </div>
        </div>

        {/* Diverter / Inspection Tray Button */}
        <div className="bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800/80 rounded-lg p-4 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-xs uppercase tracking-wider text-slate-500 dark:text-slate-400 font-semibold">
                Diverter Tray
              </span>
              <span
                className={`text-xs px-2 py-0.5 rounded font-mono ${
                  isControllerOffline
                    ? 'bg-slate-200 dark:bg-slate-800 text-slate-500'
                    : servoTrayState === 'OPEN'
                    ? 'bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-800'
                    : 'bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                }`}
              >
                Tray: {isControllerOffline ? 'OFFLINE' : servoTrayState}
              </span>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400 mb-3">
              Actuates Servo 1 (Inspection Tray). Remains closed during routine handling and opens immediately on impact breach.
            </p>
          </div>

          <div className="space-y-2">
            <button
              onClick={() => actuateServoTray(servoTrayState !== 'OPEN')}
              disabled={isControllerOffline || emergencyStopped}
              className="w-full py-2.5 px-4 rounded-lg font-semibold text-sm bg-sky-600 hover:bg-sky-500 text-white border border-sky-500 flex items-center justify-center gap-2 transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
            >
              <Wrench className="w-4 h-4" />
              {servoTrayState === 'OPEN' ? 'Close Inspection Tray' : 'Divert to Inspection Tray'}
            </button>

            {quarantineLatched && (
              <button
                onClick={onOpenClearanceModal}
                className="w-full py-2 px-3 rounded-lg text-xs font-semibold bg-amber-600 hover:bg-amber-500 text-white border border-amber-500 flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                Sign Off &amp; Clear Quarantine (Inspector Role)
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Feedback banner */}
      {(releaseFeedback || lastCommandFeedback) && (
        <div
          className={`p-3 rounded-lg text-xs flex items-center gap-2 border ${
            releaseFeedback?.isError
              ? 'bg-rose-50 dark:bg-rose-950/70 border-rose-300 dark:border-rose-800 text-rose-800 dark:text-rose-200'
              : 'bg-emerald-50 dark:bg-emerald-950/70 border-emerald-300 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
          }`}
        >
          {releaseFeedback?.isError ? (
            <AlertTriangle className="w-4 h-4 shrink-0 text-rose-500" />
          ) : (
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-500" />
          )}
          <span className="font-mono">{releaseFeedback?.msg || lastCommandFeedback}</span>
        </div>
      )}

      {/* Demo Mode ONLY: Synthetic 400 Hz Window & Fault Injection Tests */}
      {operatingMode === 'demo' && (
        <div className="bg-slate-50 dark:bg-slate-950/80 border border-slate-200 dark:border-slate-800 rounded-lg p-3.5 space-y-2.5">
          <div className="flex items-center justify-between flex-wrap gap-1">
            <div className="flex items-center gap-1.5 text-xs text-slate-700 dark:text-slate-300 font-semibold">
              <Zap className="w-3.5 h-3.5 text-amber-500" />
              <span>Demo Mode: SYNTHETIC 400 Hz Event Windows &amp; Fault Tests</span>
            </div>
            <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
              data_source: SYNTHETIC (800 samples @ 400 Hz, unit: g)
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <button
              onClick={() => simulateHandlingShock('routine')}
              className="py-1.5 px-2 bg-white hover:bg-slate-100 text-slate-800 border-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700 dark:text-slate-200 dark:border-slate-700 text-xs rounded border transition-colors flex items-center justify-center gap-1 cursor-pointer"
            >
              Normal Window
            </button>
            <button
              onClick={() => simulateHandlingShock('moderate')}
              className="py-1.5 px-2 bg-amber-50 hover:bg-amber-100 text-amber-800 border-amber-300 dark:bg-slate-800 dark:hover:bg-slate-700 dark:text-amber-300 dark:border-amber-900/50 text-xs rounded border transition-colors flex items-center justify-center gap-1 cursor-pointer"
            >
              Rough Window (2.15g)
            </button>
            <button
              onClick={() => simulateHandlingShock('critical')}
              className="py-1.5 px-2 bg-rose-50 hover:bg-rose-100 text-rose-800 border-rose-300 dark:bg-rose-950/70 dark:hover:bg-rose-900/70 dark:text-rose-300 text-xs rounded border transition-colors flex items-center justify-center gap-1 font-semibold cursor-pointer"
            >
              Impact Window (2.95g)
            </button>
            <button
              onClick={() => simulateStaleTelemetry(!isStale)}
              className={`py-1.5 px-2 text-xs rounded border transition-colors flex items-center justify-center gap-1 cursor-pointer ${
                isStale
                  ? 'bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300 border-amber-300 dark:border-amber-700'
                  : 'bg-white hover:bg-slate-100 text-slate-800 border-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700 dark:text-slate-200 dark:border-slate-700'
              }`}
            >
              <Radio className="w-3 h-3" />
              {isStale ? 'Resume Beacon' : 'Simulate Stale (>5s)'}
            </button>
          </div>
        </div>
      )}

      {/* Safety Interlock Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-200 dark:border-slate-800">
        <div className="flex items-center gap-2">
          <button
            onClick={triggerEmergencyStop}
            disabled={isControllerOffline}
            className={`px-4 py-2 rounded-lg font-bold text-xs uppercase tracking-wider flex items-center gap-2 shadow-sm transition-transform active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer ${
              emergencyStopped
                ? 'bg-rose-600 text-white border-2 border-rose-400 ring-4 ring-rose-500/20'
                : 'bg-rose-600 hover:bg-rose-500 text-white border border-rose-500'
            }`}
          >
            <OctagonAlert className="w-4 h-4" />
            {emergencyStopped ? 'E-STOP LATCHED' : 'Physical E-Stop'}
          </button>

          <button
            onClick={resetStationSafety}
            disabled={isControllerOffline}
            className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-900 dark:bg-slate-800 dark:hover:bg-slate-700 dark:text-white text-xs font-semibold rounded-lg border border-slate-300 dark:border-slate-700 flex items-center gap-1.5 transition-colors shadow-xs disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
            <span>Reset Safety Interlock</span>
          </button>
        </div>

        <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
          <span
            className={`w-2 h-2 rounded-full inline-block ${
              isControllerOffline ? 'bg-rose-500' : 'bg-emerald-500 animate-pulse'
            }`}
          ></span>
          <span>
            {isControllerOffline
              ? 'ESP32 Watchdog: Disconnected'
              : operatingMode === 'demo'
              ? 'ESP32 Watchdog: 2500ms (Simulated)'
              : 'ESP32 Watchdog: 2500ms Active'}
          </span>
        </div>
      </div>
    </div>
  );
};
