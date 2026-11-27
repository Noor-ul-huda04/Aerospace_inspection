import { AccelSample } from '../types/d2Handling';

export type TelemetryOperatingMode = 'demo' | 'live';

export interface BleDeviceTelemetry {
  dmac: string;
  first_type?: number;
  types?: number[];
  rssi: number;
  last_time?: number;
  vbatt_mv?: number;
  battery_pct?: number;
  temp_c?: number;
  adv_cnt?: number;
  sec_cnt?: number;
  uuid?: string;
  major_id?: number;
  minor_id?: number;
  is_kkm?: boolean;
  has_accel?: boolean;
  accel_x?: number;
  accel_y?: number;
  accel_z?: number;
  packet_count?: number;
}

export interface LatestBleTelemetryResponse {
  success: boolean;
  gateway_connected?: boolean;
  error?: string;
  source?: string;
  method_used: 'GET' | string;
  upstream_url?: string;
  gateway_mac: string | null;
  received_at?: string;
  sample_rate_hz?: number;
  low_rate_warning?: string;
  total_packets?: number;
  unique_devices_count: number;
  kkm_sensor_count?: number;
  has_accel_stream?: boolean;
  devices: BleDeviceTelemetry[];
  mode: TelemetryOperatingMode | string;
}

export interface BleTelemetryHistoryBatch {
  received_at?: string;
  gmac?: string;
  packet_count?: number;
  data?: {
    gmac?: string;
    obj?: Array<Record<string, any>>;
  };
  [key: string]: any;
}

export interface BleTelemetryHistoryResponse {
  success: boolean;
  source?: string;
  method_used: 'GET' | string;
  upstream_url?: string;
  error?: string;
  count: number;
  max_records_retained?: number;
  data: BleTelemetryHistoryBatch[];
  mode: TelemetryOperatingMode | string;
}

export interface AccelerationDataPoint extends AccelSample {
  deviceMac?: string;
  rssi?: number;
  batteryPct?: number;
  sourceMode: TelemetryOperatingMode | string;
}

function normalizeAxisToG(raw: number): number {
  if (!Number.isFinite(raw)) return 0;
  return Math.abs(raw) > 20 ? Number((raw / 1000).toFixed(4)) : Number(raw.toFixed(4));
}

function computeDerivedMetrics(
  x: number,
  y: number,
  z: number,
  timestamp: number,
  prevSample?: AccelSample | null
): AccelSample {
  const totalG = Number(Math.sqrt(x * x + y * y + z * z).toFixed(4));
  const pitch = Number((Math.atan2(x, Math.sqrt(y * y + z * z)) * (180 / Math.PI)).toFixed(2));
  const roll = Number((Math.atan2(y, Math.sqrt(x * x + z * z)) * (180 / Math.PI)).toFixed(2));
  let jerk = 0;
  if (prevSample) {
    const dt = Math.max(0.0025, (timestamp - prevSample.timestamp) / 1000);
    if (dt < 10) {
      jerk = Number((Math.abs(totalG - prevSample.totalG) / dt).toFixed(3));
    }
  }
  return {
    x,
    y,
    z,
    totalG,
    jerk,
    pitch,
    roll,
    timestamp,
  };
}

/**
 * Fetches latest BLE telemetry snapshot via backend proxy (GET only).
 */
export async function fetchLatestBleTelemetry(
  mode: TelemetryOperatingMode = 'live',
  signal?: AbortSignal
): Promise<LatestBleTelemetryResponse> {
  const res = await fetch(`/api/gateway/ble/telemetry/latest?mode=${encodeURIComponent(mode)}`, {
    method: 'GET',
    headers: { Accept: 'application/json' },
    signal,
  });

  let payload: any = null;
  try {
    payload = await res.json();
  } catch {
    throw new Error(`Invalid JSON returned by /api/gateway/ble/telemetry/latest (HTTP ${res.status})`);
  }

  if (!res.ok || !payload?.success) {
    throw new Error(payload?.error || `Gateway telemetry request failed (HTTP ${res.status})`);
  }

  return payload as LatestBleTelemetryResponse;
}

/**
 * Fetches buffered BLE telemetry history via backend proxy (GET only).
 */
