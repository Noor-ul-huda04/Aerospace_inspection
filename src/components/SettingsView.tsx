import React, { useState } from 'react';
import { useAerospace } from '../context/AerospaceContext';
import {
  Settings,
  RotateCcw,
  CheckCircle2,
  Sliders,
  Radio,
  AlertTriangle,
  RefreshCw,
  FileText,
  WifiOff,
  Camera,
} from 'lucide-react';

export const SettingsView: React.FC = () => {
  const {
    aiConfidenceThreshold,
    setAiConfidenceThreshold,
    resetDemoData,
    currentUserRole,
    operatingMode,
    setOperatingMode,
    isLiveConnected,
    liveConnectionDetails,
    retryLiveConnection,
    policyThresholds,
    updatePolicyThresholds,
    thresholdHistory,
    cameraStatus,
    configureCamera,
    captureCameraReference,
    automationMode,
  } = useAerospace();

  const [editShockG, setEditShockG] = useState(policyThresholds.shockThresholdG);
  const [editCriticalG, setEditCriticalG] = useState(policyThresholds.criticalThresholdG);
  const [editJerk, setEditJerk] = useState(policyThresholds.jerkThresholdGS);
  const [editTilt, setEditTilt] = useState(policyThresholds.tiltCriticalDeg);
  const [editStaleSec, setEditStaleSec] = useState(policyThresholds.staleTimeoutSec);
  const [thresholdReason, setThresholdReason] = useState('');
  const [thresholdSaveMsg, setThresholdSaveMsg] = useState(false);

  const [camSource, setCamSource] = useState(cameraStatus?.source || 'SIMULATED');
  const [camUsbIndex, setCamUsbIndex] = useState<number>(cameraStatus?.usb_device_index ?? 0);
  const [camStreamUrl, setCamStreamUrl] = useState(cameraStatus?.stream_url || '');
  const [camScenario, setCamScenario] = useState(cameraStatus?.simulated_scenario || 'PASS');
  const [camSavedMsg, setCamSavedMsg] = useState(false);

  const [apertureLatestResult, setApertureLatestResult] = useState<any>(null);
  const [apertureHistoryResult, setApertureHistoryResult] = useState<any>(null);
  const [isTestingLatest, setIsTestingLatest] = useState(false);
  const [isTestingHistory, setIsTestingHistory] = useState(false);

  const handleTestApertureLatest = async () => {
    setIsTestingLatest(true);
    setApertureLatestResult(null);
    try {
      const res = await fetch('/api/gateway/ble/telemetry/latest?mode=live', {
        method: 'GET',
        headers: { Accept: 'application/json' },
      });
      const data = await res.json();
      setApertureLatestResult({
        status: res.status,
        ok: res.ok,
        data,
        timestamp: new Date().toLocaleTimeString(),
      });
      if (operatingMode === 'live') {
        retryLiveConnection();
      }
    } catch (err: any) {
      setApertureLatestResult({
        status: 'ERROR',
        ok: false,
        error: err.message,
        timestamp: new Date().toLocaleTimeString(),
      });
    } finally {
      setIsTestingLatest(false);
    }
  };

  const handleTestApertureHistory = async () => {
    setIsTestingHistory(true);
    setApertureHistoryResult(null);
    try {
      const res = await fetch('/api/gateway/ble/telemetry/history?mode=live', {
        method: 'GET',
        headers: { Accept: 'application/json' },
      });
      const data = await res.json();
      setApertureHistoryResult({
        status: res.status,
        ok: res.ok,
        data,
        timestamp: new Date().toLocaleTimeString(),
      });
    } catch (err: any) {
      setApertureHistoryResult({
        status: 'ERROR',
        ok: false,
        error: err.message,
        timestamp: new Date().toLocaleTimeString(),
      });
    } finally {
      setIsTestingHistory(false);
    }
  };

  return (
    <div className="space-y-6 max-w-5xl mx-auto font-sans pb-12">
      {/* Header Banner */}
      <div className="bg-white dark:bg-[#0c1322] border border-slate-200 dark:border-slate-800 rounded-xl p-5 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <Settings className="w-5 h-5 text-cyan-600 dark:text-cyan-400" />
            <h1 className="text-lg font-bold text-slate-900 dark:text-white">
              Operating Mode, Live API &amp; Safety Thresholds
            </h1>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
            Configure Demo vs. Live Mode data isolation, verify live BLE gateway connectivity, and tune D2 inspection thresholds.
          </p>
        </div>

        <span className="px-3 py-1 bg-cyan-100 dark:bg-cyan-950 text-cyan-800 dark:text-cyan-300 border border-cyan-300 dark:border-cyan-800 rounded-lg text-xs font-bold font-mono self-start md:self-auto">
          Role: {currentUserRole}
        </span>
      </div>

      {/* 1. Operating Mode Selection (Demo Mode vs Live Mode) */}
      <div className="bg-white dark:bg-[#0c1322] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4 shadow-sm">
        <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
          <div className="flex items-center gap-2">
            <Sliders className="w-5 h-5 text-cyan-500" />
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-white uppercase tracking-wider">
                Operating Mode Selection
              </h2>
              <p className="text-[11px] text-slate-500 font-sans mt-0.5">
                Demo Mode and Live Mode remain completely separate. Live Mode never displays simulated or sample data.
              </p>
            </div>
          </div>
          <span
            className={`px-2.5 py-0.5 rounded text-xs font-bold font-mono ${
              operatingMode === 'live'
                ? isLiveConnected
                  ? 'bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800'
                  : 'bg-rose-100 dark:bg-rose-950 text-rose-800 dark:text-rose-300 border border-rose-300 dark:border-rose-800'
                : 'bg-sky-100 dark:bg-sky-950 text-sky-800 dark:text-sky-300 border border-sky-300 dark:border-sky-800'
            }`}
          >
            {operatingMode === 'live'
              ? isLiveConnected
                ? 'LIVE MODE (CONNECTED)'
                : 'LIVE MODE (DISCONNECTED)'
              : 'DEMO MODE'}
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div
            onClick={() => setOperatingMode('demo')}
            className={`p-4 rounded-xl border cursor-pointer transition flex flex-col justify-between space-y-3 ${
              operatingMode === 'demo'
                ? 'bg-sky-50/70 dark:bg-sky-950/40 border-sky-500 ring-2 ring-sky-500/30'
                : 'bg-slate-50 dark:bg-[#11192d] border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
            }`}
          >
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-bold text-slate-900 dark:text-white text-xs flex items-center gap-2">
                  <Sliders className="w-4 h-4 text-sky-500" />
                  Demo Mode (Sample &amp; Simulated Hardware)
                </span>
                {operatingMode === 'demo' && (
                  <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-sky-600 text-white font-mono">ACTIVE</span>
                )}
              </div>
              <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
                Uses sample component records and simulated KKM S5 acceleration vectors for testing shock interlocks, work orders, and inspection workflows.
              </p>
            </div>
            <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-[11px] font-mono">
              <span className="text-slate-500">Data Source:</span>
              <span className="text-sky-600 dark:text-sky-400 font-bold">SYNTHETIC (padded-jolt validation required)</span>
            </div>
          </div>

          <div
            onClick={() => setOperatingMode('live')}
            className={`p-4 rounded-xl border cursor-pointer transition flex flex-col justify-between space-y-3 ${
              operatingMode === 'live'
                ? isLiveConnected
                  ? 'bg-emerald-50/60 dark:bg-emerald-950/40 border-emerald-500 ring-2 ring-emerald-500/30'
                  : 'bg-rose-50/60 dark:bg-rose-950/30 border-rose-500 ring-2 ring-rose-500/30'
                : 'bg-slate-50 dark:bg-[#11192d] border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
            }`}
          >
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-bold text-slate-900 dark:text-white text-xs flex items-center gap-2">
                  {isLiveConnected ? (
                    <Radio className="w-4 h-4 text-emerald-500 animate-pulse" />
                  ) : (
                    <WifiOff className="w-4 h-4 text-rose-500" />
                  )}
                  Live Mode (Real Hardware &amp; APIs Only)
                </span>
                {operatingMode === 'live' && (
                  <span
                    className={`px-2 py-0.5 rounded text-[10px] font-bold text-white font-mono ${
                      isLiveConnected ? 'bg-emerald-600' : 'bg-rose-600'
                    }`}
                  >
                    ACTIVE
                  </span>
                )}
              </div>
              <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
                Displays only genuine real-time data from connected BLE gateway APIs, physical ESP32 hardware, and Cloud SQL storage. Remains empty when disconnected.
              </p>
            </div>
            <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-[11px] font-mono">
              <span className="text-slate-500">Connection Status:</span>
              <span
                className={`font-bold ${
                  isLiveConnected ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
                }`}
              >
                {liveConnectionDetails.gatewayConnected
                  ? `Gateway Online (${liveConnectionDetails.deviceCount} devices)`
                  : 'No Live Hardware Connected'}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* 2. Live Aperture BLE Gateway Verification (GET Only) */}
      <div className="bg-white dark:bg-[#0c1322] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4 shadow-sm">
        <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
          <div className="flex items-center gap-2">
            <Radio className="w-5 h-5 text-cyan-500" />
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-white uppercase tracking-wider">
                Live BLE Gateway API Verification
              </h2>
              <span className="text-[11px] text-slate-500 font-mono">
                Upstream HTTP GET endpoints for physical BLE telemetry ingestion
              </span>
            </div>
          </div>
          <span className="px-2.5 py-0.5 rounded text-xs font-bold font-mono bg-cyan-100 dark:bg-cyan-950 text-cyan-800 dark:text-cyan-300 border border-cyan-300 dark:border-cyan-800">
            GET ONLY
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs font-mono">
          <div className="p-4 rounded-xl bg-slate-50 dark:bg-[#11192d] border border-slate-200 dark:border-slate-800 space-y-3 flex flex-col justify-between">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="font-bold text-slate-900 dark:text-white">Latest Telemetry Stream</span>
                <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 border border-emerald-500/40">
                  GET
                </span>
              </div>
              <div className="p-2 rounded bg-slate-100 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 break-all text-[11px] text-cyan-700 dark:text-cyan-400">
                /api/gateway/ble/telemetry/latest?mode=live
              </div>
            </div>

            <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-slate-800">
              <button
                onClick={handleTestApertureLatest}
                disabled={isTestingLatest}
                className="w-full py-2 bg-cyan-600 hover:bg-cyan-500 text-white rounded-lg font-bold transition flex items-center justify-center gap-2 cursor-pointer shadow-xs disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isTestingLatest ? 'animate-spin' : ''}`} />
                <span>{isTestingLatest ? 'Querying GET /latest...' : 'Verify Live GET /latest'}</span>
              </button>

              {apertureLatestResult && (
                <div className="p-2.5 rounded bg-slate-100 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 text-[10px] space-y-1">
                  <div className="flex justify-between items-center text-slate-600 dark:text-slate-400">
                    <span>
                      Status:{' '}
                      <strong className={apertureLatestResult.ok ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}>
                        {apertureLatestResult.status}
                      </strong>
                    </span>
                    <span>Time: {apertureLatestResult.timestamp}</span>
                  </div>
                  <div className="text-slate-800 dark:text-cyan-300">
                    Devices: <strong>{apertureLatestResult.data?.unique_devices_count ?? 0}</strong> &bull; Gateway:{' '}
                    <strong>{apertureLatestResult.data?.gateway_mac ?? 'Disconnected'}</strong>
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="p-4 rounded-xl bg-slate-50 dark:bg-[#11192d] border border-slate-200 dark:border-slate-800 space-y-3 flex flex-col justify-between">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="font-bold text-slate-900 dark:text-white">Telemetry History Buffer</span>
                <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-purple-100 dark:bg-purple-950 text-purple-700 dark:text-purple-300 border border-purple-500/40">
                  GET
                </span>
              </div>
              <div className="p-2 rounded bg-slate-100 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 break-all text-[11px] text-purple-700 dark:text-purple-400">
                /api/gateway/ble/telemetry/history?mode=live
              </div>
            </div>

            <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-slate-800">
              <button
                onClick={handleTestApertureHistory}
                disabled={isTestingHistory}
                className="w-full py-2 bg-purple-600 hover:bg-purple-500 text-white rounded-lg font-bold transition flex items-center justify-center gap-2 cursor-pointer shadow-xs disabled:opacity-50"
              >
                <FileText className={`w-3.5 h-3.5 ${isTestingHistory ? 'animate-spin' : ''}`} />
                <span>{isTestingHistory ? 'Querying GET /history...' : 'Verify Live GET /history'}</span>
              </button>

              {apertureHistoryResult && (
                <div className="p-2.5 rounded bg-slate-100 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 text-[10px] space-y-1">
                  <div className="flex justify-between items-center text-slate-600 dark:text-slate-400">
                    <span>
                      Status:{' '}
                      <strong className={apertureHistoryResult.ok ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}>
                        {apertureHistoryResult.status}
                      </strong>
                    </span>
                    <span>Time: {apertureHistoryResult.timestamp}</span>
                  </div>
                  <div className="text-slate-800 dark:text-purple-300">
                    Batches Retained: <strong>{apertureHistoryResult.data?.count ?? 0}</strong>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* 2B. Camera Source Selection & C5 Policy Interlocks */}
      <div className="bg-white dark:bg-[#0c1322] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4 shadow-sm">
        <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
          <div className="flex items-center gap-2">
            <Camera className="w-5 h-5 text-cyan-500" />
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-white uppercase tracking-wider">
                Camera Source &amp; Auto-Release Policy Flags (Parts C1 &amp; C5)
              </h2>
              <p className="text-[11px] text-slate-500">
                Select USB camera, IP/ESP32-CAM snapshot URL, or Simulated Camera source; automation mode: {automationMode}.
              </p>
            </div>
          </div>
          <span className="px-2.5 py-0.5 rounded text-xs font-bold font-mono bg-cyan-100 dark:bg-cyan-950 text-cyan-800 dark:text-cyan-300 border border-cyan-300 dark:border-cyan-800">
            {cameraStatus?.source_type || 'SIMULATED'}
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-3 text-xs">
          <div>
            <label className="block text-[10px] uppercase font-bold text-slate-500 mb-1">Camera Source</label>
            <select
              value={camSource}
              onChange={(e) => setCamSource(e.target.value)}
              className="w-full px-2.5 py-1.5 rounded bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 font-mono text-xs"
            >
              <option value="SIMULATED">SIMULATED (Default)</option>
              <option value="USB">USB Camera (OpenCV)</option>
              <option value="IP_ESP32_CAM">IP / ESP32-CAM Snapshot URL</option>
            </select>
          </div>
          <div>
            <label className="block text-[10px] uppercase font-bold text-slate-500 mb-1">USB Device Index</label>
            <input
              type="number"
              min={0}
              max={8}
              value={camUsbIndex}
              onChange={(e) => setCamUsbIndex(Number(e.target.value))}
              className="w-full px-2.5 py-1.5 rounded bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 font-mono text-xs"
            />
          </div>
          <div>
            <label className="block text-[10px] uppercase font-bold text-slate-500 mb-1">IP / ESP32-CAM Snapshot URL</label>
            <input
              type="text"
              value={camStreamUrl}
              onChange={(e) => setCamStreamUrl(e.target.value)}
              placeholder="http://192.168.1.189/capture"
              className="w-full px-2.5 py-1.5 rounded bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 font-mono text-xs"
            />
          </div>
          <div>
            <label className="block text-[10px] uppercase font-bold text-slate-500 mb-1">Simulated Scenario</label>
            <select
              value={camScenario}
              onChange={(e) => setCamScenario(e.target.value)}
              className="w-full px-2.5 py-1.5 rounded bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 font-mono text-xs"
            >
              <option value="PASS">PASS (Good quality, &ge;0.90)</option>
              <option value="FAIL">FAIL (Visible anomaly)</option>
              <option value="POOR">POOR (Dark / Blurry + 2 retries)</option>
              <option value="UNCERTAIN">UNCERTAIN (Glare / Hold)</option>
              <option value="OFFLINE">OFFLINE (Camera fault)</option>
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="flex flex-wrap items-center gap-3 text-[11px] font-mono text-slate-600 dark:text-slate-400">
            <span>AUTO_RELEASE_AFTER_INSPECTION: <strong>true</strong></span>
            <span>&bull;</span>
            <span>REQUIRE_OPERATOR_CONFIRM: <strong>false</strong></span>
            <span>&bull;</span>
            <span>Min Confidence: <strong>0.90</strong></span>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={captureCameraReference}
              className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-xs font-semibold cursor-pointer"
            >
              Capture Ref Frame
            </button>
            <button
              onClick={async () => {
                await configureCamera({
                  source: camSource,
                  usb_device_index: camUsbIndex,
                  stream_url: camStreamUrl,
                  simulated_scenario: camScenario,
                  camera_online: camScenario !== 'OFFLINE',
                });
                setCamSavedMsg(true);
                setTimeout(() => setCamSavedMsg(false), 3000);
              }}
              className="px-4 py-1.5 bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-bold rounded-lg cursor-pointer"
            >
              Apply Camera Config
            </button>
          </div>
        </div>

        {camSavedMsg && (
          <div className="p-2 rounded bg-emerald-100 dark:bg-emerald-950/60 border border-emerald-300 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300 text-xs">
            Camera configuration saved ({camSource} / {camScenario}).
          </div>
        )}
      </div>

      {/* 3. AI Visual Confidence Gate */}
      <div className="bg-white dark:bg-[#0c1322] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4 shadow-sm">
        <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
          <div className="flex items-center gap-2">
            <Sliders className="w-4 h-4 text-cyan-500" />
            <h3 className="font-bold text-slate-900 dark:text-white text-xs uppercase tracking-wider">
              AI Visual Confidence Gate
            </h3>
          </div>
          <span className="font-mono font-bold text-cyan-600 dark:text-cyan-400 text-sm">{aiConfidenceThreshold}%</span>
        </div>

        <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
          Visual defect findings below this threshold are flagged with{' '}
          <strong className="text-amber-600 dark:text-amber-400">INSPECTION REQUIRED</strong> for mandatory optical verification.
        </p>

        <input
          type="range"
          min="50"
          max="98"
          value={aiConfidenceThreshold}
          onChange={(e) => setAiConfidenceThreshold(Number(e.target.value))}
          className="w-full h-2 bg-slate-200 dark:bg-slate-700 rounded-lg appearance-none cursor-pointer accent-cyan-500"
        />
      </div>

      {/* 4. Deterministic Handling Policy & Safety Thresholds */}
      <div className="bg-white dark:bg-[#0c1322] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4 shadow-sm">
        <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-5 h-5 text-amber-500" />
            <div>
              <h3 className="font-bold text-slate-900 dark:text-white text-xs uppercase tracking-wider">
                Deterministic Handling Policy &amp; Safety Thresholds
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Evaluated independently of learned ML classifier (can only tighten safety actions; never auto-releases).
              </p>
              <p className="text-[10px] font-mono text-slate-500 dark:text-slate-400 mt-0.5">
                Controller Heartbeat Limit: 5.0s | ESP32 Watchdog: 2500ms | Source: config/d2_policy.json (validate timing on real hardware)
              </p>
            </div>
          </div>
          <span className="font-mono text-[11px] px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
            Role: {currentUserRole}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-5 gap-3">
          <div className="p-3 bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 rounded-lg">
            <label className="block text-[10px] uppercase font-bold text-slate-500 mb-1">Shock Threshold</label>
            <div className="flex items-center gap-1 font-mono">
              <input
                type="number"
                step="0.05"
                value={editShockG}
                onChange={(e) => setEditShockG(Number(e.target.value))}
                className="w-full px-2 py-1 bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded text-xs text-slate-900 dark:text-slate-100 font-bold"
              />
              <span className="text-xs text-slate-500">G</span>
            </div>
          </div>

          <div className="p-3 bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 rounded-lg">
            <label className="block text-[10px] uppercase font-bold text-slate-500 mb-1">Critical Threshold</label>
            <div className="flex items-center gap-1 font-mono">
              <input
                type="number"
                step="0.05"
                value={editCriticalG}
                onChange={(e) => setEditCriticalG(Number(e.target.value))}
                className="w-full px-2 py-1 bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded text-xs text-slate-900 dark:text-slate-100 font-bold"
              />
              <span className="text-xs text-slate-500">G</span>
            </div>
          </div>

          <div className="p-3 bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 rounded-lg">
            <label className="block text-[10px] uppercase font-bold text-slate-500 mb-1">Jerk Threshold</label>
            <div className="flex items-center gap-1 font-mono">
              <input
                type="number"
                step="0.5"
                value={editJerk}
                onChange={(e) => setEditJerk(Number(e.target.value))}
                className="w-full px-2 py-1 bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded text-xs text-slate-900 dark:text-slate-100 font-bold"
              />
              <span className="text-xs text-slate-500">G/s</span>
            </div>
          </div>

          <div className="p-3 bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 rounded-lg">
            <label className="block text-[10px] uppercase font-bold text-slate-500 mb-1">Tilt Critical Angle</label>
            <div className="flex items-center gap-1 font-mono">
              <input
                type="number"
                step="1"
                value={editTilt}
                onChange={(e) => setEditTilt(Number(e.target.value))}
                className="w-full px-2 py-1 bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded text-xs text-slate-900 dark:text-slate-100 font-bold"
              />
              <span className="text-xs text-slate-500">°</span>
            </div>
          </div>

          <div className="p-3 bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 rounded-lg">
            <label className="block text-[10px] uppercase font-bold text-slate-500 mb-1">Stale Timeout</label>
            <div className="flex items-center gap-1 font-mono">
              <input
                type="number"
                step="0.5"
                value={editStaleSec}
                onChange={(e) => setEditStaleSec(Number(e.target.value))}
                className="w-full px-2 py-1 bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded text-xs text-slate-900 dark:text-slate-100 font-bold"
              />
              <span className="text-xs text-slate-500">s</span>
            </div>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row items-center gap-3 pt-2">
          <input
            type="text"
            value={thresholdReason}
            onChange={(e) => setThresholdReason(e.target.value)}
            placeholder="Mandatory engineering reason for threshold calibration change..."
            className="flex-1 w-full px-3 py-1.5 bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg text-xs text-slate-900 dark:text-slate-200"
          />
          <button
            onClick={() => {
              updatePolicyThresholds(
                {
                  ...policyThresholds,
                  shockThresholdG: editShockG,
                  criticalThresholdG: editCriticalG,
                  jerkThresholdGS: editJerk,
                  tiltCriticalDeg: editTilt,
                  staleTimeoutSec: editStaleSec,
                },
                currentUserRole,
                thresholdReason || 'Standard rig recalibration'
              );
              setThresholdSaveMsg(true);
              setTimeout(() => setThresholdSaveMsg(false), 3000);
            }}
            className="px-4 py-1.5 bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold rounded-lg shadow-sm flex items-center gap-1.5 shrink-0 transition-colors cursor-pointer"
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            Save &amp; Audit Log
          </button>
        </div>

        {thresholdSaveMsg && (
          <div className="p-2 rounded bg-emerald-100 dark:bg-emerald-950/60 border border-emerald-300 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300 text-xs">
            Policy thresholds updated and committed to audit registry.
          </div>
        )}

        {thresholdHistory.length > 0 && (
          <div className="space-y-1.5 pt-3 border-t border-slate-200 dark:border-slate-800">
            <span className="text-[10px] uppercase font-bold text-slate-500 tracking-wider">
              Threshold Change Audit Log ({thresholdHistory.length})
            </span>
            <div className="max-h-36 overflow-y-auto space-y-1 pr-1 font-mono text-[11px]">
              {thresholdHistory.map((h: any, i: number) => {
                const updatedBy = h?.updatedBy || h?.changedBy || 'System';
                const shock = h?.thresholds?.shockThresholdG ?? h?.thresholds?.shock_threshold_g;
                const crit = h?.thresholds?.criticalThresholdG ?? h?.thresholds?.critical_impact_threshold_g;
                const stale = h?.thresholds?.staleTimeoutSec ?? h?.thresholds?.stale_threshold_sec;
                const changeDesc = h?.changeReason || h?.changes || 'Recalibration';

                return (
                  <div
                    key={i}
                    className="p-2 bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800/80 rounded flex items-center justify-between text-slate-600 dark:text-slate-300"
                  >
                    <div>
                      <span className="font-bold text-sky-600 dark:text-sky-400">{updatedBy}</span>
                      <span className="mx-1 text-slate-400">•</span>
                      {shock !== undefined ? (
                        <span>
                          Shock: {shock}G, Crit: {crit ?? '-'}G, Stale: {stale ?? '-'}s
                        </span>
                      ) : (
                        <span>{h?.changes || 'Policy threshold configuration updated'}</span>
                      )}
                      <span className="mx-1 text-slate-400">•</span>
                      <span className="italic font-sans text-[10px] text-slate-500">{changeDesc}</span>
                    </div>
                    <span className="text-[10px] text-slate-400 font-sans">
                      {h?.timestamp
                        ? new Date(h.timestamp).toString() !== 'Invalid Date'
                          ? new Date(h.timestamp).toLocaleTimeString()
                          : String(h.timestamp)
                        : ''}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* 5. Demo Mode Only Reset Action */}
      {operatingMode === 'demo' && (
        <div className="bg-white dark:bg-[#0c1322] border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm">
          <div>
            <h3 className="font-bold text-slate-900 dark:text-white text-xs uppercase tracking-wider">
              Demo Mode Sample Data Reset
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Restores initial sample aerospace components, simulated work orders, and alert baselines (Demo Mode only).
            </p>
          </div>
          <button
            onClick={resetDemoData}
            className="px-4 py-2 rounded-lg border border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-xs font-bold cursor-pointer transition flex items-center gap-2 shrink-0"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Reset Demo Data</span>
          </button>
        </div>
      )}
    </div>
  );
};
