import { useState, useEffect, useCallback, useRef } from 'react';
import {
  fetchLatestBleTelemetry,
  fetchBleTelemetryHistory,
  extractAccelerationPoints,
  TelemetryOperatingMode,
  LatestBleTelemetryResponse,
  BleTelemetryHistoryResponse,
  BleDeviceTelemetry,
  AccelerationDataPoint,
} from '../services/telemetryApi';

export interface TelemetryDataState {
  latest: LatestBleTelemetryResponse | null;
  history: BleTelemetryHistoryResponse | null;
  devices: BleDeviceTelemetry[];
  accelerationPoints: AccelerationDataPoint[];
  gatewayMac: string | null;
  sampleRateHz: number;
  lowRateWarning: string | null;
  hasAccelStream: boolean;
  lastUpdatedAt: string | null;
}

export interface UseTelemetryDataOptions {
  mode?: TelemetryOperatingMode;
  pollIntervalMs?: number;
  enabled?: boolean;
  maxPoints?: number;
  includeHistory?: boolean;
}

export interface UseTelemetryDataResult {
  data: TelemetryDataState;
  loading: boolean;
  isRefreshing: boolean;
  error: string | null;
  refresh: () => Promise<void>;
}

const INITIAL_DATA_STATE: TelemetryDataState = {
  latest: null,
  history: null,
  devices: [],
  accelerationPoints: [],
  gatewayMac: null,
  sampleRateHz: 0,
  lowRateWarning: null,
  hasAccelStream: false,
  lastUpdatedAt: null,
};

export function mergeAccelerationBuffer(
  existing: AccelerationDataPoint[],
  incoming: AccelerationDataPoint[],
  maxPoints: number = 60
): AccelerationDataPoint[] {
  if (incoming.length === 0) return existing.slice(-maxPoints);

  const seen = new Set(existing.map((p) => `${p.deviceMac || 'STATION'}:${p.timestamp}:${p.totalG}`));
  const merged = [...existing];
  for (const pt of incoming) {
    const key = `${pt.deviceMac || 'STATION'}:${pt.timestamp}:${pt.totalG}`;
    if (!seen.has(key)) {
      seen.add(key);
      merged.push(pt);
    }
  }
  merged.sort((a, b) => a.timestamp - b.timestamp);
  return merged.slice(-maxPoints);
}

/**
 * Custom React hook providing loading, error, and real-time BLE acceleration telemetry states
 * backed by the /api/gateway/ble/telemetry/latest and /history API utility functions.
 */
export function useTelemetryData(options: UseTelemetryDataOptions = {}): UseTelemetryDataResult {
  const {
    mode = 'live',
    pollIntervalMs = 2500,
    enabled = true,
    maxPoints = 60,
    includeHistory = true,
  } = options;

  const [data, setData] = useState<TelemetryDataState>(INITIAL_DATA_STATE);
  const [loading, setLoading] = useState<boolean>(enabled);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const activeModeRef = useRef<TelemetryOperatingMode>(mode);
  const hasLoadedOnceRef = useRef<boolean>(false);
  const abortControllerRef = useRef<AbortController | null>(null);

  // Clear buffered points whenever operating mode switches so demo & live never mix
  useEffect(() => {
    activeModeRef.current = mode;
    hasLoadedOnceRef.current = false;
    setData(INITIAL_DATA_STATE);
    setError(null);
    if (enabled) {
      setLoading(true);
    }
  }, [mode, enabled]);

  const loadTelemetry = useCallback(async () => {
    if (!enabled) return;

    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    const controller = new AbortController();
    abortControllerRef.current = controller;
    const requestMode = mode;

    if (!hasLoadedOnceRef.current) {
      setLoading(true);
    } else {
      setIsRefreshing(true);
    }

    try {
      const [latestRes, historyRes] = await Promise.all([
        fetchLatestBleTelemetry(requestMode, controller.signal),
        includeHistory
          ? fetchBleTelemetryHistory(requestMode, controller.signal).catch(() => null)
          : Promise.resolve(null),
      ]);

      if (controller.signal.aborted || activeModeRef.current !== requestMode) {
        return;
      }

      const extracted = extractAccelerationPoints(latestRes, historyRes, requestMode);

      setData((prev) => ({
        latest: latestRes,
        history: historyRes ?? prev.history,
        devices: Array.isArray(latestRes.devices) ? latestRes.devices : [],
        accelerationPoints: mergeAccelerationBuffer(prev.accelerationPoints, extracted, maxPoints),
        gatewayMac: latestRes.gateway_mac ?? null,
        sampleRateHz: latestRes.sample_rate_hz ?? 0,
        lowRateWarning: latestRes.low_rate_warning ?? null,
        hasAccelStream: Boolean(
          latestRes.has_accel_stream ||
            latestRes.devices?.some((d) => d.has_accel) ||
            extracted.length > 0
        ),
        lastUpdatedAt: latestRes.received_at || null,
      }));

      setError(null);
      hasLoadedOnceRef.current = true;
    } catch (err: any) {
      if (err?.name === 'AbortError' || controller.signal.aborted) {
        return;
      }
      if (activeModeRef.current !== requestMode) {
        return;
      }
      if (requestMode === 'live') {
        setData(INITIAL_DATA_STATE);
      }
      setError(err?.message || 'Failed to retrieve real-time BLE telemetry from gateway.');
      hasLoadedOnceRef.current = true;
    } finally {
      if (!controller.signal.aborted && activeModeRef.current === requestMode) {
        setLoading(false);
        setIsRefreshing(false);
      }
    }
  }, [enabled, mode, includeHistory, maxPoints]);

  useEffect(() => {
    if (!enabled) {
      setLoading(false);
      setIsRefreshing(false);
      return;
    }

    loadTelemetry();

    const safeInterval = Math.max(500, pollIntervalMs);
    const timer = setInterval(() => {
      loadTelemetry();
    }, safeInterval);

    return () => {
      clearInterval(timer);
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
    };
  }, [enabled, pollIntervalMs, loadTelemetry]);

  return {
    data,
    loading,
    isRefreshing,
    error,
    refresh: loadTelemetry,
  };
}