export async function fetchBleTelemetryHistory(
  mode: TelemetryOperatingMode = 'live',
  signal?: AbortSignal
): Promise<BleTelemetryHistoryResponse> {
  const res = await fetch(`/api/gateway/ble/telemetry/history?mode=${encodeURIComponent(mode)}`, {
    method: 'GET',
    headers: { Accept: 'application/json' },
    signal,
  });

  let payload: any = null;
  try {
    payload = await res.json();
  } catch {
    throw new Error(`Invalid JSON returned by /api/gateway/ble/telemetry/history (HTTP ${res.status})`);
  }

  if (!res.ok || !payload?.success) {
    throw new Error(payload?.error || `Gateway history request failed (HTTP ${res.status})`);
  }

  return payload as BleTelemetryHistoryResponse;
}

/**
 * Extracts chronological triaxial acceleration points from latest + history gateway responses.
 * Strictly uses genuine sensor coordinates when present; returns empty array if none exist.
 */
export function extractAccelerationPoints(
  latest: LatestBleTelemetryResponse | null,
  history: BleTelemetryHistoryResponse | null,
  mode: TelemetryOperatingMode
): AccelerationDataPoint[] {
  const points: AccelerationDataPoint[] = [];

  // 1. Parse historical batches from oldest to newest
  const batches = Array.isArray(history?.data) ? [...history.data] : [];
  batches.sort((a, b) => {
    const ta = a.received_at ? new Date(a.received_at).getTime() : 0;
    const tb = b.received_at ? new Date(b.received_at).getTime() : 0;
    return ta - tb;
  });

  for (const batch of batches) {
    const objs = Array.isArray(batch?.data?.obj) ? batch.data.obj : [];
    const batchTs = batch.received_at ? new Date(batch.received_at).getTime() : mode === 'live' ? null : Date.now();

    for (let idx = 0; idx < objs.length; idx++) {
      const item = objs[idx];
      const rawX = item.x0 ?? item.acc_x ?? item.accX ?? item.accel_x;
      const rawY = item.y0 ?? item.acc_y ?? item.accY ?? item.accel_y;
      const rawZ = item.z0 ?? item.acc_z ?? item.accZ ?? item.accel_z;
      if (rawX === undefined || rawY === undefined || rawZ === undefined) continue;

      const x = normalizeAxisToG(Number(rawX));
      const y = normalizeAxisToG(Number(rawY));
      const z = normalizeAxisToG(Number(rawZ));
      const itemTs = item.time
        ? Number(item.time) > 1e12
          ? Number(item.time)
          : Number(item.time) * 1000
        : batchTs !== null
        ? batchTs + idx
        : null;
      if (itemTs === null || !Number.isFinite(itemTs)) continue;
      const prev = points.length > 0 ? points[points.length - 1] : null;
      const sample = computeDerivedMetrics(x, y, z, itemTs, prev);
      const battPct =
        item.vbatt !== undefined
          ? Math.min(100, Math.max(0, Math.round(((Number(item.vbatt) - 2600) / 450) * 100)))
          : undefined;

      points.push({
        ...sample,
        deviceMac: item.dmac,
        rssi: typeof item.rssi === 'number' ? item.rssi : undefined,
        batteryPct: battPct,
        sourceMode: mode,
      });
    }
  }

  // 2. Append latest snapshot devices that contain triaxial accelerometer fields
  const latestDevices = Array.isArray(latest?.devices) ? latest.devices : [];
  const latestTsBase = latest?.received_at ? new Date(latest.received_at).getTime() : mode === 'live' ? null : Date.now();
  for (const dev of latestDevices) {
    if (
      dev.has_accel &&
      dev.accel_x !== undefined &&
      dev.accel_y !== undefined &&
      dev.accel_z !== undefined
    ) {
      const x = normalizeAxisToG(Number(dev.accel_x));
      const y = normalizeAxisToG(Number(dev.accel_y));
      const z = normalizeAxisToG(Number(dev.accel_z));
      const ts = dev.last_time
        ? dev.last_time > 1e12
          ? dev.last_time
          : dev.last_time * 1000
        : latestTsBase;
      if (ts === null || !Number.isFinite(ts)) continue;
      const duplicate = points.some((p) => p.deviceMac === dev.dmac && p.timestamp === ts);
      if (!duplicate) {
        const prev = points.length > 0 ? points[points.length - 1] : null;
        const sample = computeDerivedMetrics(x, y, z, ts, prev);
        points.push({
          ...sample,
          deviceMac: dev.dmac,
          rssi: dev.rssi,
          batteryPct: dev.battery_pct,
          sourceMode: mode,
        });
      }
    }
  }

  return points.slice(-60);
}
