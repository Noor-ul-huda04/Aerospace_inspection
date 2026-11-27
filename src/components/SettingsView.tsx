import React, { useState, useEffect } from 'react';
import { useAerospace } from '../context/AerospaceContext';
import {
  RotateCcw,
  CheckCircle2,
  Sliders,
  Radio,
  AlertTriangle,
  RefreshCw,
  FileText,
  WifiOff,
  Camera,
  Server,
  Wrench,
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
    gatewayConfig,
    updateGatewayConfig,
    setActiveTab,
  } = useAerospace();

  const [editShockG, setEditShockG] = useState(policyThresholds.shockThresholdG);
  const [editCriticalG, setEditCriticalG] = useState(policyThresholds.criticalThresholdG);
  const [editJerk, setEditJerk] = useState(policyThresholds.jerkThresholdGS);
  const [editTilt, setEditTilt] = useState(policyThresholds.tiltCriticalDeg);
  const [editStaleSec, setEditStaleSec] = useState(policyThresholds.staleTimeoutSec);
  const [thresholdReason, setThresholdReason] = useState('');
  const [thresholdSaveMsg, setThresholdSaveMsg] = useState(false);

  const [camSource, setCamSource] = useState(
    cameraStatus?.source && cameraStatus.source !== 'NOT_CONFIGURED'
      ? cameraStatus.source
      : operatingMode === 'live'
      ? 'USB'
      : 'SIMULATED'
  );
  const [camUsbIndex, setCamUsbIndex] = useState<number>(cameraStatus?.usb_device_index ?? 0);
  const [camStreamUrl, setCamStreamUrl] = useState(cameraStatus?.stream_url || '');
  const [camScenario, setCamScenario] = useState(cameraStatus?.simulated_scenario || 'PASS');
  const [camSavedMsg, setCamSavedMsg] = useState(false);

  const [apertureLatestResult, setApertureLatestResult] = useState<any>(null);
  const [apertureHistoryResult, setApertureHistoryResult] = useState<any>(null);
  const [isTestingLatest, setIsTestingLatest] = useState(false);
  const [isTestingHistory, setIsTestingHistory] = useState(false);

  const [gwUpstreamUrl, setGwUpstreamUrl] = useState(gatewayConfig.upstreamBaseUrl || '');
  const [gwPollMs, setGwPollMs] = useState<number>(gatewayConfig.pollingIntervalMs || 2500);
  const [gwEsp32Url, setGwEsp32Url] = useState(gatewayConfig.esp32ControllerUrl || '');
  const [gwStationId, setGwStationId] = useState(gatewayConfig.stationId || 'D2-STATION-01');
  const [gwSaveMsg, setGwSaveMsg] = useState(false);

  useEffect(() => {
    setGwUpstreamUrl(gatewayConfig.upstreamBaseUrl || '');
    setGwPollMs(gatewayConfig.pollingIntervalMs || 2500);
    setGwEsp32Url(gatewayConfig.esp32ControllerUrl || '');
    setGwStationId(gatewayConfig.stationId || 'D2-STATION-01');
  }, [gatewayConfig]);

  useEffect(() => {
    if (cameraStatus?.source && cameraStatus.source !== 'NOT_CONFIGURED') {
      if (operatingMode === 'live' && cameraStatus.source === 'SIMULATED') {
        setCamSource('USB');
      } else {
        setCamSource(cameraStatus.source);
      }
    } else if (operatingMode === 'live') {
      setCamSource('USB');
    }
    if (cameraStatus?.usb_device_index !== undefined) setCamUsbIndex(cameraStatus.usb_device_index);
    if (cameraStatus?.stream_url !== undefined) setCamStreamUrl(cameraStatus.stream_url);
  }, [cameraStatus, operatingMode]);

  const liveSummaryStatus = liveConnectionDetails.gatewayStatus;
  const cameraConfigured =
    operatingMode === 'live'
      ? (cameraStatus?.configured ??
        (cameraStatus?.source !== 'NOT_CONFIGURED' && cameraStatus?.source_type !== 'NOT_CONFIGURED'))
      : true;
  const cameraOnline =
    operatingMode === 'live'
      ? cameraConfigured && cameraStatus?.camera_online === true
      : cameraStatus?.camera_online !== false;
  const cameraStatusBadge =
    operatingMode === 'live'
      ? !cameraConfigured
        ? 'NOT CONFIGURED'
        : cameraOnline
        ? cameraStatus?.source_type || 'ONLINE'
        : 'OFFLINE'
      : cameraStatus?.source_type || 'SIMULATED';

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
      {/* 1. Operating Mode Selection (Demo Mode vs Live Mode) */}
      <div className="bg-white dark:bg-[#0c1322] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4 shadow-sm">
        <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
          <div className="flex items-center gap-2">
            <Sliders className="w-5 h-5 text-cyan-500" />
            <h2 className="text-sm font-bold text-slate-900 dark:text-white uppercase tracking-wider">
              Operating Mode
            </h2>
          </div>
          <span
            className={`px-2.5 py-0.5 rounded text-xs font-bold font-mono ${
              operatingMode === 'live'
                ? liveSummaryStatus === 'ONLINE'
                  ? 'bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800'
                  : liveSummaryStatus === 'WAITING FOR DATA'
                  ? 'bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-800'
                  : 'bg-rose-100 dark:bg-rose-950 text-rose-800 dark:text-rose-300 border border-rose-300 dark:border-rose-800'
                : 'bg-sky-100 dark:bg-sky-950 text-sky-800 dark:text-sky-300 border border-sky-300 dark:border-sky-800'
            }`}
          >
            {operatingMode === 'live' ? `LIVE MODE (${liveSummaryStatus})` : 'DEMO MODE'}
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
            <div className="flex items-center justify-between">
              <span className="font-bold text-slate-900 dark:text-white text-xs flex items-center gap-2">
                <Sliders className="w-4 h-4 text-sky-500" />
                Demo Mode
              </span>
              {operatingMode === 'demo' && (
                <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-sky-600 text-white font-mono">ACTIVE</span>
              )}
            </div>
            <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-[11px] font-mono">
              <span className="text-slate-500">Data Source:</span>
              <span className="text-sky-600 dark:text-sky-400 font-bold">SYNTHETIC</span>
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
            <div className="flex items-center justify-between">
              <span className="font-bold text-slate-900 dark:text-white text-xs flex items-center gap-2">
                {isLiveConnected ? (
                  <Radio className="w-4 h-4 text-emerald-500 animate-pulse" />
                ) : (
                  <WifiOff className="w-4 h-4 text-rose-500" />
                )}
                Live Mode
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
            <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-[11px] font-mono">
              <span className="text-slate-500">Gateway Status:</span>
              <span
                className={`font-bold ${
                  liveSummaryStatus === 'ONLINE'
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : liveSummaryStatus === 'WAITING FOR DATA'
                    ? 'text-amber-600 dark:text-amber-400'
                    : 'text-rose-600 dark:text-rose-400'
                }`}
              >
                {liveSummaryStatus === 'ONLINE'
                  ? `ONLINE (${liveConnectionDetails.deviceCount} devices)`
                  : liveSummaryStatus}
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
            <h2 className="text-sm font-bold text-slate-900 dark:text-white uppercase tracking-wider">
              Live BLE Gateway API
            </h2>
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
                <div className="p-2.5 rounded bg-slate-100 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 text-[10px] space-y-2">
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
                    <strong>{apertureLatestResult.data?.gateway_mac ?? apertureLatestResult.data?.gateway_status ?? 'OFFLINE'}</strong>
                  </div>
                  <pre className="max-h-48 overflow-auto p-2 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-[10px] font-mono text-slate-800 dark:text-slate-200 whitespace-pre-wrap break-all">
                    {JSON.stringify(
                      apertureLatestResult.data
                        ? {
                            ...apertureLatestResult.data,
                            devices: Array.isArray(apertureLatestResult.data.devices)
                              ? apertureLatestResult.data.devices.slice(0, 5)
                              : apertureLatestResult.data.devices,
                          }
                        : { error: apertureLatestResult.error },
                      null,
                      2
                    )}
                  </pre>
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
                <div className="p-2.5 rounded bg-slate-100 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 text-[10px] space-y-2">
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
                  <pre className="max-h-48 overflow-auto p-2 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-[10px] font-mono text-slate-800 dark:text-slate-200 whitespace-pre-wrap break-all">
                    {JSON.stringify(
                      apertureHistoryResult.data
                        ? {
                            ...apertureHistoryResult.data,
                            data: Array.isArray(apertureHistoryResult.data.data)
                              ? apertureHistoryResult.data.data.slice(0, 2).map((rec: any) => ({
                                  ...rec,
                                  data: rec?.data?.obj
                                    ? { ...rec.data, obj: rec.data.obj.slice(0, 3) }
                                    : rec?.data,
                                }))
                              : apertureHistoryResult.data.data,
                          }
                        : { error: apertureHistoryResult.error },
                      null,
                      2
                    )}
                  </pre>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* 2A. GAO 217030 Gateway & ESP32 Runtime Configuration */}
      <div className="bg-white dark:bg-[#0c1322] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4 shadow-sm">
        <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
          <div className="flex items-center gap-2 flex-wrap">
            <Server className="w-5 h-5 text-cyan-500" />
            <h2 className="text-sm font-bold text-slate-900 dark:text-white uppercase tracking-wider">
              Gateway &amp; ESP32 Config
            </h2>
            {operatingMode === 'live' && (
              <>
                <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-mono font-bold text-slate-700 dark:text-slate-300">
                  GW: {liveConnectionDetails.gatewayStatus}
                </span>
                <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-mono font-bold text-slate-700 dark:text-slate-300">
                  ESP32: {liveConnectionDetails.controllerStatus}
                </span>
              </>
            )}
          </div>
          {operatingMode === 'demo' && (
            <button
              type="button"
              onClick={() => setActiveTab('test')}
              className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Wrench className="w-3.5 h-3.5 text-cyan-600" />
              Fault Injection Suite
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
          <div>
            <label className="block text-[10px] uppercase font-bold text-slate-500 mb-1">Upstream Gateway Base URL</label>
            <input
              type="text"
              value={gwUpstreamUrl}
              onChange={(e) => setGwUpstreamUrl(e.target.value)}
              className="w-full px-3 py-2 rounded bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 font-mono text-xs text-slate-900 dark:text-slate-100"
            />
          </div>
          <div>
            <label className="block text-[10px] uppercase font-bold text-slate-500 mb-1">ESP32-WROOM-32 Controller URL</label>
            <input
              type="text"
              value={gwEsp32Url}
              onChange={(e) => setGwEsp32Url(e.target.value)}
              className="w-full px-3 py-2 rounded bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 font-mono text-xs text-slate-900 dark:text-slate-100"
            />
          </div>
          <div>
            <label className="block text-[10px] uppercase font-bold text-slate-500 mb-1">Polling Interval (ms)</label>
            <input
              type="number"
              min={500}
              max={60000}
              step={250}
              value={gwPollMs}
              onChange={(e) => setGwPollMs(Number(e.target.value))}
              className="w-full px-3 py-2 rounded bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 font-mono text-xs text-slate-900 dark:text-slate-100"
            />
          </div>
          <div>
            <label className="block text-[10px] uppercase font-bold text-slate-500 mb-1">Station ID</label>
            <input
              type="text"
              value={gwStationId}
              onChange={(e) => setGwStationId(e.target.value)}
              className="w-full px-3 py-2 rounded bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 font-mono text-xs text-slate-900 dark:text-slate-100"
            />
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
          <div className="text-[11px] font-mono text-slate-600 dark:text-slate-400">
            Webhook:{' '}
            <code className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-cyan-700 dark:text-cyan-400">
              POST {gatewayConfig.gaoWebhookEndpoint || '/api/gateway/gao-upload'}
            </code>
          </div>
          <button
            type="button"
            onClick={async () => {
              const ok = await updateGatewayConfig({
                upstreamBaseUrl: gwUpstreamUrl.trim(),
                pollingIntervalMs: gwPollMs,
                esp32ControllerUrl: gwEsp32Url.trim(),
                stationId: gwStationId.trim() || 'D2-STATION-01',
              });
              if (ok) {
                setGwSaveMsg(true);
                setTimeout(() => setGwSaveMsg(false), 3000);
              }
            }}
            className="px-4 py-1.5 bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-bold rounded-lg cursor-pointer self-end sm:self-auto"
          >
            Save Config
          </button>
        </div>

        {gwSaveMsg && (
          <div className="p-2 rounded bg-emerald-100 dark:bg-emerald-950/60 border border-emerald-300 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300 text-xs">
            Gateway configuration saved.
          </div>
        )}
      </div>

      {/* 2B. Camera Source Selection & C5 Policy Interlocks */}
      <div className="bg-white dark:bg-[#0c1322] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4 shadow-sm">
        <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
          <div className="flex items-center gap-2">
            <Camera className="w-5 h-5 text-cyan-500" />
            <h2 className="text-sm font-bold text-slate-900 dark:text-white uppercase tracking-wider">
              Camera &amp; Auto-Release
            </h2>
          </div>
          <div className="flex items-center gap-2 font-mono text-xs">
            <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
              {automationMode}
            </span>
            <span className="px-2.5 py-0.5 rounded font-bold bg-cyan-100 dark:bg-cyan-950 text-cyan-800 dark:text-cyan-300 border border-cyan-300 dark:border-cyan-800">
              {cameraStatusBadge}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-3 text-xs">
          <div>
            <label className="block text-[10px] uppercase font-bold text-slate-500 mb-1">Camera Source</label>
            <select
              value={camSource}
              onChange={(e) => setCamSource(e.target.value)}
              className="w-full px-2.5 py-1.5 rounded bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 font-mono text-xs"
            >
              {operatingMode === 'demo' && <option value="SIMULATED">SIMULATED</option>}
              <option value="USB">USB Camera</option>
              <option value="IP_ESP32_CAM">IP / ESP32-CAM</option>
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
            <label className="block text-[10px] uppercase font-bold text-slate-500 mb-1">IP / ESP32-CAM URL</label>
            <input
              type="text"
              value={camStreamUrl}
              onChange={(e) => setCamStreamUrl(e.target.value)}
              className="w-full px-2.5 py-1.5 rounded bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 font-mono text-xs"
            />
          </div>
          <div>
            <label className="block text-[10px] uppercase font-bold text-slate-500 mb-1">
              {operatingMode === 'live' ? 'Hardware Mode' : 'Simulated Scenario'}
            </label>
            {operatingMode === 'live' ? (
              <div className="w-full px-2.5 py-1.5 rounded bg-slate-100 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 font-mono text-xs text-slate-500">
                Real Hardware Only
              </div>
            ) : (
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
            )}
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
              disabled={operatingMode === 'live' && (!cameraConfigured || !cameraOnline)}
              className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 text-xs font-semibold cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              Capture Ref Frame
            </button>
            <button
              onClick={async () => {
                await configureCamera(
                  operatingMode === 'live'
                    ? {
                        source: camSource === 'SIMULATED' ? 'USB' : camSource,
                        usb_device_index: camUsbIndex,
                        stream_url: camStreamUrl.trim(),
                      }
                    : {
                        source: camSource,
                        usb_device_index: camUsbIndex,
                        stream_url: camStreamUrl.trim(),
                        simulated_scenario: camScenario,
                        camera_online: camScenario !== 'OFFLINE',
                      }
                );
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
            Camera configuration saved ({camSource}{operatingMode === 'demo' ? ` / ${camScenario}` : ''}).
          </div>
        )}
      </div>

      {/* 3. AI Visual Confidence Gate */}
      <div className="bg-white dark:bg-[#0c1322] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3 shadow-sm">
        <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
          <div className="flex items-center gap-2">
            <Sliders className="w-4 h-4 text-cyan-500" />
            <h3 className="font-bold text-slate-900 dark:text-white text-xs uppercase tracking-wider">
              Visual Confidence Gate
            </h3>
          </div>
          <span className="font-mono font-bold text-cyan-600 dark:text-cyan-400 text-sm">{aiConfidenceThreshold}%</span>
        </div>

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
            <h3 className="font-bold text-slate-900 dark:text-white text-xs uppercase tracking-wider">
              Policy &amp; Safety Thresholds
            </h3>
          </div>
          <span className="font-mono text-[11px] px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
            Heartbeat: 5.0s • Watchdog: 2500ms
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
            placeholder="Change reason..."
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
          <h3 className="font-bold text-slate-900 dark:text-white text-xs uppercase tracking-wider">
            Demo Data Reset
          </h3>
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
