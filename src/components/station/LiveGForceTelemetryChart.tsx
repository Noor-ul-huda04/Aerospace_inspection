import React, { useMemo } from 'react';
import { usePhysicalAi } from '../../context/AerospaceContext';
import { TelemetryDataState, useTelemetryData } from '../../hooks/useTelemetryData';
import { Activity, Compass, Radio, RefreshCw, AlertCircle, Loader2 } from 'lucide-react';

export interface LiveGForceTelemetryChartProps {
  telemetryData?: TelemetryDataState;
  telemetryLoading?: boolean;
  telemetryRefreshing?: boolean;
  telemetryError?: string | null;
  onRefreshTelemetry?: () => Promise<void>;
}

export const LiveGForceTelemetryChart: React.FC<LiveGForceTelemetryChartProps> = ({
  telemetryData,
  telemetryLoading,
  telemetryRefreshing,
  telemetryError,
  onRefreshTelemetry,
}) => {
  const { telemetrySamples, thresholds, sampleRateHz, operatingMode, liveConnectionDetails, gatewayConfig } =
    usePhysicalAi();

  // Fallback hook instance only when parent doesn't pass telemetry props
  const fallbackHook = useTelemetryData({
    mode: operatingMode,
    pollIntervalMs: gatewayConfig?.pollingIntervalMs || 2500,
    enabled: telemetryData === undefined,
  });

  const activeData = telemetryData ?? fallbackHook.data;
  const loading = telemetryLoading ?? fallbackHook.loading;
  const isRefreshing = telemetryRefreshing ?? fallbackHook.isRefreshing;
  const error = telemetryError !== undefined ? telemetryError : fallbackHook.error;
  const refresh = onRefreshTelemetry ?? fallbackHook.refresh;

  const routineThreshold = thresholds.routine_handling_max_g || 1.4;
  const criticalThreshold = thresholds.critical_impact_threshold_g || 2.5;

  const chartSamples = useMemo(() => {
    if (operatingMode === 'live') {
      return activeData.accelerationPoints.length > 0 ? activeData.accelerationPoints : telemetrySamples;
    }
    return telemetrySamples.length > 0 ? telemetrySamples : activeData.accelerationPoints;
  }, [operatingMode, activeData.accelerationPoints, telemetrySamples]);

  const hasSamples = chartSamples.length > 0;
  const currentSample = hasSamples ? chartSamples[chartSamples.length - 1] : null;
  const effectiveSampleRateHz =
    operatingMode === 'live' && activeData.sampleRateHz ? activeData.sampleRateHz : sampleRateHz;

  const peakG = useMemo(() => {
    if (chartSamples.length === 0) return null;
    return Math.max(...chartSamples.map((s) => s.totalG));
  }, [chartSamples]);

  const peakJerk = useMemo(() => {
    if (chartSamples.length === 0) return null;
    return Math.max(...chartSamples.map((s) => s.jerk));
  }, [chartSamples]);

  const chartHeight = 160;
  const chartWidth = 500;
  const maxScaleG = 3.5;

  const points = useMemo(() => {
    const samples = chartSamples.slice(-40);
    if (samples.length < 2) return '';

    return samples
      .map((s, idx) => {
        const x = (idx / (samples.length - 1)) * chartWidth;
        const normalizedG = Math.min(s.totalG, maxScaleG);
        const y = chartHeight - (normalizedG / maxScaleG) * chartHeight;
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');
  }, [chartSamples]);

  const getYCoord = (valG: number) => {
    const clamped = Math.min(valG, maxScaleG);
    return chartHeight - (clamped / maxScaleG) * chartHeight;
  };

  const emptyMessage =
    operatingMode === 'live'
      ? !liveConnectionDetails.gatewayConfigured
        ? 'NOT CONFIGURED — No live data available.'
        : error
        ? `OFFLINE — ${error}`
        : !liveConnectionDetails.gatewayConnected
        ? 'OFFLINE — No live data available.'
        : !activeData.hasAccelStream && !liveConnectionDetails.hasAccelStream
        ? 'WAITING FOR DATA — No live data available.'
        : 'No live data available.'
      : 'Waiting for sensor samples...';

  return (
    <div className="bg-white dark:bg-[#0d1629] border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 shadow-sm">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <Activity className="w-4 h-4 text-cyan-500 shrink-0" />
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 uppercase tracking-wider">
              Live Acceleration &amp; Jerk
            </h3>
            <span className="px-2 py-0.5 rounded bg-cyan-50 dark:bg-cyan-950/60 border border-cyan-200 dark:border-cyan-800 font-mono text-[10px] font-bold text-cyan-700 dark:text-cyan-300">
              Live Telemetry
            </span>
            {activeData.gatewayMac && (
              <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono text-[10px] text-slate-600 dark:text-slate-300">
                GW {activeData.gatewayMac}
              </span>
            )}
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {operatingMode === 'demo'
              ? `KKM S5 (~${effectiveSampleRateHz.toFixed(1)} Hz) • 400 Hz event windows (g)`
              : hasSamples
              ? `KKM S5 (~${effectiveSampleRateHz.toFixed(1)} Hz)`
              : liveConnectionDetails.gatewayStatus}
          </p>
        </div>

        {/* Legend & Manual Refresh */}
        <div className="flex items-center gap-3 text-[11px] font-medium text-slate-600 dark:text-slate-400 flex-wrap shrink-0">
          <div className="flex items-center gap-1.5">
            <span className="w-2.5 h-0.5 bg-emerald-500"></span>
            <span>&lt;{routineThreshold.toFixed(2)}g</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-2.5 h-0.5 bg-amber-500"></span>
            <span>
              {routineThreshold.toFixed(2)}-{criticalThreshold.toFixed(2)}g
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-2.5 h-0.5 bg-rose-500"></span>
            <span>&ge;{criticalThreshold.toFixed(2)}g</span>
          </div>
          <button
            type="button"
            onClick={() => {
              void refresh();
            }}
            disabled={isRefreshing || loading}
            className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 hover:bg-slate-100 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-mono text-[10px] inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
            title="Refresh BLE telemetry snapshot and history"
          >
            <RefreshCw className={`w-3 h-3 text-cyan-600 dark:text-cyan-400 ${isRefreshing || loading ? 'animate-spin' : ''}`} />
            <span>{isRefreshing ? 'Syncing' : 'Refresh'}</span>
          </button>
        </div>
      </div>

      {/* Inline Error Alert */}
      {error && (
        <div
          role="alert"
          className="mb-4 px-3 py-2 rounded-lg bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200 text-xs flex items-center justify-between gap-3"
        >
          <div className="flex items-center gap-2 min-w-0">
            <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
            <span className="truncate font-mono text-[11px]">{error}</span>
          </div>
          <button
            type="button"
            onClick={() => {
              void refresh();
            }}
            className="px-2.5 py-1 rounded bg-rose-600 hover:bg-rose-500 text-white font-semibold text-[11px] shrink-0 cursor-pointer"
          >
            Retry
          </button>
        </div>
      )}

      {/* Metrics Row */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-4">
        <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800">
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            <span>Magnitude</span>
          </div>
          <div className="text-xl font-bold font-mono text-slate-900 dark:text-slate-100 mt-1 tabular-nums">
            {currentSample ? (
              <>
                {currentSample.totalG.toFixed(2)} <span className="text-xs font-sans text-slate-400">g</span>
              </>
            ) : (
              <span className="text-slate-400">--</span>
            )}
          </div>
          <div className="text-[10px] text-slate-500 mt-0.5 tabular-nums">
            {currentSample
              ? `X: ${currentSample.x.toFixed(2)} | Y: ${currentSample.y.toFixed(2)} | Z: ${currentSample.z.toFixed(2)}`
              : 'X: -- | Y: -- | Z: --'}
          </div>
        </div>

        <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800">
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 flex items-center justify-between">
            <span>Peak G-Force</span>
            {peakG !== null ? (
              <span
                className={`text-[10px] font-semibold px-1.5 py-0.2 rounded ${
                  peakG >= criticalThreshold
                    ? 'bg-rose-100 dark:bg-rose-950 text-rose-600'
                    : 'bg-emerald-100 dark:bg-emerald-950 text-emerald-600'
                }`}
              >
                {peakG >= criticalThreshold ? 'BREACH' : 'NOMINAL'}
              </span>
            ) : (
              <span className="text-[10px] font-semibold px-1.5 py-0.2 rounded bg-slate-200 dark:bg-slate-800 text-slate-500">
                NO DATA
              </span>
            )}
          </div>
          <div
            className={`text-xl font-bold font-mono mt-1 tabular-nums ${
              peakG !== null && peakG >= criticalThreshold
                ? 'text-rose-600 dark:text-rose-400'
                : 'text-slate-900 dark:text-slate-100'
            }`}
          >
            {peakG !== null ? (
              <>
                {peakG.toFixed(2)} <span className="text-xs font-sans text-slate-400">g</span>
              </>
            ) : (
              <span className="text-slate-400">--</span>
            )}
          </div>
          <div className="text-[10px] text-slate-500 mt-0.5">Session peak</div>
        </div>

        <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800">
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            <span>Jerk Rate</span>
          </div>
          <div className="text-xl font-bold font-mono text-cyan-600 dark:text-cyan-400 mt-1 tabular-nums">
            {currentSample ? (
              <>
                {currentSample.jerk.toFixed(1)} <span className="text-xs font-sans text-slate-400">g/s</span>
              </>
            ) : (
              <span className="text-slate-400">--</span>
            )}
          </div>
          <div className="text-[10px] text-slate-500 mt-0.5 tabular-nums">
            Peak: {peakJerk !== null ? `${peakJerk.toFixed(1)} g/s` : '--'}
          </div>
        </div>

        <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800">
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 flex items-center justify-between">
            <span>Orientation Tilt</span>
            <Compass className="w-3.5 h-3.5 text-slate-400" />
          </div>
          <div className="text-xl font-bold font-mono text-slate-900 dark:text-slate-100 mt-1 tabular-nums">
            {currentSample ? (
              `${Math.max(Math.abs(currentSample.pitch), Math.abs(currentSample.roll)).toFixed(1)}°`
            ) : (
              <span className="text-slate-400">--</span>
            )}
          </div>
          <div className="text-[10px] text-slate-500 mt-0.5 tabular-nums">
            {currentSample
              ? `Pitch: ${currentSample.pitch.toFixed(1)}° | Roll: ${currentSample.roll.toFixed(1)}°`
              : 'Pitch: -- | Roll: --'}
          </div>
        </div>
      </div>

      {/* SVG Waveform Chart */}
      <div className="relative w-full h-40 bg-slate-50 dark:bg-slate-950 rounded-lg overflow-hidden border border-slate-200 dark:border-slate-800 p-2">
        <svg viewBox={`0 0 ${chartWidth} ${chartHeight}`} preserveAspectRatio="none" className="w-full h-full overflow-visible">
          {/* Grid lines */}
          <line x1="0" y1={getYCoord(1.0)} x2={chartWidth} y2={getYCoord(1.0)} stroke="#334155" strokeWidth="0.8" strokeDasharray="3 3" />
          <line x1="0" y1={getYCoord(routineThreshold)} x2={chartWidth} y2={getYCoord(routineThreshold)} stroke="#10b981" strokeWidth="0.8" strokeDasharray="2 2" />
          <line x1="0" y1={getYCoord(criticalThreshold)} x2={chartWidth} y2={getYCoord(criticalThreshold)} stroke="#f43f5e" strokeWidth="1" strokeDasharray="4 2" />

          {/* Area fill */}
          {points && <polygon points={`0,${chartHeight} ${points} ${chartWidth},${chartHeight}`} fill="rgba(6, 182, 212, 0.12)" />}

          {/* Line waveform */}
          {points && (
            <polyline
              points={points}
              fill="none"
              stroke="#06b6d4"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}
        </svg>

        {!hasSamples && (
          <div className="absolute inset-0 flex items-center justify-center px-6 text-center bg-slate-50/75 dark:bg-slate-950/75">
            <div className="flex flex-col items-center gap-1.5 max-w-md">
              {loading ? (
                <>
                  <Loader2 className="w-5 h-5 text-cyan-500 animate-spin" />
                  <p className="text-xs font-medium text-slate-600 dark:text-slate-300">
                    Loading telemetry...
                  </p>
                </>
              ) : (
                <>
                  <Radio className="w-5 h-5 text-slate-400" />
                  <p className="text-xs font-medium text-slate-600 dark:text-slate-300">{emptyMessage}</p>
                </>
              )}
            </div>
          </div>
        )}

        {/* Dynamic G Labels inside Chart */}
        <div className="absolute top-2 left-3 flex flex-col gap-1 text-[10px] font-mono pointer-events-none select-none">
          <span className="text-rose-500 dark:text-rose-400 font-bold">Critical: {criticalThreshold.toFixed(2)}g</span>
          <span className="text-emerald-600 dark:text-emerald-400">Nominal: {routineThreshold.toFixed(2)}g</span>
          <span className="text-slate-500">Baseline: 1.00g</span>
        </div>

        <div className="absolute bottom-2 right-3 text-[10px] font-mono text-slate-500 pointer-events-none select-none flex items-center gap-2">
          {activeData.history?.count !== undefined && (
            <>
              <span>Batches: {activeData.history.count}</span>
              <span>&bull;</span>
            </>
          )}
          <span>{hasSamples ? `${Math.min(chartSamples.length, 40)} samples` : 'No samples'}</span>
        </div>
      </div>
    </div>
  );
};
