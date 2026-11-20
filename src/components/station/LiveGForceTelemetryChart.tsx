import React, { useMemo } from 'react';
import { usePhysicalAi } from '../../context/AerospaceContext';
import { Activity, HelpCircle, Compass, Radio } from 'lucide-react';

export const LiveGForceTelemetryChart: React.FC = () => {
  const { telemetrySamples, thresholds, sampleRateHz, operatingMode, liveConnectionDetails } = usePhysicalAi();

  const routineThreshold = thresholds.routine_handling_max_g || 1.4;
  const criticalThreshold = thresholds.critical_impact_threshold_g || 2.5;

  const hasSamples = telemetrySamples.length > 0;
  const currentSample = hasSamples ? telemetrySamples[telemetrySamples.length - 1] : null;

  const peakG = useMemo(() => {
    if (telemetrySamples.length === 0) return null;
    return Math.max(...telemetrySamples.map((s) => s.totalG));
  }, [telemetrySamples]);

  const peakJerk = useMemo(() => {
    if (telemetrySamples.length === 0) return null;
    return Math.max(...telemetrySamples.map((s) => s.jerk));
  }, [telemetrySamples]);

  const chartHeight = 160;
  const chartWidth = 500;
  const maxScaleG = 3.5;

  const points = useMemo(() => {
    const samples = telemetrySamples.slice(-40);
    if (samples.length < 2) return '';

    return samples
      .map((s, idx) => {
        const x = (idx / (samples.length - 1)) * chartWidth;
        const normalizedG = Math.min(s.totalG, maxScaleG);
        const y = chartHeight - (normalizedG / maxScaleG) * chartHeight;
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');
  }, [telemetrySamples]);

  const getYCoord = (valG: number) => {
    const clamped = Math.min(valG, maxScaleG);
    return chartHeight - (clamped / maxScaleG) * chartHeight;
  };

  const emptyMessage =
    operatingMode === 'live'
      ? liveConnectionDetails.gatewayConnected && !liveConnectionDetails.hasAccelStream
        ? 'Live BLE Gateway connected, but connected beacons are not transmitting triaxial accelerometer frames (x0/y0/z0).'
        : 'No live acceleration telemetry stream received.'
      : 'Waiting for simulated sensor samples...';

  return (
    <div className="bg-white dark:bg-[#0d1629] border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 shadow-sm">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
        <div>
          <div className="flex items-center gap-2">
            <Activity className="w-4 h-4 text-cyan-500" />
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 uppercase tracking-wider">
              Real-Time Dynamic Acceleration &amp; Jerk Stream
            </h3>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {operatingMode === 'demo'
              ? `Demo Mode: KKM S5 (~${sampleRateHz.toFixed(1)} Hz) — short impact peaks may be missed; inspection-grade decision unavailable. High-rate classification uses 400 Hz windows (unit: g).`
              : hasSamples
              ? `Live Mode: KKM S5 (~${sampleRateHz.toFixed(1)} Hz) — short impact peaks may be missed; inspection-grade decision unavailable.`
              : 'Live Mode: Awaiting genuine triaxial accelerometer frames (x0/y0/z0) from connected sensor.'}
          </p>
        </div>

        {/* Legend */}
        <div className="flex items-center gap-3 text-[11px] font-medium text-slate-600 dark:text-slate-400 flex-wrap">
          <div className="flex items-center gap-1.5">
            <span className="w-2.5 h-0.5 bg-emerald-500"></span>
            <span>Routine (&lt;{routineThreshold.toFixed(2)}G)</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-2.5 h-0.5 bg-amber-500"></span>
            <span>
              Moderate ({routineThreshold.toFixed(2)}-{criticalThreshold.toFixed(2)}G)
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-2.5 h-0.5 bg-rose-500"></span>
            <span>Critical (&ge;{criticalThreshold.toFixed(2)}G)</span>
          </div>
        </div>
      </div>

      {/* Metrics Row */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-4">
        <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800">
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 flex items-center justify-between">
            <span>Magnitude Vector</span>
            <div className="group relative cursor-help">
              <HelpCircle className="w-3.5 h-3.5 text-slate-400" />
              <div className="absolute bottom-full right-0 mb-1 hidden group-hover:block w-48 p-2 rounded bg-slate-900 text-[10px] text-slate-200 shadow-lg z-20">
                Vector magnitude sqrt(x² + y² + z²). 1.00G is nominal Earth gravity.
              </div>
            </div>
          </div>
          <div className="text-xl font-bold font-mono text-slate-900 dark:text-slate-100 mt-1">
            {currentSample ? (
              <>
                {currentSample.totalG.toFixed(2)} <span className="text-xs font-sans text-slate-400">G</span>
              </>
            ) : (
              <span className="text-slate-400">--</span>
            )}
          </div>
          <div className="text-[10px] text-slate-500 mt-0.5">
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
            className={`text-xl font-bold font-mono mt-1 ${
              peakG !== null && peakG >= criticalThreshold
                ? 'text-rose-600 dark:text-rose-400'
                : 'text-slate-900 dark:text-slate-100'
            }`}
          >
            {peakG !== null ? (
              <>
                {peakG.toFixed(2)} <span className="text-xs font-sans text-slate-400">G</span>
              </>
            ) : (
              <span className="text-slate-400">--</span>
            )}
          </div>
          <div className="text-[10px] text-slate-500 mt-0.5">Session peak registered</div>
        </div>

        <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800">
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 flex items-center justify-between">
            <span>Dynamic Jerk Rate</span>
            <div className="group relative cursor-help">
              <HelpCircle className="w-3.5 h-3.5 text-slate-400" />
              <div className="absolute bottom-full right-0 mb-1 hidden group-hover:block w-48 p-2 rounded bg-slate-900 text-[10px] text-slate-200 shadow-lg z-20">
                Rate of change of acceleration (dG/dt). Sharp impacts cause sudden spikes &gt;12.0 G/s.
              </div>
            </div>
          </div>
          <div className="text-xl font-bold font-mono text-cyan-600 dark:text-cyan-400 mt-1">
            {currentSample ? (
              <>
                {currentSample.jerk.toFixed(1)} <span className="text-xs font-sans text-slate-400">G/s</span>
              </>
            ) : (
              <span className="text-slate-400">--</span>
            )}
          </div>
          <div className="text-[10px] text-slate-500 mt-0.5">
            Peak jerk: {peakJerk !== null ? `${peakJerk.toFixed(1)} G/s` : '--'}
          </div>
        </div>

        <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800">
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 flex items-center justify-between">
            <span>Orientation Tilt</span>
            <Compass className="w-3.5 h-3.5 text-slate-400" />
          </div>
          <div className="text-xl font-bold font-mono text-slate-900 dark:text-slate-100 mt-1">
            {currentSample ? (
              `${Math.max(Math.abs(currentSample.pitch), Math.abs(currentSample.roll)).toFixed(1)}°`
            ) : (
              <span className="text-slate-400">--</span>
            )}
          </div>
          <div className="text-[10px] text-slate-500 mt-0.5">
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
              <Radio className="w-5 h-5 text-slate-400" />
              <p className="text-xs font-medium text-slate-600 dark:text-slate-300">{emptyMessage}</p>
            </div>
          </div>
        )}

        {/* Dynamic G Labels inside Chart */}
        <div className="absolute top-2 left-3 flex flex-col gap-1 text-[10px] font-mono pointer-events-none select-none">
          <span className="text-rose-500 dark:text-rose-400 font-bold">Critical Limit: {criticalThreshold.toFixed(2)}G</span>
          <span className="text-emerald-600 dark:text-emerald-400">Nominal Limit: {routineThreshold.toFixed(2)}G</span>
          <span className="text-slate-500">Gravity Baseline: 1.00G</span>
        </div>

        <div className="absolute bottom-2 right-3 text-[10px] font-mono text-slate-500 pointer-events-none select-none">
          {hasSamples ? 'Window: Last 40 beacon packets' : 'No samples'}
        </div>
      </div>
    </div>
  );
};
