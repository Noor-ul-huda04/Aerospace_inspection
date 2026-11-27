import React, { useState, useMemo, useEffect } from 'react';
import { useAerospace, HandlingMonitorEvent } from '../../context/AerospaceContext';
import { useTelemetryData } from '../../hooks/useTelemetryData';
import { StationStatusBanner } from './StationStatusBanner';
import { LiveGForceTelemetryChart } from './LiveGForceTelemetryChart';
import { ActuatorVerificationPanel } from './ActuatorVerificationPanel';
import { StationControls } from './StationControls';
import { BeaconHealthPanel } from './BeaconHealthPanel';
import { InspectorClearanceModal } from './InspectorClearanceModal';
import { EventDetailModal } from './EventDetailModal';
import {
  WifiOff,
  RefreshCw,
  Sliders,
  Cpu,
  ShieldCheck,
  PlayCircle,
  AlertTriangle,
  Boxes,
  Radio,
  Lock,
  OctagonAlert,
  BarChart3,
  Eye,
  ArrowRight,
  Server,
} from 'lucide-react';

export const StationView: React.FC = () => {
  const {
    operatingMode,
    isLiveConnected,
    liveConnectionDetails,
    retryLiveConnection,
    setOperatingMode,
    setActiveTab,
    components,
    liveBeacons,
    beaconMappings,
    handlingMonitorEvents,
    quarantineLatched,
    emergencyStopped,
    stationState,
    servoGateState,
    servoTrayState,
    esp32Controller,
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
    gatewayConfig,
  } = useAerospace();

  const {
    data: telemetryData,
    loading: telemetryLoading,
    isRefreshing: telemetryRefreshing,
    error: telemetryError,
    refresh: refreshTelemetry,
  } = useTelemetryData({
    mode: operatingMode,
    pollIntervalMs: gatewayConfig?.pollingIntervalMs || 2500,
  });

  const [showClearanceModal, setShowClearanceModal] = useState(false);
  const [selectedEvent, setSelectedEvent] = useState<HandlingMonitorEvent | null>(null);
  const [retrying, setRetrying] = useState(false);
  const [replayingId, setReplayingId] = useState<string | null>(null);
  const [dbOnline, setDbOnline] = useState<boolean>(false);

  useEffect(() => {
    fetch('/api/db/status')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        const info = d?.db || d;
        setDbOnline(Boolean(info?.is_connected ?? info?.connected));
      })
      .catch(() => setDbOnline(false));
  }, [operatingMode]);

  const handleRetry = async () => {
    setRetrying(true);
    try {
      await Promise.all([retryLiveConnection(), refreshTelemetry()]);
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

  const classificationCounts = useMemo(() => {
    const counts = {
      NORMAL_HANDLING: 0,
      IMPACT: 0,
      REPEATED_ROUGH_HANDLING: 0,
      REVIEW_REQUIRED: 0,
    };
    handlingMonitorEvents.forEach((evt) => {
      const cls = String(evt.classification || '').toUpperCase();
      if (cls === 'IMPACT') counts.IMPACT += 1;
      else if (cls === 'REPEATED_ROUGH_HANDLING') counts.REPEATED_ROUGH_HANDLING += 1;
      else if (cls === 'REVIEW_REQUIRED') counts.REVIEW_REQUIRED += 1;
      else counts.NORMAL_HANDLING += 1;
    });
    return counts;
  }, [handlingMonitorEvents]);

  const totalEventsCount = Math.max(1, handlingMonitorEvents.length);

  const systemHealthCards = [
    {
      name: 'GAO 217030 BLE Gateway',
      status: operatingMode === 'demo' ? 'SIMULATED' : liveConnectionDetails.gatewayStatus,
      detail:
        operatingMode === 'demo'
          ? 'Demo HTTP simulation'
          : liveConnectionDetails.gatewayStatus === 'NOT CONFIGURED'
          ? 'Gateway URL not set'
          : liveConnectionDetails.gatewayStatus === 'WAITING FOR DATA'
          ? 'Connected (0 devices)'
          : liveConnectionDetails.gatewayConnected
          ? `MAC ${liveConnectionDetails.gatewayMac || '--'}`
          : liveConnectionDetails.error || 'No telemetry stream',
      tone:
        operatingMode === 'demo'
          ? 'info'
          : liveConnectionDetails.gatewayStatus === 'ONLINE'
          ? 'ok'
          : liveConnectionDetails.gatewayStatus === 'WAITING FOR DATA' || liveConnectionDetails.gatewayStatus === 'NOT CONFIGURED'
          ? 'warn'
          : 'danger',
    },
    {
      name: 'BLE Beacon Connection',
      status:
        operatingMode === 'demo'
          ? 'ONLINE'
          : !liveConnectionDetails.gatewayConfigured
          ? 'NOT CONFIGURED'
          : !liveConnectionDetails.gatewayConnected
          ? 'OFFLINE'
          : liveBeacons.length > 0
          ? 'ONLINE'
          : 'WAITING FOR DATA',
      detail:
        operatingMode === 'demo'
          ? `${beaconMappings.length} KKM S5 (~2.5 Hz)`
          : !liveConnectionDetails.gatewayConfigured
          ? 'Gateway not configured'
          : !liveConnectionDetails.gatewayConnected
          ? 'Gateway offline'
          : liveBeacons.length > 0
          ? `${liveBeacons.length} beacons (${liveConnectionDetails.kkmSensorCount} KKM)`
          : 'Awaiting beacon packets',
      tone:
        operatingMode === 'demo'
          ? 'ok'
          : !liveConnectionDetails.gatewayConfigured || (liveConnectionDetails.gatewayConnected && liveBeacons.length === 0)
          ? 'warn'
          : liveBeacons.length > 0
          ? 'ok'
          : 'danger',
    },
    {
      name: 'ESP32 Controller',
      status: operatingMode === 'demo' ? 'SIMULATED' : liveConnectionDetails.controllerStatus,
      detail:
        operatingMode === 'demo'
          ? 'Watchdog 2.5s active'
          : esp32Controller.connected
          ? esp32Controller.controllerId
          : liveConnectionDetails.controllerStatus === 'NOT CONFIGURED'
          ? 'Controller URL not set'
          : 'No heartbeat',
      tone:
        operatingMode === 'demo'
          ? 'info'
          : esp32Controller.connected
          ? 'ok'
          : liveConnectionDetails.controllerStatus === 'NOT CONFIGURED'
          ? 'warn'
          : 'danger',
    },
    {
      name: 'USB Inspection Camera',
      status:
        operatingMode === 'live'
          ? !cameraStatus || cameraStatus.source === 'NOT_CONFIGURED' || cameraStatus.source_type === 'NOT_CONFIGURED'
            ? 'NOT CONFIGURED'
            : cameraStatus.camera_online
            ? 'ONLINE'
            : 'OFFLINE'
          : cameraStatus
          ? cameraStatus.camera_online !== false
            ? cameraStatus.source_type === 'LIVE'
              ? 'ONLINE'
              : 'SIMULATED'
            : 'OFFLINE'
          : 'NOT CONFIGURED',
      detail:
        operatingMode === 'live'
          ? !cameraStatus || cameraStatus.source === 'NOT_CONFIGURED' || cameraStatus.source_type === 'NOT_CONFIGURED'
            ? 'No live camera configured'
            : `Source: ${cameraStatus.source}`
          : cameraStatus?.source
          ? `Source: ${cameraStatus.source}`
          : 'Awaiting status check',
      tone:
        operatingMode === 'live'
          ? !cameraStatus || cameraStatus.source === 'NOT_CONFIGURED' || cameraStatus.source_type === 'NOT_CONFIGURED'
            ? 'warn'
            : cameraStatus.camera_online
            ? 'ok'
            : 'danger'
          : !cameraStatus
          ? 'warn'
          : cameraStatus.camera_online === false
          ? 'danger'
          : cameraStatus.source_type === 'LIVE'
          ? 'ok'
          : 'info',
    },
    {
      name: 'PostgreSQL Database',
      status: dbOnline || liveConnectionDetails.databaseConnected ? 'ONLINE' : 'OFFLINE',
      detail: dbOnline || liveConnectionDetails.databaseConnected ? 'Historical storage connected' : 'Database unreachable',
      tone: dbOnline || liveConnectionDetails.databaseConnected ? 'ok' : 'danger',
    },
    {
      name: 'AI Classification Service',
      status:
        operatingMode === 'live'
          ? latestModelResult?.model_status === 'UNAVAILABLE'
            ? 'WARNING'
            : latestModelResult
            ? 'ONLINE'
            : !liveConnectionDetails.gatewayConfigured
            ? 'NOT CONFIGURED'
            : !liveConnectionDetails.gatewayConnected
            ? 'OFFLINE'
            : 'WAITING FOR DATA'
          : latestModelResult?.model_status === 'UNAVAILABLE'
          ? 'WARNING'
          : 'ONLINE',
      detail:
        operatingMode === 'live'
          ? latestModelResult
            ? `${latestModelResult.model_version} (${automationMode})`
            : 'No 400 Hz window received'
          : `${latestModelResult?.model_version || 'd2_rf_v2'} (${automationMode})`,
      tone:
        operatingMode === 'live'
          ? latestModelResult
            ? latestModelResult.model_status === 'UNAVAILABLE'
              ? 'warn'
              : 'ok'
            : !liveConnectionDetails.gatewayConnected && liveConnectionDetails.gatewayConfigured
            ? 'danger'
            : 'warn'
          : latestModelResult?.model_status === 'UNAVAILABLE'
          ? 'warn'
          : 'ok',
    },
  ];

  const getToneBadge = (tone: string) => {
    switch (tone) {
      case 'ok':
        return 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800';
      case 'info':
        return 'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-800';
      case 'warn':
        return 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800';
      default:
        return 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800';
    }
  };

  const activeBeaconCount = operatingMode === 'demo' ? beaconMappings.length : liveBeacons.length;
  const activeSourceLabel = latestModelResult?.data_source || dataSource;
  const recentEvents = handlingMonitorEvents.slice(0, 6);

  return (
    <div className="space-y-5 pb-10">
      {/* Inline Live Hardware Status Action Bar when disconnected/unconfigured */}
      {operatingMode === 'live' && !isLiveConnected && (
        <div className="bg-white dark:bg-[#0d1629] border border-rose-300 dark:border-rose-800/80 rounded-xl p-4 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 flex items-center justify-center shrink-0 text-rose-600 dark:text-rose-400">
              <WifiOff className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                  Live Hardware {liveConnectionDetails.gatewayStatus}
                </h2>
                <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded border bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800">
                  {liveConnectionDetails.gatewayStatus}
                </span>
              </div>
              <p className="text-xs font-mono text-slate-500 dark:text-slate-400 truncate mt-0.5">
                {telemetryError || liveConnectionDetails.error || 'No live data available.'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={handleRetry}
              disabled={retrying}
              className="px-3.5 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-bold flex items-center gap-1.5 transition cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${retrying ? 'animate-spin' : ''}`} />
              <span>{retrying ? 'Checking...' : 'Retry'}</span>
            </button>
            <button
              onClick={() => setOperatingMode('demo')}
              className="px-3.5 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold flex items-center gap-1.5 transition cursor-pointer"
            >
              <Sliders className="w-3.5 h-3.5" />
              <span>Demo Mode</span>
            </button>
          </div>
        </div>
      )}
      {/* Visible REPLAY Banner */}
      {isReplayActive && (
        <div
          role="status"
          className="px-4 py-2 rounded-xl bg-amber-100 dark:bg-amber-950/70 border border-amber-400 dark:border-amber-700 text-amber-900 dark:text-amber-200 flex flex-wrap items-center justify-between gap-2 text-xs font-semibold"
        >
          <div className="flex items-center gap-2">
            <span className="px-2 py-0.5 rounded bg-amber-600 text-white font-mono text-[11px] font-bold tracking-wider">
              REPLAY
            </span>
            <span>
              Recorded 400 Hz window ({activeReplayMeta?.window_id || activeWindowId || 'REPLAY'})
            </span>
          </div>
          {activeReplayMeta?.label && (
            <span className="font-mono text-[11px] text-amber-800 dark:text-amber-300">
              {activeReplayMeta.label}
            </span>
          )}
        </div>
      )}

      {/* Master Status Banner */}
      <StationStatusBanner onOpenClearanceModal={() => setShowClearanceModal(true)} />

      {/* 1. Operational Summary KPI Cards (5 cards) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="bg-white dark:bg-[#0d1629] border border-slate-200 dark:border-slate-800 rounded-xl p-4 shadow-xs min-w-0">
          <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500 uppercase">
            <span>Monitored Components</span>
            <Boxes className="w-4 h-4 text-cyan-600 dark:text-cyan-400 shrink-0" />
          </div>
          <div className="text-2xl font-bold font-mono text-slate-900 dark:text-white mt-1.5 tabular-nums">
            {components.length}
          </div>
          <div className="text-[11px] text-slate-500 mt-1 truncate">
            {components.filter((c) => c.status === 'Quarantine').length} quarantined &bull;{' '}
            {components.filter((c) => c.status === 'Approved').length} approved
          </div>
        </div>

        <div className="bg-white dark:bg-[#0d1629] border border-slate-200 dark:border-slate-800 rounded-xl p-4 shadow-xs min-w-0">
          <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500 uppercase">
            <span>Active BLE Beacons</span>
            <Radio className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0" />
          </div>
          <div className="text-2xl font-bold font-mono text-slate-900 dark:text-white mt-1.5 tabular-nums">
            {activeBeaconCount}
          </div>
          <div className="text-[11px] text-slate-500 mt-1 truncate">
            {operatingMode === 'demo'
              ? 'KKM S5 (~2.5 Hz)'
              : activeBeaconCount > 0
              ? `${liveConnectionDetails.kkmSensorCount} KKM sensor(s)`
              : liveConnectionDetails.gatewayStatus}
          </div>
        </div>

        <div className="bg-white dark:bg-[#0d1629] border border-slate-200 dark:border-slate-800 rounded-xl p-4 shadow-xs min-w-0">
          <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500 uppercase">
            <span>Latest Handling Class</span>
            <Cpu className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
          </div>
          <div className="text-sm font-bold font-mono text-slate-900 dark:text-white mt-2 [overflow-wrap:anywhere] leading-snug">
            {latestModelResult?.classification ||
              handlingMonitorEvents[0]?.classification ||
              (operatingMode === 'live' ? 'WAITING FOR DATA' : 'NORMAL_HANDLING')}
          </div>
          <div className="text-[11px] text-slate-500 mt-1 font-mono">{activeSourceLabel}</div>
        </div>

        <div className="bg-white dark:bg-[#0d1629] border border-slate-200 dark:border-slate-800 rounded-xl p-4 shadow-xs min-w-0">
          <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500 uppercase">
            <span>Inspection / Latch</span>
            <Lock className={`w-4 h-4 shrink-0 ${quarantineLatched ? 'text-rose-600' : 'text-emerald-600'}`} />
          </div>
          <div
            className={`text-sm font-bold font-mono mt-2 [overflow-wrap:anywhere] leading-snug ${
              quarantineLatched ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-700 dark:text-emerald-400'
            }`}
          >
            {quarantineLatched ? 'LATCHED' : stationState}
          </div>
          <div className="text-[11px] text-slate-500 mt-1 font-mono [overflow-wrap:anywhere]">
            {latestPolicyDecision?.decision || (operatingMode === 'live' ? 'WAITING FOR DATA' : 'AWAITING_CLASSIFICATION')}
          </div>
        </div>

        <div className="bg-white dark:bg-[#0d1629] border border-slate-200 dark:border-slate-800 rounded-xl p-4 shadow-xs min-w-0">
          <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500 uppercase">
            <span>E-STOP &amp; Gate</span>
            <OctagonAlert className={`w-4 h-4 shrink-0 ${emergencyStopped ? 'text-rose-600' : 'text-slate-500'}`} />
          </div>
          <div
            className={`text-sm font-bold font-mono mt-2 ${
              emergencyStopped ? 'text-rose-600 dark:text-rose-400' : 'text-slate-900 dark:text-white'
            }`}
          >
            {operatingMode === 'live' && !esp32Controller.connected
              ? liveConnectionDetails.controllerStatus
              : emergencyStopped
              ? 'E-STOP ENGAGED'
              : `GATE ${servoGateState}`}
          </div>
          <div className="text-[11px] text-slate-500 mt-1 font-mono">
            Tray: {operatingMode === 'live' && !esp32Controller.connected ? liveConnectionDetails.controllerStatus : servoTrayState}
          </div>
        </div>
      </div>

      {/* 2. System Health Cards (6 Devices/Services) */}
      <div className="bg-white dark:bg-[#0d1629] border border-slate-200 dark:border-slate-800 rounded-xl p-4 shadow-xs space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Server className="w-4 h-4 text-cyan-600 dark:text-cyan-400" />
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-900 dark:text-slate-100">
              Hardware Health
            </h3>
          </div>
          <button
            onClick={() => setActiveTab('ai_inspection')}
            className="text-[11px] font-semibold text-cyan-600 dark:text-cyan-400 hover:underline flex items-center gap-1 cursor-pointer"
          >
            <span>AI Inspection</span>
            <ArrowRight className="w-3 h-3" />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-2.5">
          {systemHealthCards.map((card) => (
            <div
              key={card.name}
              className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 flex flex-col justify-between gap-1.5 min-w-0"
            >
              <div className="flex items-center justify-between gap-1.5">
                <span className="text-[11px] font-bold text-slate-800 dark:text-slate-200 truncate">{card.name}</span>
              </div>
              <div className="flex items-center justify-between gap-1.5">
                <span className="text-[10px] font-mono text-slate-500 truncate">{card.detail}</span>
                <span className={`text-[9px] font-mono font-bold px-1.5 py-0.5 rounded border shrink-0 ${getToneBadge(card.tone)}`}>
                  {card.status}
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* 3. Station Workflow Indicator (6-Step Pipeline) */}
      <div className="bg-white dark:bg-[#0d1629] border border-slate-200 dark:border-slate-800 rounded-xl p-4 shadow-xs">
        <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-2.5">
          Inspection Pipeline
        </div>
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-2 text-xs">
          {[
            {
              step: '1',
              label: 'BLE Telemetry',
              active: operatingMode === 'demo' || liveConnectionDetails.hasAccelStream || telemetryData.accelerationPoints.length > 0,
            },
            { step: '2', label: '400 Hz Window', active: Boolean(activeWindowId || latestModelResult) },
            { step: '3', label: 'AI Classifier', active: Boolean(latestModelResult?.classification) },
            { step: '4', label: 'Policy & Latch', active: Boolean(latestPolicyDecision?.decision) },
            { step: '5', label: 'Camera Evidence', active: Boolean(latestCameraInspection) },
            { step: '6', label: 'Switch & Review', active: operatingMode === 'demo' || esp32Controller.connected },
          ].map((s) => (
            <div
              key={s.step}
              className={`px-3 py-2 rounded-lg border flex items-center gap-2 ${
                s.active
                  ? 'bg-cyan-50/70 dark:bg-cyan-950/30 border-cyan-200 dark:border-cyan-800 text-slate-900 dark:text-slate-100'
                  : 'bg-slate-50 dark:bg-slate-900/40 border-slate-200 dark:border-slate-800 text-slate-500'
              }`}
            >
              <span
                className={`w-5 h-5 rounded-md flex items-center justify-center text-[10px] font-mono font-bold shrink-0 ${
                  s.active ? 'bg-cyan-600 text-white' : 'bg-slate-200 dark:bg-slate-800 text-slate-600'
                }`}
              >
                {s.step}
              </span>
              <span className="text-[11px] font-semibold truncate">{s.label}</span>
            </div>
          ))}
        </div>
      </div>

      {/* 4. PANEL 3: Model Result vs. Policy Decision */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-5 bg-white dark:bg-[#0d1629] border border-slate-200 dark:border-slate-800 rounded-xl p-4 shadow-xs space-y-3">
          <div className="flex items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-2">
            <div className="flex items-center gap-2">
              <Cpu className="w-4 h-4 text-cyan-600 dark:text-cyan-400" />
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-900 dark:text-slate-100">
                Model Result
              </h3>
            </div>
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

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div className="min-w-0">
              <div className="text-[10px] uppercase text-slate-500 font-semibold">Classification</div>
              <div className="font-mono font-bold text-slate-900 dark:text-slate-100 mt-0.5 [overflow-wrap:anywhere]">
                {latestModelResult?.classification || (operatingMode === 'live' ? 'WAITING FOR DATA' : 'AWAITING_400HZ_WINDOW')}
              </div>
            </div>
            <div className="min-w-0">
              <div className="text-[10px] uppercase text-slate-500 font-semibold">Uncalibrated Score</div>
              <div className="font-mono font-bold text-cyan-600 dark:text-cyan-400 mt-0.5 [overflow-wrap:anywhere] tabular-nums">
                {latestModelResult?.score !== null && latestModelResult?.score !== undefined
                  ? `${latestModelResult.score.toFixed(3)} (uncalibrated)`
                  : '--'}
              </div>
            </div>
            <div className="min-w-0">
              <div className="text-[10px] uppercase text-slate-500 font-semibold">Model Version &amp; Mode</div>
              <div className="font-mono text-[11px] text-slate-700 dark:text-slate-300 mt-0.5 [overflow-wrap:anywhere]">
                {latestModelResult?.model_version || '--'} &bull; {latestModelResult?.model_status || (operatingMode === 'live' ? 'WAITING FOR DATA' : automationMode)}
              </div>
            </div>
            <div className="min-w-0">
              <div className="text-[10px] uppercase text-slate-500 font-semibold">Window ID &amp; Data Age</div>
              <div className="font-mono text-[11px] text-slate-700 dark:text-slate-300 mt-0.5 [overflow-wrap:anywhere] tabular-nums">
                {latestModelResult?.window_id || activeWindowId || '--'} &bull;{' '}
                {latestModelResult || activeWindowId ? `${(latestModelResult?.data_age_sec ?? dataAgeSec).toFixed(2)}s` : '--'}
              </div>
            </div>
          </div>

          {latestModelResult?.baseline_label && (
            <div className="text-[11px] font-mono text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 rounded px-2.5 py-1">
              {latestModelResult.baseline_label}
            </div>
          )}
        </div>

        <div className="lg:col-span-7 bg-white dark:bg-[#0d1629] border border-slate-200 dark:border-slate-800 rounded-xl p-4 shadow-xs space-y-3">
          <div className="flex items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-2">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-900 dark:text-slate-100">
                Policy Decision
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

          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3 text-xs">
            <div className="min-w-0">
              <div className="text-[10px] uppercase text-slate-500 font-semibold">Decision</div>
              <div className="font-mono font-bold text-slate-900 dark:text-slate-100 mt-0.5 [overflow-wrap:anywhere]">
                {latestPolicyDecision?.decision || 'AWAITING_CLASSIFICATION'}
              </div>
            </div>
            <div className="min-w-0">
              <div className="text-[10px] uppercase text-slate-500 font-semibold">Tray Action</div>
              <div className="font-mono text-[11px] text-slate-700 dark:text-slate-300 mt-0.5 [overflow-wrap:anywhere]">
                {latestPolicyDecision?.tray_action || 'CLOSE_INSPECTION_TRAY'}
              </div>
            </div>
            <div className="min-w-0">
              <div className="text-[10px] uppercase text-slate-500 font-semibold">Gate Action</div>
              <div className="font-mono text-[11px] text-slate-700 dark:text-slate-300 mt-0.5 [overflow-wrap:anywhere]">
                {latestPolicyDecision?.release_gate_action || 'CLOSED_BLOCKED'}
              </div>
            </div>
            <div className="min-w-0">
              <div className="text-[10px] uppercase text-slate-500 font-semibold">Override</div>
              <div className="font-mono text-[11px] text-slate-700 dark:text-slate-300 mt-0.5 [overflow-wrap:anywhere]">
                {latestPolicyDecision?.deterministic_override ? 'ACTIVE (2.5g / 12g/s / 45°)' : 'Standard'}
              </div>
            </div>
          </div>

          {operatingMode === 'demo' && replayWindows.length > 0 && (
            <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 flex items-center gap-1">
                <PlayCircle className="w-3.5 h-3.5 text-amber-500" />
                400 Hz Replay:
              </span>
              {['NORMAL_HANDLING', 'IMPACT', 'REPEATED_ROUGH_HANDLING']
                .map((cls) => replayWindows.find((w) => (w.true_label || w.label) === cls))
                .filter((w): w is NonNullable<typeof w> => Boolean(w))
                .concat(replayWindows.every((w) => !w.true_label && !w.label) ? replayWindows.slice(0, 3) : [])
                .map((rw, idx) => {
                  const winKey = rw.window_id || rw.sequence_id || rw.event_id || `replay-${idx}`;
                  return (
                    <button
                      key={winKey}
                      onClick={() => handleReplay(winKey)}
                      disabled={replayingId === winKey}
                      className="px-2.5 py-1 rounded bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/50 dark:hover:bg-amber-900/60 border border-amber-300 dark:border-amber-800 text-amber-900 dark:text-amber-200 text-[11px] font-mono font-semibold cursor-pointer disabled:opacity-50"
                    >
                      {replayingId === winKey ? 'Running...' : rw.label || rw.true_label || winKey}
                    </button>
                  );
                })}
            </div>
          )}
        </div>
      </div>

      {/* Safety Notice */}
      <div className="px-3.5 py-2 rounded-lg bg-slate-100 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 text-[11px] text-slate-600 dark:text-slate-400 flex items-center gap-2">
        <AlertTriangle className="w-3.5 h-3.5 text-amber-500 shrink-0" />
        <span>
          Flags inspection required only &mdash; never proof of damage or airworthiness. Demonstration rig, not a certified safety system.
        </span>
      </div>

      {/* 5. Visualizations Row: Telemetry Line Chart + Classification Distribution */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-8">
          <LiveGForceTelemetryChart
            telemetryData={telemetryData}
            telemetryLoading={telemetryLoading}
            telemetryRefreshing={telemetryRefreshing}
            telemetryError={telemetryError}
            onRefreshTelemetry={refreshTelemetry}
          />
        </div>

        <div className="lg:col-span-4 bg-white dark:bg-[#0d1629] border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 shadow-xs flex flex-col justify-between space-y-4">
          <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-2.5">
            <div className="flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-cyan-600 dark:text-cyan-400" />
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-900 dark:text-slate-100">
                Historical Class Distribution
              </h3>
            </div>
            <span className="text-[11px] font-mono text-slate-500 tabular-nums">{handlingMonitorEvents.length} records</span>
          </div>

          <div className="space-y-3 flex-1 flex flex-col justify-center">
            {operatingMode === 'live' && handlingMonitorEvents.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-500 dark:text-slate-400 border border-dashed border-slate-200 dark:border-slate-800 rounded-lg">
                No live data available.
              </div>
            ) : (
              [
                { label: 'NORMAL_HANDLING', count: classificationCounts.NORMAL_HANDLING, color: 'bg-emerald-500' },
                { label: 'IMPACT', count: classificationCounts.IMPACT, color: 'bg-rose-500' },
                {
                  label: 'REPEATED_ROUGH_HANDLING',
                  count: classificationCounts.REPEATED_ROUGH_HANDLING,
                  color: 'bg-amber-500',
                },
                { label: 'REVIEW_REQUIRED', count: classificationCounts.REVIEW_REQUIRED, color: 'bg-sky-500' },
              ].map((row) => {
                const pct = handlingMonitorEvents.length > 0 ? Math.round((row.count / totalEventsCount) * 100) : 0;
                return (
                  <div key={row.label} className="space-y-1">
                    <div className="flex items-center justify-between text-[11px] font-mono">
                      <span className="text-slate-700 dark:text-slate-300 font-semibold truncate">{row.label}</span>
                      <span className="text-slate-600 dark:text-slate-400 tabular-nums shrink-0">
                        {row.count} ({pct}%)
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div className={`h-full rounded-full ${row.color} transition-all duration-300`} style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })
            )}
          </div>

          <button
            onClick={() => setActiveTab('events')}
            className="w-full py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 hover:bg-slate-100 dark:bg-slate-900 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 transition cursor-pointer"
          >
            Full Handling Log &rarr;
          </button>
        </div>
      </div>

      {/* 6. Operations & Hardware Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-6 space-y-5">
          <StationControls onOpenClearanceModal={() => setShowClearanceModal(true)} />
          <BeaconHealthPanel />
        </div>

        <div className="lg:col-span-6 space-y-5">
          <ActuatorVerificationPanel />
        </div>
      </div>

      {/* 7. Recent Historical Database Records */}
      <div className="bg-white dark:bg-[#0d1629] border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 shadow-xs space-y-3">
        <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-2.5">
          <div className="flex items-center gap-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-900 dark:text-slate-100">
              Historical Handling Records
            </h3>
            <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
              PostgreSQL
            </span>
          </div>
          <button
            onClick={() => setActiveTab('events')}
            className="text-xs font-semibold text-cyan-600 dark:text-cyan-400 hover:underline flex items-center gap-1 cursor-pointer"
          >
            <span>View All</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] font-mono uppercase text-slate-500">
                <th className="py-2 px-3">Event ID</th>
                <th className="py-2 px-3">Component</th>
                <th className="py-2 px-3">Classification</th>
                <th className="py-2 px-3">Timestamp</th>
                <th className="py-2 px-3">Status</th>
                <th className="py-2 px-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
              {recentEvents.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-6 text-center text-slate-500">
                    {operatingMode === 'live' ? 'No live data available.' : 'No handling events logged.'}
                  </td>
                </tr>
              ) : (
                recentEvents.map((evt) => (
                  <tr key={evt.id} className="hover:bg-slate-50 dark:hover:bg-slate-900/40 transition">
                    <td className="py-2.5 px-3 font-mono font-bold text-cyan-700 dark:text-cyan-400">{evt.id}</td>
                    <td className="py-2.5 px-3 font-mono text-slate-800 dark:text-slate-200">{evt.componentId}</td>
                    <td className="py-2.5 px-3">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold ${
                          evt.classification === 'IMPACT' || evt.riskLevel === 'CRITICAL'
                            ? 'bg-rose-100 text-rose-800 border border-rose-300 dark:bg-rose-950 dark:text-rose-300 dark:border-rose-800'
                            : evt.classification === 'REPEATED_ROUGH_HANDLING' || evt.classification === 'REVIEW_REQUIRED'
                            ? 'bg-amber-100 text-amber-800 border border-amber-300 dark:bg-amber-950 dark:text-amber-300 dark:border-amber-800'
                            : 'bg-emerald-100 text-emerald-800 border border-emerald-300 dark:bg-emerald-950 dark:text-emerald-300 dark:border-emerald-800'
                        }`}
                      >
                        {evt.classification}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 font-mono text-[11px] text-slate-500 tabular-nums">
                      {new Date(evt.timestamp).toLocaleString()}
                    </td>
                    <td className="py-2.5 px-3 font-mono text-[11px]">
                      <span
                        className={`font-semibold ${
                          evt.status === 'QUARANTINED'
                            ? 'text-rose-600 dark:text-rose-400'
                            : 'text-emerald-600 dark:text-emerald-400'
                        }`}
                      >
                        {evt.status}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-right">
                      <button
                        onClick={() => setSelectedEvent(evt)}
                        className="px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 hover:bg-slate-100 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Eye className="w-3 h-3 text-cyan-600 dark:text-cyan-400" />
                        Inspect
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <InspectorClearanceModal isOpen={showClearanceModal} onClose={() => setShowClearanceModal(false)} />
      <EventDetailModal event={selectedEvent} onClose={() => setSelectedEvent(null)} />
    </div>
  );
};
