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
  Lock
} from 'lucide-react';

interface StationControlsProps {
  onOpenClearanceModal: () => void;
  onOpenCalibrationModal: () => void;
  onOpenWizardModal: () => void;
}

export const StationControls: React.FC<StationControlsProps> = ({
  onOpenClearanceModal,
  onOpenCalibrationModal,
  onOpenWizardModal
}) => {
  const {
    stationState,
    quarantineLatched,
    quarantineReason,
    emergencyStopped,
    isStale,
    trayVerificationStatus,
    gateVerificationStatus,
    currentUserRole,
    requestComponentRelease,
    triggerEmergencyStop,
    resetStationSafety,
    actuateServoTray,
    servoTrayState,
    simulateHandlingShock,
    simulateStaleTelemetry
  } = useAerospace();

  const [releaseLoading, setReleaseLoading] = useState(false);
  const [releaseFeedback, setReleaseFeedback] = useState<{ msg: string; isError: boolean } | null>(null);

  const isReleaseBlocked = quarantineLatched || 
    emergencyStopped || 
    isStale || 
    stationState === 'FAULT' || 
    stationState === 'E_STOP' || 
    trayVerificationStatus !== 'VERIFIED' || 
    gateVerificationStatus !== 'VERIFIED';

  const getReleaseBlockReason = () => {
    if (emergencyStopped) return 'Physical E-Stop is engaged.';
    if (quarantineLatched) return `Quarantined: ${quarantineReason || 'Critical breach'}. Requires Quality Inspector sign-off.`;
    if (isStale) return 'Telemetry stream is stale (>5.0s without packets).';
    if (trayVerificationStatus !== 'VERIFIED' || gateVerificationStatus !== 'VERIFIED') {
      return 'Actuator position is unverified by physical limit switches.';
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
    <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 shadow-lg space-y-5">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-slate-800 pb-3">
        <div className="flex items-center gap-2">
          <Wrench className="w-5 h-5 text-sky-400" />
          <h2 className="text-base font-semibold text-slate-100">Station Operations & Hardware Controls</h2>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={onOpenCalibrationModal}
            className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-medium rounded-lg border border-slate-700 flex items-center gap-1.5 transition-colors"
          >
            <Sliders className="w-3.5 h-3.5 text-sky-400" />
            Calibrate Rig
          </button>
          <button
            onClick={onOpenWizardModal}
            className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-medium rounded-lg border border-slate-700 flex items-center gap-1.5 transition-colors"
          >
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
            8-Step Setup Wizard
          </button>
        </div>
      </div>

      {/* Primary Actions Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Release Component Button */}
        <div className="bg-slate-950/60 border border-slate-800/80 rounded-lg p-4 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-xs uppercase tracking-wider text-slate-400 font-semibold">Operator Release</span>
              {isReleaseBlocked ? (
                <span className="text-xs px-2 py-0.5 rounded bg-rose-950/80 text-rose-300 border border-rose-800 flex items-center gap-1">
                  <Lock className="w-3 h-3" /> Interlocked
                </span>
              ) : (
                <span className="text-xs px-2 py-0.5 rounded bg-emerald-950/80 text-emerald-300 border border-emerald-800 flex items-center gap-1">
                  Ready to Advance
                </span>
              )}
            </div>
            <p className="text-xs text-slate-400 mb-3">
              Actuates Servo 2 (Release Gate) to allow the dummy case to pass. Disabled if any safety interlock is triggered.
            </p>
          </div>

          <div>
            {isReleaseBlocked && (
              <div className="mb-2 p-2 bg-rose-950/40 border border-rose-900/60 rounded text-xs text-rose-300 flex items-start gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5 text-rose-400 shrink-0 mt-0.5" />
                <span>{getReleaseBlockReason()}</span>
              </div>
            )}

            <button
              onClick={handleRelease}
              disabled={isReleaseBlocked || releaseLoading}
              className={`w-full py-2.5 px-4 rounded-lg font-semibold text-sm flex items-center justify-center gap-2 transition-all shadow-md ${
                isReleaseBlocked
                  ? 'bg-slate-800 text-slate-500 cursor-not-allowed border border-slate-700'
                  : 'bg-emerald-600 hover:bg-emerald-500 text-white border border-emerald-400'
              }`}
            >
              <Play className="w-4 h-4 fill-current" />
              {releaseLoading ? 'Commanding ESP32...' : 'Release Component (Open Gate)'}
            </button>
          </div>
        </div>

        {/* Diverter / Inspection Tray Button */}
        <div className="bg-slate-950/60 border border-slate-800/80 rounded-lg p-4 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-xs uppercase tracking-wider text-slate-400 font-semibold">Diverter Tray</span>
              <span className={`text-xs px-2 py-0.5 rounded font-mono ${
                servoTrayState === 'OPEN' 
                  ? 'bg-amber-950 text-amber-300 border border-amber-800' 
                  : 'bg-slate-800 text-slate-300'
              }`}>
                Tray: {servoTrayState}
              </span>
            </div>
            <p className="text-xs text-slate-400 mb-3">
              Actuates Servo 1 (Inspection Tray) via PCA9685. In normal routine handling, tray stays closed. Opens immediately on shock.
            </p>
          </div>

          <div className="space-y-2">
            <button
              onClick={() => actuateServoTray(servoTrayState !== 'OPEN')}
              disabled={emergencyStopped}
              className="w-full py-2.5 px-4 rounded-lg font-semibold text-sm bg-sky-700 hover:bg-sky-600 text-white border border-sky-500 flex items-center justify-center gap-2 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <Wrench className="w-4 h-4" />
              {servoTrayState === 'OPEN' ? 'Close Inspection Tray' : 'Divert to Inspection Tray'}
            </button>

            {quarantineLatched && (
              <button
                onClick={onOpenClearanceModal}
                className="w-full py-2 px-3 rounded-lg text-xs font-semibold bg-amber-600 hover:bg-amber-500 text-slate-950 border border-amber-400 flex items-center justify-center gap-1.5 transition-colors"
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                Sign Off & Clear Quarantine (Inspector Role)
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Feedback banner */}
      {releaseFeedback && (
        <div className={`p-3 rounded-lg text-xs flex items-center gap-2 border ${
          releaseFeedback.isError 
            ? 'bg-rose-950/70 border-rose-800 text-rose-200' 
            : 'bg-emerald-950/70 border-emerald-800 text-emerald-200'
        }`}>
          {releaseFeedback.isError ? <AlertTriangle className="w-4 h-4 shrink-0 text-rose-400" /> : <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />}
          <span>{releaseFeedback.msg}</span>
        </div>
      )}

      {/* Hardware Testing & Rig Simulation Bar */}
      <div className="bg-slate-950/80 border border-slate-800 rounded-lg p-3.5 space-y-2.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5 text-xs text-slate-300 font-semibold">
            <Zap className="w-3.5 h-3.5 text-amber-400" />
            <span>Hardware Simulation & Fault Injection Tests</span>
          </div>
          <span className="text-[11px] text-slate-400">BLE Advertising: ~2.5 Hz</span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          <button
            onClick={() => simulateHandlingShock('routine')}
            className="py-1.5 px-2 bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs rounded border border-slate-700 transition-colors flex items-center justify-center gap-1"
          >
            Routine Carry
          </button>
          <button
            onClick={() => simulateHandlingShock('moderate')}
            className="py-1.5 px-2 bg-slate-800 hover:bg-slate-700 text-amber-300 text-xs rounded border border-amber-900/50 transition-colors flex items-center justify-center gap-1"
          >
            Moderate Bump (1.8G)
          </button>
          <button
            onClick={() => simulateHandlingShock('critical')}
            className="py-1.5 px-2 bg-rose-950/70 hover:bg-rose-900/70 text-rose-300 text-xs rounded border border-rose-800 transition-colors flex items-center justify-center gap-1 font-semibold"
          >
            Critical Jolt (3.2G)
          </button>
          <button
            onClick={() => simulateStaleTelemetry(!isStale)}
            className={`py-1.5 px-2 text-xs rounded border transition-colors flex items-center justify-center gap-1 ${
              isStale 
                ? 'bg-amber-950 text-amber-300 border-amber-700' 
                : 'bg-slate-800 hover:bg-slate-700 text-slate-300 border-slate-700'
            }`}
          >
            <Radio className="w-3 h-3" />
            {isStale ? 'Resume Beacon' : 'Simulate Stale (>5s)'}
          </button>
        </div>
      </div>

      {/* Safety Interlock Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-800">
        <div className="flex items-center gap-2">
          <button
            onClick={triggerEmergencyStop}
            className={`px-4 py-2 rounded-lg font-bold text-xs uppercase tracking-wider flex items-center gap-2 shadow-lg transition-transform active:scale-95 ${
              emergencyStopped 
                ? 'bg-rose-600 text-white border-2 border-rose-400 ring-4 ring-rose-500/20' 
                : 'bg-rose-700 hover:bg-rose-600 text-white border border-rose-500'
            }`}
          >
            <OctagonAlert className="w-4 h-4" />
            {emergencyStopped ? 'E-STOP LATCHED' : 'Physical E-Stop'}
          </button>

          <button
            onClick={resetStationSafety}
            className="px-3 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold rounded-lg border border-slate-700 flex items-center gap-1.5 transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5 text-sky-400" />
            Reset Safety Interlock
          </button>
        </div>

        <div className="text-[11px] text-slate-400 flex items-center gap-1.5">
          <span className="w-2 h-2 rounded-full bg-emerald-400 inline-block animate-pulse"></span>
          <span>ESP32 Watchdog: 2500ms Active</span>
        </div>
      </div>
    </div>
  );
};
