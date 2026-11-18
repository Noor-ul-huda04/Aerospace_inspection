import React, { useState } from 'react';
import { useAerospace } from '../../context/AerospaceContext';
import { StationStatusBanner } from './StationStatusBanner';
import { LiveGForceTelemetryChart } from './LiveGForceTelemetryChart';
import { ActuatorVerificationPanel } from './ActuatorVerificationPanel';
import { StationControls } from './StationControls';
import { BeaconHealthPanel } from './BeaconHealthPanel';
import { InspectorClearanceModal } from './InspectorClearanceModal';
import { CalibrationModal } from './CalibrationModal';
import { WifiOff, RefreshCw, Sliders } from 'lucide-react';

export const StationView: React.FC = () => {
  const {
    operatingMode,
    isLiveConnected,
    liveConnectionDetails,
    retryLiveConnection,
    setOperatingMode,
  } = useAerospace();

  const [showClearanceModal, setShowClearanceModal] = useState(false);
  const [showCalibrationModal, setShowCalibrationModal] = useState(false);
  const [retrying, setRetrying] = useState(false);

  const handleRetry = async () => {
    setRetrying(true);
    try {
      await retryLiveConnection();
    } finally {
      setRetrying(false);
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

  return (
    <div className="space-y-6 pb-12">
      {/* 1. Master Status Banner */}
      <StationStatusBanner onOpenClearanceModal={() => setShowClearanceModal(true)} />

      {/* 2. Operational Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Column: Live Telemetry & Primary Controls (7 cols) */}
        <div className="lg:col-span-7 space-y-6">
          <LiveGForceTelemetryChart />
          <StationControls
            onOpenClearanceModal={() => setShowClearanceModal(true)}
            onOpenCalibrationModal={() => setShowCalibrationModal(true)}
          />
        </div>

        {/* Right Column: Actuator Verification & Beacon Registry (5 cols) */}
        <div className="lg:col-span-5 space-y-6">
          <ActuatorVerificationPanel />
          <BeaconHealthPanel />
        </div>
      </div>

      {/* Modals */}
      <InspectorClearanceModal isOpen={showClearanceModal} onClose={() => setShowClearanceModal(false)} />

      <CalibrationModal isOpen={showCalibrationModal} onClose={() => setShowCalibrationModal(false)} />
    </div>
  );
};
