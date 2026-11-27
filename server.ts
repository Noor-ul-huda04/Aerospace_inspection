import dotenv from 'dotenv';
dotenv.config();
dotenv.config({ path: '.env.example' });

import fs from 'node:fs';
import { performance } from 'node:perf_hooks';
import express from 'express';
import http from 'node:http';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer, WebSocket } from 'ws';
import { requireAuth, AuthRequest } from './src/middleware/auth.ts';
import {
  getOrCreateUser,
  cleanupSeededDemoRows,
  getComponents as dbGetComponents,
  getComponentById as dbGetComponentById,
  insertComponent as dbInsertComponent,
  updateComponent as dbUpdateComponent,
  deleteComponent as dbDeleteComponent,
  getGateways as dbGetGateways,
  getBeacons as dbGetBeacons,
  insertTelemetry as dbInsertTelemetry,
  getLatestTelemetry as dbGetLatestTelemetry,
  insertHandlingEvent as dbInsertHandlingEvent,
  getHandlingEvents as dbGetHandlingEvents,
  insertAiInspection as dbInsertAiInspection,
  getAiInspections as dbGetAiInspections,
  insertInspectionReview as dbInsertInspectionReview,
  getInspectionReviews as dbGetInspectionReviews,
  getAuditLogs as dbGetAuditLogs,
  getDatabaseMetrics,
} from './src/db/queries.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function loadJsonFileSafe(relPath: string, fallback: any = {}) {
  try {
    const abs = path.join(__dirname, relPath);
    return JSON.parse(fs.readFileSync(abs, 'utf-8'));
  } catch {
    return fallback;
  }
}

function getD2Policy() {
  return loadJsonFileSafe('config/d2_policy.json', {});
}

const app = express();
const PORT = 3000;

app.use(express.json({ limit: '25mb' }));

// Clean up legacy auto-seeded demo rows so PostgreSQL contains real records only
cleanupSeededDemoRows().catch((e) => console.warn('Database cleanup note:', e.message));

// Authentication synchronization endpoint
app.post('/api/auth/sync', requireAuth, async (req: AuthRequest, res) => {
  try {
    if (!req.user?.uid || !req.user?.email) {
      return res.status(400).json({ error: 'Invalid user payload' });
    }
    const user = await getOrCreateUser(req.user.uid, req.user.email);
    res.json({ status: 'SUCCESS', user });
  } catch (error: any) {
    console.error('Failed to sync user:', error);
    res.status(500).json({ error: error.message || 'Failed to sync user' });
  }
});

/**
 * Executes Python bridge script and returns JSON
 */
function callPythonBridge(action: string, payload: any = {}): Promise<any> {
  return new Promise((resolve) => {
    try {
      const fullPath = path.join(__dirname, 'python', 'api_bridge.py');
      const pyProcess = spawn('python3', [fullPath], {
        env: { ...process.env, PYTHONPATH: __dirname },
      });

      let stdout = '';
      let stderr = '';

      pyProcess.stdout.on('data', (data) => {
        stdout += data.toString();
      });

      pyProcess.stderr.on('data', (data) => {
        stderr += data.toString();
      });

      pyProcess.on('close', (code) => {
        if (code !== 0 && !stdout.trim()) {
          console.warn(`Python bridge ${action} exited with code ${code}. Stderr: ${stderr}`);
          resolve({ error: stderr || `Python exited with code ${code}`, status: 'ERROR' });
          return;
        }

        try {
          const parsed = JSON.parse(stdout.trim());
          resolve(parsed);
        } catch (e) {
          console.warn(`Failed to parse stdout for action ${action}:`, stdout);
          resolve({ error: 'Failed to parse Python response', status: 'ERROR' });
        }
      });

      const bodyInput = { bridge_action: action, ...payload };
      pyProcess.stdin.write(JSON.stringify(bodyInput));
      pyProcess.stdin.end();
    } catch (err: any) {
      console.error(`Failed to execute Python API bridge for ${action}:`, err);
      resolve({ error: err?.message || 'Execution failed', status: 'ERROR' });
    }
  });
}

// -----------------------------------------------------------------------------
// 1. Hardware & GAO / Aperture BLE Gateway Endpoints
// -----------------------------------------------------------------------------

const APERTURE_GATEWAY_BASE = 'https://gateway.apertureventurestudio.com/api/v1/gateway/ble/telemetry';
let gatewayRuntimeConfig = {
  upstreamBaseUrl: process.env.D2_GATEWAY_BASE_URL || APERTURE_GATEWAY_BASE,
  gaoWebhookEndpoint: '/api/gateway/gao-upload',
  pollingIntervalMs: 2500,
  esp32ControllerUrl: process.env.D2_ESP32_URL || '',
  stationId: 'D2-STATION-01',
};

let latestGatewayCache: {
  timestamp: number;
  data: any;
  devices: any[];
} | null = null;

function hasGatewayConfigured(): boolean {
  return Boolean(gatewayRuntimeConfig.upstreamBaseUrl && gatewayRuntimeConfig.upstreamBaseUrl.trim().length > 0);
}

function hasControllerConfigured(): boolean {
  return Boolean(
    (gatewayRuntimeConfig.esp32ControllerUrl && gatewayRuntimeConfig.esp32ControllerUrl.trim().length > 0) ||
      liveControllerState.lastHeartbeatMs > 0
  );
}

/**
 * Fetch latest BLE telemetry from Aperture Venture Studio Gateway (STRICTLY GET METHOD ONLY)
 * In demo mode, returns robust demo telemetry data. In live mode, fetches live telemetry.
 */
app.get('/api/gateway/ble/telemetry/latest', async (req, res) => {
  try {
    const requestedMode = (req.query.mode as string) || currentOperatingMode;
    if (requestedMode === 'demo') {
      const demoDevices = [
        {
          dmac: 'BC5729112233',
          first_type: 8,
          types: [8, 4],
          rssi: -62,
          last_time: Math.floor(Date.now() / 1000),
          vbatt_mv: 3050,
          battery_pct: 88,
          temp_c: 24.5,
          adv_cnt: 1420,
          sec_cnt: 300,
          uuid: '6B6B6D00-0000-0000-0000-000000000001',
          major_id: 100,
          minor_id: 1,
          is_kkm: true,
          packet_count: 12,
        },
        {
          dmac: 'BC5729445566',
          first_type: 8,
          types: [8],
          rssi: -71,
          last_time: Math.floor(Date.now() / 1000),
          vbatt_mv: 2980,
          battery_pct: 73,
          temp_c: 26.2,
          adv_cnt: 890,
          sec_cnt: 150,
          uuid: '6B6B6D00-0000-0000-0000-000000000002',
          major_id: 100,
          minor_id: 2,
          is_kkm: true,
          packet_count: 8,
        },
        {
          dmac: 'AA2233445566',
          first_type: 4,
          types: [4],
          rssi: -55,
          last_time: Math.floor(Date.now() / 1000),
          vbatt_mv: 3100,
          battery_pct: 95,
          temp_c: 23.0,
          adv_cnt: 2300,
          sec_cnt: 500,
          uuid: 'FDA50693-A4E2-4FB1-AFCF-C6EB07647825',
          major_id: 1,
          minor_id: 10,
          is_kkm: false,
          packet_count: 15,
        }
      ];
      return res.json({
        success: true,
        source: 'Aperture Venture Studio Gateway (Demo Mode)',
        method_used: 'GET',
        upstream_url: `${APERTURE_GATEWAY_BASE}/latest`,
        gateway_mac: 'DEMO304A2657',
        received_at: new Date().toISOString(),
        sample_rate_hz: 2.5,
        low_rate_warning: 'short impact peaks may be missed; inspection-grade decision unavailable',
        total_packets: 35,
        unique_devices_count: demoDevices.length,
        kkm_sensor_count: demoDevices.filter(d => d.is_kkm).length,
        devices: demoDevices,
        mode: 'demo',
      });
    }

    if (!hasGatewayConfigured()) {
      return res.status(503).json({
        success: false,
        gateway_connected: false,
        gateway_status: 'NOT CONFIGURED',
        error: 'Gateway URL is not configured.',
        method_used: 'GET',
        devices: [],
        mode: 'live',
      });
    }

    const upstreamUrl = `${gatewayRuntimeConfig.upstreamBaseUrl.replace(/\/$/, '')}/latest`;
    const response = await fetch(upstreamUrl, {
      method: 'GET',
      headers: {
        'Accept': 'application/json',
      },
      signal: AbortSignal.timeout(5000),
    });

    if (!response.ok) {
      return res.status(response.status).json({
        success: false,
        gateway_connected: false,
        error: `Upstream gateway error: ${response.status} ${response.statusText}`,
        method_used: 'GET',
        devices: [],
        mode: 'live',
      });
    }

    const rawText = await response.text();
    let payload: any;
    try {
      payload = JSON.parse(rawText);
    } catch {
      return res.status(502).json({
        success: false,
        gateway_connected: false,
        error: 'Upstream gateway returned non-JSON response',
        method_used: 'GET',
        devices: [],
        mode: 'live',
      });
    }
    const objs = payload?.data?.data?.obj || [];
    const gmac = payload?.data?.data?.gmac || null;
    const receivedAt = payload?.data?.received_at || null;

    // Parse and summarize unique BLE beacon devices strictly from genuine packet fields
    const deviceMap = new Map<string, any>();
    for (const item of objs) {
      const dmac = item.dmac;
      if (!dmac) continue;

      const rawAx = item.x0 ?? item.acc_x ?? item.accX ?? item.accel_x;
      const rawAy = item.y0 ?? item.acc_y ?? item.accY ?? item.accel_y;
      const rawAz = item.z0 ?? item.acc_z ?? item.accZ ?? item.accel_z;
      const hasAccel = rawAx !== undefined && rawAy !== undefined && rawAz !== undefined;
      const normalizeG = (val: number) => (Math.abs(val) > 20 ? Number((val / 1000).toFixed(4)) : Number(val));

      if (!deviceMap.has(dmac)) {
        const vbatt = item.vbatt;
        const battPct = vbatt !== undefined ? Math.min(100, Math.max(0, Math.round(((vbatt - 2600) / 450) * 100))) : undefined;
        deviceMap.set(dmac, {
          dmac,
          first_type: item.type,
          types: [item.type],
          rssi: item.rssi,
          last_time: item.time,
          vbatt_mv: vbatt,
          battery_pct: battPct,
          temp_c: item.temp,
          adv_cnt: item.advCnt,
          sec_cnt: item.secCnt,
          uuid: item.uuid,
          major_id: item.majorID,
          minor_id: item.minorID,
          is_kkm: dmac.startsWith('BC5729') || (item.uuid && String(item.uuid).toUpperCase().includes('6B6B6D')),
          has_accel: hasAccel,
          accel_x: hasAccel ? normalizeG(Number(rawAx)) : undefined,
          accel_y: hasAccel ? normalizeG(Number(rawAy)) : undefined,
          accel_z: hasAccel ? normalizeG(Number(rawAz)) : undefined,
          packet_count: 1,
        });
      } else {
        const dev = deviceMap.get(dmac);
        dev.packet_count++;
        if (!dev.types.includes(item.type)) dev.types.push(item.type);
        if (item.rssi !== undefined) dev.rssi = item.rssi;
        if (item.time !== undefined) dev.last_time = item.time;
        if (item.vbatt !== undefined) {
          dev.vbatt_mv = item.vbatt;
          dev.battery_pct = Math.min(100, Math.max(0, Math.round(((item.vbatt - 2600) / 450) * 100)));
        }
        if (item.temp !== undefined) dev.temp_c = item.temp;
        if (item.uuid && !dev.uuid) {
          dev.uuid = item.uuid;
          dev.major_id = item.majorID;
          dev.minor_id = item.minorID;
        }
        if (hasAccel) {
          dev.has_accel = true;
          dev.accel_x = normalizeG(Number(rawAx));
          dev.accel_y = normalizeG(Number(rawAy));
          dev.accel_z = normalizeG(Number(rawAz));
        }
      }
    }

    const parsedDevices = Array.from(deviceMap.values());
    latestGatewayCache = {
      timestamp: Date.now(),
      data: payload,
      devices: parsedDevices,
    };

    const hasAccelStream = parsedDevices.some(d => d.has_accel);
    res.json({
      success: true,
      gateway_connected: true,
      gateway_status: parsedDevices.length > 0 ? 'ONLINE' : 'WAITING FOR DATA',
      source: 'Aperture Venture Studio Gateway (Live Mode)',
      method_used: 'GET',
      upstream_url: upstreamUrl,
      gateway_mac: gmac,
      received_at: receivedAt,
      sample_rate_hz: hasAccelStream ? 2.5 : 0,
      low_rate_warning: 'short impact peaks may be missed; inspection-grade decision unavailable',
      total_packets: objs.length,
      unique_devices_count: parsedDevices.length,
      kkm_sensor_count: parsedDevices.filter(d => d.is_kkm).length,
      has_accel_stream: hasAccelStream,
      devices: parsedDevices,
      mode: 'live',
    });
  } catch (err: any) {
    console.error('Failed to fetch latest BLE telemetry via GET:', err);
    res.status(502).json({
      success: false,
      gateway_connected: false,
      error: err.message || 'Failed to fetch latest BLE telemetry',
      method_used: 'GET',
      devices: [],
      mode: 'live',
    });
  }
});

/**
 * Fetch historical BLE telemetry from Aperture Venture Studio Gateway (STRICTLY GET METHOD ONLY)
 * In demo mode, returns demo history. In live mode, fetches live history.
 */
app.get('/api/gateway/ble/telemetry/history', async (req, res) => {
  try {
    const requestedMode = (req.query.mode as string) || currentOperatingMode;
    if (requestedMode === 'demo') {
      return res.json({
        success: true,
        source: 'Aperture Venture Studio Gateway (Demo Mode)',
        method_used: 'GET',
        upstream_url: `${APERTURE_GATEWAY_BASE}/history`,
        count: 10,
        max_records_retained: 100,
        data: [
          { received_at: new Date(Date.now() - 30000).toISOString(), gmac: 'DEMO304A2657', packet_count: 12 },
          { received_at: new Date(Date.now() - 60000).toISOString(), gmac: 'DEMO304A2657', packet_count: 15 },
          { received_at: new Date(Date.now() - 90000).toISOString(), gmac: 'DEMO304A2657', packet_count: 8 },
        ],
        mode: 'demo',
      });
    }

    if (!hasGatewayConfigured()) {
      return res.status(503).json({
        success: false,
        gateway_status: 'NOT CONFIGURED',
        error: 'Gateway URL is not configured.',
        method_used: 'GET',
        count: 0,
        data: [],
        mode: 'live',
      });
    }

    const upstreamUrl = `${gatewayRuntimeConfig.upstreamBaseUrl.replace(/\/$/, '')}/history`;
    const response = await fetch(upstreamUrl, {
      method: 'GET',
      headers: {
        'Accept': 'application/json',
      },
      signal: AbortSignal.timeout(5000),
    });

    if (!response.ok) {
      return res.status(response.status).json({
        success: false,
        error: `Upstream gateway error: ${response.status} ${response.statusText}`,
        method_used: 'GET',
      });
    }

    const rawText = await response.text();
    let payload: any;
    try {
      payload = JSON.parse(rawText);
    } catch {
      return res.status(502).json({
        success: false,
        error: 'Upstream gateway returned non-JSON response',
        method_used: 'GET',
        mode: 'live',
      });
    }
    res.json({
      success: true,
      source: 'Aperture Venture Studio Gateway (Live Mode)',
      method_used: 'GET',
      upstream_url: upstreamUrl,
      count: payload.count,
      max_records_retained: payload.max_records_retained,
      data: payload.data,
      mode: 'live',
    });
  } catch (err: any) {
    console.error('Failed to fetch BLE telemetry history via GET:', err);
    res.status(500).json({
      success: false,
      error: err.message || 'Failed to fetch BLE telemetry history',
      method_used: 'GET',
    });
  }
});

// Webhook endpoint receiving HTTP POST data from local GAO 217030 BLE Gateway
app.post('/api/gateway/gao-upload', async (req, res) => {
  const result = await callPythonBridge('gao_upload', req.body);
  res.json(result);
});

// Gateway status, IP, MAC, connection status, packet throughput
app.get('/api/gateway/status', async (req, res) => {
  const requestedMode = (req.query.mode as string) || currentOperatingMode;

  let apertureLive: any = null;
  try {
    if (hasGatewayConfigured() && latestGatewayCache && Date.now() - latestGatewayCache.timestamp < 10000) {
      apertureLive = {
        connected: true,
        gateway_mac: latestGatewayCache.data?.data?.data?.gmac || null,
        received_at: latestGatewayCache.data?.data?.received_at || null,
        devices_online: latestGatewayCache.devices.length,
      };
    }
  } catch {
    // ignore
  }

  if (requestedMode === 'live') {
    const gatewayStatus = !hasGatewayConfigured()
      ? 'NOT CONFIGURED'
      : apertureLive
      ? apertureLive.devices_online > 0
        ? 'ONLINE'
        : 'WAITING FOR DATA'
      : 'OFFLINE';
    return res.json({
      status: 'SUCCESS',
      mode: 'live',
      data: {
        gateway_connected: Boolean(apertureLive),
        gateway_configured: hasGatewayConfigured(),
        gateway_status: gatewayStatus,
        aperture_gateway: apertureLive
          ? {
              status: gatewayStatus,
              endpoint: `${gatewayRuntimeConfig.upstreamBaseUrl.replace(/\/$/, '')}/latest`,
              method: 'GET',
              gmac: apertureLive.gateway_mac,
              last_received: apertureLive.received_at,
              active_beacons: apertureLive.devices_online,
            }
          : null,
      },
    });
  }

  const result = await callPythonBridge('get_gateway_status');
  if (result && result.status === 'SUCCESS' && result.data) {
    if (apertureLive) {
      result.data.aperture_gateway = {
        status: 'ONLINE',
        endpoint: `${APERTURE_GATEWAY_BASE}/latest`,
        method: 'GET',
        gmac: apertureLive.gateway_mac,
        last_received: apertureLive.received_at,
        active_beacons: apertureLive.devices_online,
      };
    }
  }
  res.json(result);
});

app.get('/api/gateway/config', (_req, res) => {
  res.json({
    status: 'SUCCESS',
    config: gatewayRuntimeConfig,
  });
});

app.post('/api/gateway/config', (req, res) => {
  const { upstreamBaseUrl, pollingIntervalMs, esp32ControllerUrl, stationId } = req.body || {};
  if (typeof upstreamBaseUrl === 'string') {
    const trimmed = upstreamBaseUrl.trim();
    if (!trimmed) {
      gatewayRuntimeConfig.upstreamBaseUrl = '';
      latestGatewayCache = null;
    } else {
      try {
        const parsed = new URL(trimmed);
        if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
          gatewayRuntimeConfig.upstreamBaseUrl = trimmed;
          latestGatewayCache = null;
        } else {
          return res.status(400).json({ status: 'ERROR', error: 'Invalid gateway URL' });
        }
      } catch {
        return res.status(400).json({ status: 'ERROR', error: 'Invalid gateway URL' });
      }
    }
  }
  if (pollingIntervalMs !== undefined) {
    const ms = Number(pollingIntervalMs);
    if (Number.isFinite(ms) && ms >= 500 && ms <= 60000) {
      gatewayRuntimeConfig.pollingIntervalMs = ms;
    }
  }
  if (typeof esp32ControllerUrl === 'string') {
    gatewayRuntimeConfig.esp32ControllerUrl = esp32ControllerUrl.trim();
  }
  if (typeof stationId === 'string' && stationId.trim()) {
    gatewayRuntimeConfig.stationId = stationId.trim();
  }
  res.json({ status: 'SUCCESS', config: gatewayRuntimeConfig });
});

let currentOperatingMode: 'demo' | 'live' = 'demo';
let liveControllerState: {
  connected: boolean;
  lastHeartbeatMs: number;
  controllerId: string | null;
  ipAddress: string | null;
  firmwareVersion: string | null;
  physicalEstopActive: boolean;
  servoTrayState: 'OPEN' | 'CLOSED';
  servoGateState: 'OPEN' | 'CLOSED';
} = {
  connected: false,
  lastHeartbeatMs: 0,
  controllerId: null,
  ipAddress: null,
  firmwareVersion: null,
  physicalEstopActive: false,
  servoTrayState: 'CLOSED',
  servoGateState: 'CLOSED',
};

function getControllerHeartbeatLimitMs(): number {
  const policy = getD2Policy();
  const limitSec = Number(policy?.timing_limits?.controller_heartbeat_timeout_sec ?? 5.0);
  return (Number.isFinite(limitSec) && limitSec > 0 ? limitSec : 5.0) * 1000;
}

function isLiveControllerConnected(): boolean {
  const limitMs = getControllerHeartbeatLimitMs();
  return liveControllerState.connected && Date.now() - liveControllerState.lastHeartbeatMs <= limitMs;
}

// Endpoint for genuine physical ESP32 hardware controller heartbeats
app.post('/api/station/controller/heartbeat', async (req, res) => {
  const { controller_id, ip_address, firmware_version, physical_estop_active, servo_tray_state, servo_gate_state } = req.body || {};
  liveControllerState = {
    connected: true,
    lastHeartbeatMs: Date.now(),
    controllerId: controller_id || 'ESP32-LIVE',
    ipAddress: ip_address || req.ip || null,
    firmwareVersion: firmware_version || null,
    physicalEstopActive: Boolean(physical_estop_active),
    servoTrayState: servo_tray_state === 'OPEN' ? 'OPEN' : 'CLOSED',
    servoGateState: servo_gate_state === 'OPEN' ? 'OPEN' : 'CLOSED',
  };
  await callPythonBridge('esp32_command', { action: 'HEARTBEAT', target: 'BOTH', operator_id: controller_id || 'ESP32-LIVE' }).catch(() => null);
  res.json({
    status: 'SUCCESS',
    connected: true,
    controller_heartbeat_timeout_sec: getControllerHeartbeatLimitMs() / 1000,
    received_at: new Date().toISOString(),
  });
});

// Query operating mode (demo vs live)
app.get('/api/hardware/mode', (req, res) => {
  res.json({
    status: 'SUCCESS',
    mode: currentOperatingMode,
    is_live: currentOperatingMode === 'live',
    is_demo: currentOperatingMode === 'demo',
    upstream_gateway: `${gatewayRuntimeConfig.upstreamBaseUrl.replace(/\/$/, '')}/latest`,
  });
});

// Switch hardware adapter between 'demo' (simulation) and 'live' (real gateway stream)
app.post('/api/hardware/mode', async (req, res) => {
  const inputMode = (req.body.mode || '').toLowerCase();
  const normalized: 'demo' | 'live' = (inputMode === 'live' || inputMode === 'real') ? 'live' : 'demo';
  currentOperatingMode = normalized;
  const bridgePayload = { mode: normalized === 'live' ? 'real' : 'simulation' };
  const result = await callPythonBridge('set_hardware_mode', bridgePayload);
  res.json({
    ...result,
    status: 'SUCCESS',
    mode: normalized,
    is_live: normalized === 'live',
    is_demo: normalized === 'demo',
  });
});

async function handleGetStationStatus(req: express.Request, res: express.Response) {
  const requestedMode = (req.query.mode as string) || currentOperatingMode;

  if (requestedMode === 'demo') {
    const result = await callPythonBridge('get_station_hardware_status');
    return res.json(result);
  }

  // LIVE MODE: strictly genuine connected hardware & API checks (zero simulation data)
  const gatewayConfigured = hasGatewayConfigured();
  let gatewayConnected = false;
  let gatewayStatus: 'ONLINE' | 'WAITING FOR DATA' | 'OFFLINE' | 'NOT CONFIGURED' = gatewayConfigured ? 'OFFLINE' : 'NOT CONFIGURED';
  let gatewayMac: string | null = null;
  let receivedAt: string | null = null;
  let gatewayError: string | null = gatewayConfigured ? null : 'Gateway URL is not configured.';
  let liveDevices: any[] = [];

  if (gatewayConfigured) {
    if (latestGatewayCache && Date.now() - latestGatewayCache.timestamp < 6000) {
      gatewayConnected = true;
      gatewayMac = latestGatewayCache.data?.data?.data?.gmac || null;
      receivedAt = latestGatewayCache.data?.data?.received_at || null;
      liveDevices = latestGatewayCache.devices || [];
      gatewayStatus = liveDevices.length > 0 ? 'ONLINE' : 'WAITING FOR DATA';
    } else {
      try {
        const response = await fetch(`${gatewayRuntimeConfig.upstreamBaseUrl.replace(/\/$/, '')}/latest`, {
          method: 'GET',
          headers: { Accept: 'application/json' },
          signal: AbortSignal.timeout(4500),
        });
        if (response.ok) {
          const payload = await response.json();
          const objs = payload?.data?.data?.obj || [];
          gatewayConnected = true;
          gatewayMac = payload?.data?.data?.gmac || null;
          receivedAt = payload?.data?.received_at || null;
          const deviceMap = new Map<string, any>();
          for (const item of objs) {
            if (!item?.dmac) continue;
            const rawAx = item.x0 ?? item.acc_x ?? item.accX ?? item.accel_x;
            const rawAy = item.y0 ?? item.acc_y ?? item.accY ?? item.accel_y;
            const rawAz = item.z0 ?? item.acc_z ?? item.accZ ?? item.accel_z;
            const hasAccel = rawAx !== undefined && rawAy !== undefined && rawAz !== undefined;
            const normalizeG = (val: number) => (Math.abs(val) > 20 ? Number((val / 1000).toFixed(4)) : Number(val));
            if (!deviceMap.has(item.dmac)) {
              const battPct = item.vbatt !== undefined ? Math.min(100, Math.max(0, Math.round(((item.vbatt - 2600) / 450) * 100))) : undefined;
              deviceMap.set(item.dmac, {
                dmac: item.dmac,
                rssi: item.rssi,
                battery_pct: battPct,
                temp_c: item.temp,
                last_time: item.time,
                is_kkm: item.dmac.startsWith('BC5729') || (item.uuid && String(item.uuid).toUpperCase().includes('6B6B6D')),
                has_accel: hasAccel,
                accel_x: hasAccel ? normalizeG(Number(rawAx)) : undefined,
                accel_y: hasAccel ? normalizeG(Number(rawAy)) : undefined,
                accel_z: hasAccel ? normalizeG(Number(rawAz)) : undefined,
              });
            } else if (hasAccel) {
              const dev = deviceMap.get(item.dmac);
              dev.has_accel = true;
              dev.accel_x = normalizeG(Number(rawAx));
              dev.accel_y = normalizeG(Number(rawAy));
              dev.accel_z = normalizeG(Number(rawAz));
            }
          }
          liveDevices = Array.from(deviceMap.values());
          gatewayStatus = liveDevices.length > 0 ? 'ONLINE' : 'WAITING FOR DATA';
          latestGatewayCache = { timestamp: Date.now(), data: payload, devices: liveDevices };
        } else {
          gatewayError = `Gateway HTTP ${response.status}`;
          gatewayStatus = 'OFFLINE';
        }
      } catch (err: any) {
        gatewayError = err?.message || 'Live gateway API unreachable';
        gatewayStatus = 'OFFLINE';
      }
    }
  }

  const controllerConnected = isLiveControllerConnected();
  const controllerConfigured = hasControllerConfigured();
  const controllerStatus: 'ONLINE' | 'OFFLINE' | 'NOT CONFIGURED' = controllerConnected
    ? 'ONLINE'
    : controllerConfigured
    ? 'OFFLINE'
    : 'NOT CONFIGURED';
  const dbMetrics = await getDatabaseMetrics();
  const accelDevice = liveDevices.find((d) => d.has_accel) || null;

  const liveStationState =
    controllerConnected && liveControllerState.physicalEstopActive
      ? 'E_STOP'
      : !gatewayConfigured && !controllerConfigured
      ? 'NOT CONFIGURED'
      : !gatewayConnected && !controllerConnected
      ? 'OFFLINE'
      : gatewayConnected && liveDevices.length === 0 && !controllerConnected
      ? 'WAITING FOR DATA'
      : 'MONITORING';

  return res.json({
    status: 'SUCCESS',
    mode: 'live',
    station: {
      mode: 'live',
      station_state: liveStationState,
      gateway_configured: gatewayConfigured,
      gateway_connected: gatewayConnected,
      gateway_status: gatewayStatus,
      gateway_mac: gatewayMac,
      gateway_error: gatewayError,
      received_at: receivedAt,
      database_connected: Boolean(dbMetrics?.connected),
      active_devices_count: liveDevices.length,
      kkm_sensor_count: liveDevices.filter((d) => d.is_kkm).length,
      has_accel_stream: Boolean(accelDevice),
      beacon: accelDevice,
      controller: {
        configured: controllerConfigured,
        connected: controllerConnected,
        status: controllerStatus,
        controller_id: controllerConnected ? liveControllerState.controllerId : null,
        firmware_version: controllerConnected ? liveControllerState.firmwareVersion : null,
        ip_address: controllerConnected ? liveControllerState.ipAddress : null,
        physical_estop_active: controllerConnected ? liveControllerState.physicalEstopActive : false,
        servo_tray: {
          commanded_state: controllerConnected ? liveControllerState.servoTrayState : 'CLOSED',
          verification_status: controllerConnected ? 'VERIFIED' : 'UNVERIFIED',
        },
        servo_gate: {
          commanded_state: controllerConnected ? liveControllerState.servoGateState : 'CLOSED',
          verification_status: controllerConnected ? 'VERIFIED' : 'UNVERIFIED',
        },
      },
    },
  });
}

// Policy configuration & synthetic evaluation metadata endpoint
app.get('/api/station/policy', (req, res) => {
  const policy = getD2Policy();
  const evaluation = loadJsonFileSafe('config/evaluation_report.json', { data_source: 'SYNTHETIC' });
  const meta = loadJsonFileSafe('python/ml/artifacts/model_meta.json', { data_source: 'SYNTHETIC' });
  res.json({
    status: 'SUCCESS',
    disclaimer: policy.disclaimer || 'Demonstration design, not a certified aerospace inspection or safety system.',
    policy,
    evaluation,
    model_meta: meta,
  });
});

// Replay dataset endpoint (explicitly labeled REPLAY, never live hardware)
app.get('/api/station/replay-windows', (req, res) => {
  const raw = loadJsonFileSafe('config/replay_dataset.json', []);
  const list = Array.isArray(raw) ? raw : [];
  const windows = list.map((r: any, idx: number) => ({
    ...r,
    window_id: r.window_id || r.sequence_id || `REPLAY-${idx + 1}`,
    event_id: r.event_id || r.sequence_id || `EV-REPLAY-${idx + 1}`,
    session_id: r.session_id || 'REPLAY-SESS',
    component_id: r.component_id || 'COMP-TB88-001',
    label: r.label || r.true_label || 'REPLAY',
    sample_rate_hz: r.sample_rate_hz || 400,
    accel_range_g: r.accel_range_g || 16,
    unit: 'g',
    data_source: 'REPLAY',
  }));
  res.json({
    status: 'SUCCESS',
    banner: 'REPLAY',
    data_source: 'REPLAY',
    notice: 'Recorded replay windows — not a live physical demonstration.',
    count: windows.length,
    windows,
  });
});

// Complete 400 Hz event-window ingestion endpoint (0.5 s pre + 1.5 s post trigger)
app.post('/api/station/event-window', async (req, res) => {
  const t0 = performance.now();
  const body = req.body || {};
  const rawUnit = body.unit;
  if (!rawUnit || String(rawUnit).trim().toLowerCase() !== 'g') {
    return res.status(400).json({
      status: 'ERROR',
      error: `Invalid or missing acceleration unit '${rawUnit}'. Documented acceleration unit must be 'g'.`,
    });
  }
  if (!body.event_id || !body.session_id || !Array.isArray(body.samples)) {
    return res.status(400).json({
      status: 'ERROR',
      error: 'event_id, session_id, and samples array are required.',
    });
  }

  const result = await callPythonBridge('ingest_event_window', body);
  const totalLatencyMs = Math.round((performance.now() - t0) * 1000) / 1000;

  if (result?.status === 'ERROR') {
    return res.status(400).json({
      ...result,
      server_latency_ms: totalLatencyMs,
    });
  }

  res.json({
    ...result,
    server_latency_ms: totalLatencyMs,
  });
});

// Live physical demonstration station status
app.get('/api/hardware/station', handleGetStationStatus);

// Alias for station status
app.get('/api/station/status', handleGetStationStatus);

// ESP32 local controller commands (explicit set-state, idempotent command_id, expiry checked)
app.post('/api/station/controller/command', async (req, res) => {
  const requestedMode = (req.query.mode as string) || req.body?.mode || currentOperatingMode;
  if (requestedMode === 'live' && !isLiveControllerConnected()) {
    return res.status(503).json({
      status: 'ERROR',
      success: false,
      error: 'Controller heartbeat stale or offline (>5.0 s limit) in Live Mode.',
    });
  }
  const result = await callPythonBridge('esp32_command', req.body);
  if (result?.command_status === 'REJECTED' || result?.command_status === 'EXPIRED') {
    return res.status(400).json(result);
  }
  res.json(result);
});

// Physical Emergency Stop toggle
app.post('/api/station/estop/physical', async (req, res) => {
  const requestedMode = (req.query.mode as string) || req.body?.mode || currentOperatingMode;
  if (requestedMode === 'live' && !isLiveControllerConnected()) {
    return res.status(503).json({
      status: 'ERROR',
      success: false,
      error: 'No physical ESP32 controller connected in Live Mode.',
    });
  }
  const result = await callPythonBridge('trigger_physical_estop', req.body);
  res.json(result);
});

// Role-gated quarantine clearance by Quality Inspector
app.post('/api/station/quarantine/clear', async (req, res) => {
  const result = await callPythonBridge('clear_quarantine', req.body);
  res.json(result);
});

// Operator Release Request
app.post('/api/station/release/request', async (req, res) => {
  const requestedMode = (req.query.mode as string) || req.body?.mode || currentOperatingMode;
  if (requestedMode === 'live' && !isLiveControllerConnected()) {
    return res.status(503).json({
      status: 'ERROR',
      success: false,
      error: 'Release blocked: No physical ESP32 controller connected in Live Mode.',
    });
  }
  const result = await callPythonBridge('request_release', req.body);
  res.json(result);
});

// First-class Beacon Mapping endpoints
app.get('/api/station/beacons/mappings', async (req, res) => {
  const requestedMode = (req.query.mode as string) || currentOperatingMode;
  if (requestedMode === 'live') {
    return res.json({ status: 'SUCCESS', mode: 'live', mappings: [] });
  }
  const result = await callPythonBridge('get_beacon_mappings');
  res.json(result);
});

app.post('/api/station/beacons/assign', async (req, res) => {
  const result = await callPythonBridge('assign_beacon', req.body);
  res.json(result);
});

app.post('/api/station/beacons/unassign', async (req, res) => {
  const result = await callPythonBridge('unassign_beacon', req.body);
  res.json(result);
});

// Simulator scenario controls (Demo Mode only)
app.post('/api/simulation/control', async (req, res) => {
  if (currentOperatingMode === 'live') {
    return res.status(400).json({
      status: 'ERROR',
      error: 'Simulation fault injection is disabled in Live Mode.',
    });
  }
  const result = await callPythonBridge('simulation_control', req.body);
  res.json(result);
});

// ML Inference Endpoint: delegates window feature/samples classification to Python ML engine or explicit BASELINE_RULES
app.post('/api/handling/infer', async (req, res) => {
  try {
    const action = req.body?.use_baseline_rules ? 'baseline_rules_infer' : 'ml_infer';
    const result = await callPythonBridge(action, req.body);
    res.json(result);
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'ML Inference failed', status: 'ERROR' });
  }
});

// Part C: Camera Service & Automatic Visual Inspection Endpoints
app.get('/api/camera/status', async (req, res) => {
  const requestedMode = (req.query.mode as string) || currentOperatingMode;
  const result = await callPythonBridge('camera_status');
  if (requestedMode === 'live') {
    const cam = result?.camera;
    const isSimulated = !cam || String(cam.source || '').toUpperCase() === 'SIMULATED' || String(cam.source_type || '').toUpperCase() === 'SIMULATED';
    if (isSimulated) {
      return res.json({
        status: 'SUCCESS',
        mode: 'live',
        camera: {
          source: 'NOT_CONFIGURED',
          source_type: 'NOT_CONFIGURED',
          camera_online: false,
          configured: false,
          status: 'NOT CONFIGURED',
          reference_frame: null,
          latest_preview_frame: null,
          latest_inspection_result: null,
        },
      });
    }
    return res.json({
      ...result,
      mode: 'live',
      camera: {
        ...cam,
        configured: true,
        status: cam.camera_online ? 'ONLINE' : 'OFFLINE',
      },
    });
  }
  res.json(result);
});

app.post('/api/camera/config', async (req, res) => {
  const requestedMode = (req.query.mode as string) || req.body?.mode || currentOperatingMode;
  if (requestedMode === 'live' && String(req.body?.source || '').toUpperCase() === 'SIMULATED') {
    return res.status(400).json({ status: 'ERROR', error: 'Simulated camera source is disabled in Live Mode.' });
  }
  const result = await callPythonBridge('camera_configure', req.body || {});
  if (result?.status === 'ERROR') {
    return res.status(400).json(result);
  }
  res.json(result);
});

app.post('/api/camera/reference', async (req, res) => {
  const requestedMode = (req.query.mode as string) || req.body?.mode || currentOperatingMode;
  if (requestedMode === 'live') {
    const statusRes = await callPythonBridge('camera_status');
    const cam = statusRes?.camera;
    if (!cam || String(cam.source || '').toUpperCase() === 'SIMULATED' || !cam.camera_online) {
      return res.status(400).json({ status: 'ERROR', error: 'No live USB or IP camera configured in Live Mode.' });
    }
  }
  const result = await callPythonBridge('camera_capture_reference', req.body || {});
  if (result?.status === 'ERROR') {
    return res.status(400).json(result);
  }
  res.json(result);
});

app.post('/api/camera/inspect', async (req, res) => {
  const requestedMode = (req.query.mode as string) || req.body?.mode || currentOperatingMode;
  if (requestedMode === 'live') {
    const statusRes = await callPythonBridge('camera_status');
    const cam = statusRes?.camera;
    if (!cam || String(cam.source || '').toUpperCase() === 'SIMULATED' || !cam.camera_online) {
      return res.status(400).json({ status: 'ERROR', error: 'No live USB or IP camera configured in Live Mode.' });
    }
  }
  const result = await callPythonBridge('camera_inspect', req.body || {});
  if (result?.status === 'ERROR') {
    return res.status(400).json(result);
  }
  res.json(result);
});

// Part A4: Collection Mode & One-Command Retrain Endpoints
app.get('/api/collection/runs', async (req, res) => {
  const result = await callPythonBridge('collection_list');
  res.json(result);
});

app.post('/api/collection/record', async (req, res) => {
  const result = await callPythonBridge('collection_record', req.body || {});
  if (result?.status === 'ERROR') {
    return res.status(400).json(result);
  }
  res.json(result);
});

app.post('/api/collection/retrain', async (req, res) => {
  const result = await callPythonBridge('collection_retrain', req.body || {});
  if (result?.status === 'ERROR') {
    return res.status(400).json(result);
  }
  res.json(result);
});

// Part D2: Flagged Event Report Endpoints (JSON + PDF)
app.get('/api/station/events/:eventId/report.json', async (req, res) => {
  const result = await callPythonBridge('get_event_report', { event_id: req.params.eventId, format: 'json' });
  if (result?.status === 'ERROR') {
    return res.status(404).json(result);
  }
  res.json(result.report || result);
});

app.get('/api/station/events/:eventId/report.pdf', async (req, res) => {
  const result = await callPythonBridge('get_event_report', { event_id: req.params.eventId, format: 'pdf' });
  if (result?.status === 'ERROR' || !result?.pdf_base64) {
    return res.status(404).json(result || { status: 'ERROR', error: 'PDF report unavailable' });
  }
  const pdfBuf = Buffer.from(result.pdf_base64, 'base64');
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="d2-event-${req.params.eventId}.pdf"`);
  res.send(pdfBuf);
});

// Part D3: Scripted Cycle & 10-Cycle Automated Demonstration Runner
app.post('/api/station/scripted-cycle', async (req, res) => {
  const requestedMode = (req.query.mode as string) || req.body?.mode || currentOperatingMode;
  if (requestedMode === 'live') {
    return res.status(400).json({ status: 'ERROR', error: 'Scripted simulation cycles are disabled in Live Mode.' });
  }
  const result = await callPythonBridge('run_scripted_cycles', req.body || {});
  res.json(result);
});

// Part D4: Fault-Injection Verification Suite (12 faults)
app.post('/api/station/fault-injection/run', async (req, res) => {
  const requestedMode = (req.query.mode as string) || req.body?.mode || currentOperatingMode;
  if (requestedMode === 'live') {
    return res.status(400).json({ status: 'ERROR', error: 'Fault-injection simulation suite is disabled in Live Mode.' });
  }
  const result = await callPythonBridge('run_fault_injection', req.body || {});
  res.json(result);
});

// -----------------------------------------------------------------------------
// 2. Devices (KKM S5 Beacons & Mapped Aerospace Components)
// -----------------------------------------------------------------------------

app.get('/api/devices', async (req, res) => {
  const requestedMode = (req.query.mode as string) || currentOperatingMode;
  if (requestedMode === 'live') {
    if (!hasGatewayConfigured()) {
      return res.status(503).json({
        status: 'ERROR',
        connected: false,
        gateway_status: 'NOT CONFIGURED',
        mode: 'live',
        devices: [],
        error: 'Gateway URL is not configured.',
      });
    }
    try {
      if (!latestGatewayCache || Date.now() - latestGatewayCache.timestamp > 8000) {
        const upstreamUrl = `${gatewayRuntimeConfig.upstreamBaseUrl.replace(/\/$/, '')}/latest`;
        const response = await fetch(upstreamUrl, {
          method: 'GET',
          headers: { Accept: 'application/json' },
          signal: AbortSignal.timeout(4500),
        });
        if (!response.ok) {
          return res.status(response.status).json({
            status: 'ERROR',
            connected: false,
            mode: 'live',
            devices: [],
            error: `Upstream gateway returned HTTP ${response.status}`,
          });
        }
        const payload = await response.json();
        const objs = payload?.data?.data?.obj || [];
        const deviceMap = new Map<string, any>();
        for (const item of objs) {
          const dmac = item.dmac;
          if (!dmac) continue;
          if (!deviceMap.has(dmac)) {
            const vbatt = item.vbatt;
            const battPct = vbatt !== undefined ? Math.min(100, Math.max(0, Math.round(((vbatt - 2600) / 450) * 100))) : undefined;
            deviceMap.set(dmac, {
              dmac,
              rssi: item.rssi,
              vbatt_mv: vbatt,
              battery_pct: battPct,
              temp_c: item.temp,
              uuid: item.uuid,
              is_kkm: dmac.startsWith('BC5729') || (item.uuid && String(item.uuid).toUpperCase().includes('6B6B6D')),
            });
          }
        }
        latestGatewayCache = {
          timestamp: Date.now(),
          data: payload,
          devices: Array.from(deviceMap.values()),
        };
      }

      const liveDevices = (latestGatewayCache?.devices || []).map((d) => ({
        mac: d.dmac,
        component_id: null,
        component_name: d.is_kkm ? `KKM BLE Sensor (${d.dmac})` : `BLE Device (${d.dmac})`,
        battery_pct: d.battery_pct ?? null,
        rssi: d.rssi ?? null,
        status: 'ONLINE',
        is_live_aperture: true,
        temp_c: d.temp_c ?? null,
        uuid: d.uuid ?? null,
      }));
      return res.json({ status: 'SUCCESS', connected: true, mode: 'live', devices: liveDevices });
    } catch (err: any) {
      return res.status(502).json({
        status: 'ERROR',
        connected: false,
        mode: 'live',
        devices: [],
        error: err?.message || 'Live gateway API unreachable',
      });
    }
  }

  try {
    const beaconsList = await dbGetBeacons();
    if (beaconsList && beaconsList.length > 0) {
      const devices = beaconsList.map((b) => ({
        mac: b.beaconMac,
        component_id: b.componentId,
        component_name: b.beaconName,
        battery_pct: b.batteryPct,
        rssi: b.rssi,
        status: b.status,
        firmware: b.firmwareVersion,
        is_cloud_sql: true,
      }));
      return res.json({ status: 'SUCCESS', devices, mode: 'demo' });
    }
  } catch (err) {
    console.warn('Fallback to bridge for /api/devices:', err);
  }
  const result = await callPythonBridge('get_devices');
  res.json(result);
});

app.get('/api/devices/:mac/telemetry', async (req, res) => {
  const requestedMode = (req.query.mode as string) || currentOperatingMode;
  try {
    const telem = await dbGetLatestTelemetry(req.params.mac, 60);
    if (requestedMode === 'live') {
      return res.json({
        status: 'SUCCESS',
        mode: 'live',
        beacon_mac: req.params.mac,
        count: telem?.length || 0,
        telemetry: (telem || []).reverse(),
      });
    }
    if (telem && telem.length > 0) {
      return res.json({
        status: 'SUCCESS',
        beacon_mac: req.params.mac,
        count: telem.length,
        telemetry: telem.reverse(),
      });
    }
  } catch (err) {
    if (requestedMode === 'live') {
      return res.status(502).json({ status: 'ERROR', mode: 'live', telemetry: [], error: 'Database unavailable' });
    }
    console.warn('Fallback to bridge for /api/devices/:mac/telemetry:', err);
  }
  const result = await callPythonBridge('get_device_telemetry', { mac: req.params.mac });
  res.json(result);
});

app.get('/api/components', async (req, res) => {
  const requestedMode = (req.query.mode as string) || currentOperatingMode;
  try {
    const comps = await dbGetComponents();
    if (requestedMode === 'live') {
      return res.json({ status: 'SUCCESS', mode: 'live', data: comps || [] });
    }
    if (comps && comps.length > 0) {
      return res.json({ status: 'SUCCESS', data: comps });
    }
  } catch (err: any) {
    if (requestedMode === 'live') {
      return res.status(503).json({ status: 'ERROR', mode: 'live', data: [], error: err?.message || 'Database unavailable' });
    }
    console.warn('Fallback to bridge for /api/components:', err);
  }
  const result = await callPythonBridge('get_components');
  res.json(result);
});

app.get('/api/components/:id', async (req, res) => {
  try {
    const comp = await dbGetComponentById(req.params.id);
    if (comp) {
      return res.json({ status: 'SUCCESS', data: comp });
    }
  } catch (err) {
    console.warn('Fallback to bridge for /api/components/:id:', err);
  }
  const result = await callPythonBridge('get_component', { id: req.params.id });
  res.json(result);
});

app.post('/api/components', async (req, res) => {
  try {
    const { id, name, partNumber, serialNumber, material, shockLimitG, jerkLimitGs, tiltLimitDeg, status, assignedBeaconMac, rfidTag } = req.body;
    if (!name || !partNumber || !serialNumber) {
      return res.status(400).json({ error: 'name, partNumber, and serialNumber are required.' });
    }
    const componentId = id || `COMP-${Date.now().toString(36).toUpperCase()}`;
    const comp = await dbInsertComponent({
      id: componentId,
      name,
      partNumber,
      serialNumber,
      material: material || 'Titanium Alloy',
      shockLimitG: shockLimitG ? parseFloat(shockLimitG) : 2.5,
      jerkLimitGs: jerkLimitGs ? parseFloat(jerkLimitGs) : 15.0,
      tiltLimitDeg: tiltLimitDeg ? parseFloat(tiltLimitDeg) : 30.0,
      status: status || 'IN_SERVICE',
      assignedBeaconMac,
      rfidTag,
    });
    res.status(201).json({ status: 'SUCCESS', component: comp });
  } catch (err: any) {
    console.error('Failed to create component:', err);
    res.status(500).json({ error: err.message || 'Failed to create component' });
  }
});

app.put('/api/components/:id', async (req, res) => {
  try {
    const updated = await dbUpdateComponent(req.params.id, req.body);
    if (!updated) {
      return res.status(404).json({ error: 'Component not found' });
    }
    res.json({ status: 'SUCCESS', component: updated });
  } catch (err: any) {
    console.error('Failed to update component:', err);
    res.status(500).json({ error: err.message || 'Failed to update component' });
  }
});

app.patch('/api/components/:id', async (req, res) => {
  try {
    const updated = await dbUpdateComponent(req.params.id, req.body);
    if (!updated) {
      return res.status(404).json({ error: 'Component not found' });
    }
    res.json({ status: 'SUCCESS', component: updated });
  } catch (err: any) {
    console.error('Failed to patch component:', err);
    res.status(500).json({ error: err.message || 'Failed to patch component' });
  }
});

app.delete('/api/components/:id', async (req, res) => {
  try {
    const deleted = await dbDeleteComponent(req.params.id);
    if (!deleted) {
      return res.status(404).json({ error: 'Component not found' });
    }
    res.json({ status: 'SUCCESS', message: 'Component deleted successfully', deleted });
  } catch (err: any) {
    console.error('Failed to delete component:', err);
    res.status(500).json({ error: err.message || 'Failed to delete component' });
  }
});

// -----------------------------------------------------------------------------
// RFID Endpoint (Disabled unless optional_features.rfid_portal_reader is enabled)
// -----------------------------------------------------------------------------

app.post('/api/rfid/event', async (req, res) => {
  const policy = getD2Policy();
  if (!policy?.optional_features?.rfid_portal_reader) {
    return res.status(410).json({
      status: 'DISABLED',
      error: 'RFID portal reader is disabled in the D2 specification.',
    });
  }
  return res.status(410).json({ status: 'DISABLED', error: 'RFID portal reader not configured.' });
});

app.post('/api/telemetry', async (req, res) => {
  try {
    const requestedMode = (req.query.mode as string) || req.body?.mode || currentOperatingMode;
    const { beacon_mac, component_id, accel_x, accel_y, accel_z, total_g, jerk, tilt_deg, rssi, battery_pct } = req.body || {};
    if (requestedMode === 'live' && !beacon_mac) {
      return res.status(400).json({ error: 'beacon_mac is required in Live Mode.' });
    }
    const reading = await dbInsertTelemetry({
      beaconMac: beacon_mac || 'C3:44:88:A1:01:92',
      componentId: component_id,
      accelX: parseFloat(accel_x ?? 0.0),
      accelY: parseFloat(accel_y ?? 0.0),
      accelZ: parseFloat(accel_z ?? 1.0),
      totalG: parseFloat(total_g ?? 1.0),
      jerk: parseFloat(jerk ?? 0.0),
      tiltAngle: parseFloat(tilt_deg ?? 0.0),
      rssi: rssi !== undefined && rssi !== null ? parseInt(rssi, 10) : (requestedMode === 'live' ? undefined : -60),
      batteryPct: battery_pct !== undefined && battery_pct !== null ? parseInt(battery_pct, 10) : (requestedMode === 'live' ? undefined : 95),
    });
    res.status(201).json({ status: 'SUCCESS', reading });
  } catch (err: any) {
    console.error('Failed to record telemetry:', err);
    res.status(500).json({ error: err.message || 'Failed to record telemetry' });
  }
});

// -----------------------------------------------------------------------------
// 3. Gemini 3.8 Flash AI & Handling Shock Analysis
// -----------------------------------------------------------------------------

app.post('/api/ai/analyze-event', async (req, res) => {
  const requestedMode = (req.query.mode as string) || req.body?.mode || currentOperatingMode;
  if (requestedMode === 'live' && !req.body?.component_id) {
    return res.status(400).json({ status: 'ERROR', error: 'component_id is required in Live Mode.' });
  }
  const result = await callPythonBridge('gemini_analyze_event', req.body);
  // Persist handling event & AI explanation into Cloud SQL
  try {
    if (result && result.status === 'SUCCESS' && result.analysis) {
      const eventId = `EVT-${Date.now().toString(36).toUpperCase()}`;
      await dbInsertHandlingEvent({
        eventId,
        componentId: req.body.component_id || 'COMP-TB88-001',
        beaconMac: req.body.beacon_mac || (requestedMode === 'live' ? '' : 'C3:44:88:A1:01:92'),
        riskLevel: result.analysis.risk_level || 'ELEVATED',
        peakG: parseFloat(req.body.peak_g ?? 0),
        peakJerk: parseFloat(req.body.peak_jerk ?? 0),
        peakTilt: parseFloat(req.body.tilt_deg ?? 0),
        shockExceeded: String(parseFloat(req.body.peak_g || 0) > 2.5),
        jerkExceeded: String(parseFloat(req.body.peak_jerk || 0) > 15.0),
        tiltExceeded: String(parseFloat(req.body.tilt_deg || 0) > 25.0),
        actionTaken: result.analysis.recommended_action || 'QUARANTINE_FOR_NDT',
        trayServoState: 'ACTUATED_DIVERTER',
        releaseGateState: 'LOCKED',
        aiDisposition: result.analysis.disposition || 'QUARANTINE',
        aiExplanation: result.analysis.explanation || '',
      });
    }
  } catch (err) {
    console.warn('Cloud SQL persist handling event note:', err);
  }
  res.json(result);
});

app.post('/api/explain-event', async (req, res) => {
  const result = await callPythonBridge('gemini_analyze_event', req.body);
  res.json(result);
});

app.post('/api/inspect', async (req, res) => {
  const requestedMode = (req.query.mode as string) || req.body?.mode || currentOperatingMode;
  const { image, component_id } = req.body || {};
  if (!image) {
    return res.status(400).json({ error: 'Image is required for AI inspection.' });
  }
  const resolvedComponentId = component_id || req.body.componentId;
  if (requestedMode === 'live' && !resolvedComponentId) {
    return res.status(400).json({ error: 'component_id is required in Live Mode.' });
  }
  const result = await callPythonBridge('vision_inspect', req.body);
  // Persist inspection result into Cloud SQL
  try {
    if (result && result.status === 'SUCCESS') {
      await dbInsertAiInspection({
        componentId: resolvedComponentId || 'COMP-TB-01',
        inspectionType: 'GEMINI_MULTIMODAL_OPTICAL',
        disposition: result.inspection?.disposition || 'REVIEW',
        confidenceScore: result.inspection?.confidence ?? (requestedMode === 'live' ? 0 : 0.94),
        flawsDetected: result.inspection?.flaws || [],
        summary: result.inspection?.summary || 'Automated optical inspection completed.',
        recommendations: result.inspection?.recommendations || '',
        inspectorModel: 'Gemini 3.8 Flash',
      });
    }
  } catch (err) {
    console.warn('Cloud SQL persist AI inspection note:', err);
  }
  res.json(result);
});

app.post('/api/compare-reference', async (req, res) => {
  const result = await callPythonBridge('vision_detect', req.body);
  res.json(result);
});

// -----------------------------------------------------------------------------
// 4. Human Inspections & Safety Actuation
// -----------------------------------------------------------------------------

app.post('/api/inspections/disposition', async (req, res) => {
  const requestedMode = (req.query.mode as string) || req.body?.mode || currentOperatingMode;
  if (requestedMode === 'live' && (!req.body?.component_id || !req.body?.inspector_name)) {
    return res.status(400).json({ status: 'ERROR', error: 'component_id and inspector_name are required in Live Mode.' });
  }
  const result = await callPythonBridge('post_inspection', req.body);
  // Persist human quality review into Cloud SQL
  try {
    const inspectionId = req.body.inspection_id || `INS-${Date.now().toString(36).toUpperCase()}`;
    await dbInsertInspectionReview({
      inspectionId,
      componentId: req.body.component_id || 'COMP-TB88-001',
      disposition: req.body.disposition || 'APPROVED',
      inspectorId: req.body.inspector_id || (requestedMode === 'live' ? '' : 'TECH-4091'),
      inspectorName: req.body.inspector_name || 'Sarah Jenkins',
      findings: req.body.findings || '',
      correctiveAction: req.body.corrective_action,
      as9100Code: 'D2-RIG-LOG',
      signature: req.body.signature || 'Inspector Sign-Off Logged',
    });
  } catch (err) {
    console.warn('Cloud SQL human review persist note:', err);
  }
  res.json(result);
});

app.get('/api/inspections', async (req, res) => {
  const requestedMode = (req.query.mode as string) || currentOperatingMode;
  try {
    const reviews = await dbGetInspectionReviews(50);
    if (requestedMode === 'live') {
      return res.json({ status: 'SUCCESS', mode: 'live', inspections: reviews || [] });
    }
    if (reviews && reviews.length > 0) {
      return res.json({ status: 'SUCCESS', inspections: reviews });
    }
  } catch (err: any) {
    if (requestedMode === 'live') {
      return res.status(503).json({ status: 'ERROR', mode: 'live', inspections: [], error: err?.message || 'Database unavailable' });
    }
    console.warn('Fallback to bridge for /api/inspections:', err);
  }
  const result = await callPythonBridge('get_inspections');
  res.json(result);
});

app.post('/api/safety/gate', async (req, res) => {
  const result = await callPythonBridge('safety_gate', req.body);
  res.json(result);
});

app.post('/api/safety/tray', async (req, res) => {
  const result = await callPythonBridge('safety_tray', req.body);
  res.json(result);
});

const liveAlertStates = new Map<string, { acknowledged: boolean; resolved: boolean; acknowledgedBy?: string; resolvedBy?: string; notes?: string }>();
const liveAlertSince = new Map<string, string>();
const liveWorkOrdersStore: Array<any> = [];

function getStableAlertTimestamp(id: string): string {
  let ts = liveAlertSince.get(id);
  if (!ts) {
    ts = new Date().toISOString();
    liveAlertSince.set(id, ts);
  }
  return ts;
}

app.get('/api/alerts', async (req, res) => {
  const requestedMode = (req.query.mode as string) || currentOperatingMode;
  if (requestedMode === 'live') {
    const dynamicAlerts: Array<any> = [];
    const gwConfigured = hasGatewayConfigured();
    const gwConnected = Boolean(latestGatewayCache && Date.now() - latestGatewayCache.timestamp < 15000);
    if (gwConfigured && !gwConnected) {
      const id = 'LIVE-ALT-GW-OFFLINE';
      const st = liveAlertStates.get(id);
      dynamicAlerts.push({
        id,
        severity: 'CRITICAL',
        type: 'BLE gateway offline',
        componentId: 'GAO-217030-GATEWAY',
        timestamp: getStableAlertTimestamp(id),
        message: 'Live BLE gateway stream has not reported within timeout window.',
        acknowledged: Boolean(st?.acknowledged),
        resolved: Boolean(st?.resolved),
        acknowledgedBy: st?.acknowledgedBy,
        recommendedAction: 'Check GAO 217030 gateway HTTP endpoint and power supply.',
      });
    } else {
      liveAlertSince.delete('LIVE-ALT-GW-OFFLINE');
    }

    const ctrlConfigured = hasControllerConfigured();
    if (ctrlConfigured && !isLiveControllerConnected()) {
      const id = 'LIVE-ALT-ESP32-OFFLINE';
      const st = liveAlertStates.get(id);
      dynamicAlerts.push({
        id,
        severity: 'WARNING',
        type: 'ESP32 controller offline',
        componentId: 'ESP32-WROOM-32',
        timestamp: getStableAlertTimestamp(id),
        message: 'Physical ESP32 station controller heartbeat not detected (>5.0s limit). Release gate remains locked.',
        acknowledged: Boolean(st?.acknowledged),
        resolved: Boolean(st?.resolved),
        acknowledgedBy: st?.acknowledgedBy,
        recommendedAction: 'Verify ESP32 controller power and heartbeat POST to /api/station/controller/heartbeat.',
      });
    } else {
      liveAlertSince.delete('LIVE-ALT-ESP32-OFFLINE');
    }

    if (isLiveControllerConnected() && liveControllerState.physicalEstopActive) {
      const id = 'LIVE-ALT-ESTOP-ACTIVE';
      const st = liveAlertStates.get(id);
      dynamicAlerts.push({
        id,
        severity: 'CRITICAL',
        type: 'E-STOP active',
        componentId: liveControllerState.controllerId || 'ESP32-LIVE',
        timestamp: getStableAlertTimestamp(id),
        message: 'Latching hardware Emergency Stop is engaged. Servos locked to safe state.',
        acknowledged: Boolean(st?.acknowledged),
        resolved: Boolean(st?.resolved),
        acknowledgedBy: st?.acknowledgedBy,
        recommendedAction: 'Clear obstruction, release E-Stop, and initiate manual reset.',
      });
    } else {
      liveAlertSince.delete('LIVE-ALT-ESTOP-ACTIVE');
    }

    return res.json({ status: 'SUCCESS', mode: 'live', alerts: dynamicAlerts.filter((a) => !a.resolved) });
  }
  const result = await callPythonBridge('get_alerts');
  res.json(result);
});

app.post('/api/alerts/:id/acknowledge', (req, res) => {
  const prev = liveAlertStates.get(req.params.id) || { acknowledged: false, resolved: false };
  liveAlertStates.set(req.params.id, {
    ...prev,
    acknowledged: true,
    acknowledgedBy: req.body?.user || 'Operator',
  });
  res.json({ status: 'SUCCESS', id: req.params.id, acknowledged: true });
});

app.post('/api/alerts/:id/resolve', (req, res) => {
  const prev = liveAlertStates.get(req.params.id) || { acknowledged: true, resolved: false };
  liveAlertStates.set(req.params.id, {
    ...prev,
    acknowledged: true,
    resolved: true,
    resolvedBy: req.body?.user || 'Quality Inspector',
    notes: req.body?.notes || '',
  });
  res.json({ status: 'SUCCESS', id: req.params.id, resolved: true });
});

app.get('/api/work-orders', (req, res) => {
  const requestedMode = (req.query.mode as string) || currentOperatingMode;
  if (requestedMode === 'live') {
    return res.json({ status: 'SUCCESS', mode: 'live', work_orders: liveWorkOrdersStore });
  }
  res.json({ status: 'SUCCESS', mode: 'demo', work_orders: [] });
});

app.post('/api/work-orders', (req, res) => {
  const body = req.body || {};
  const item = {
    id: body.id || `WO-${Date.now().toString().slice(-4)}`,
    componentId: body.componentId || '',
    partNumber: body.partNumber || '',
    title: body.title || 'Inspection Task',
    workType: body.workType || body.title || 'Inspection',
    type: body.type || 'Inspection',
    priority: body.priority || 'MEDIUM',
    status: body.status || 'Open',
    assignedTo: body.assignedTo || body.assignedEngineer || '',
    assignedEngineer: body.assignedEngineer || body.assignedTo || '',
    assignedArea: body.assignedArea || gatewayRuntimeConfig.stationId,
    inspectionRequirement: body.inspectionRequirement || '',
    createdDate: body.createdDate || new Date().toISOString().slice(0, 10),
    dueDate: body.dueDate || '',
    description: body.description || '',
    notes: body.notes || body.description || '',
  };
  liveWorkOrdersStore.unshift(item);
  res.status(201).json({ status: 'SUCCESS', work_order: item });
});

app.patch('/api/work-orders/:id', (req, res) => {
  const idx = liveWorkOrdersStore.findIndex((w) => w.id === req.params.id);
  if (idx === -1) {
    return res.status(404).json({ status: 'ERROR', error: 'Work order not found' });
  }
  liveWorkOrdersStore[idx] = { ...liveWorkOrdersStore[idx], ...(req.body || {}) };
  res.json({ status: 'SUCCESS', work_order: liveWorkOrdersStore[idx] });
});

app.get('/api/events', async (req, res) => {
  const requestedMode = (req.query.mode as string) || currentOperatingMode;
  try {
    const logs = await dbGetAuditLogs(100);
    if (requestedMode === 'live') {
      return res.json({ status: 'SUCCESS', mode: 'live', events: logs || [] });
    }
    if (logs && logs.length > 0) {
      return res.json({ status: 'SUCCESS', events: logs });
    }
  } catch (err: any) {
    if (requestedMode === 'live') {
      return res.status(503).json({ status: 'ERROR', mode: 'live', events: [], error: err?.message || 'Database unavailable' });
    }
    console.warn('Fallback to bridge for /api/events:', err);
  }
  const result = await callPythonBridge('get_events');
  res.json(result);
});

app.post('/api/inspections', async (req, res) => {
  try {
    const requestedMode = (req.query.mode as string) || req.body?.mode || currentOperatingMode;
    const { component_id, disposition, inspector_id, inspector_name, findings, corrective_action, signature } = req.body || {};
    if (requestedMode === 'live' && (!component_id || !inspector_name)) {
      return res.status(400).json({ error: 'component_id and inspector_name are required in Live Mode.' });
    }
    const inspectionId = req.body.inspection_id || `INS-${Date.now().toString(36).toUpperCase()}`;
    const review = await dbInsertInspectionReview({
      inspectionId,
      componentId: component_id || 'COMP-TB88-001',
      disposition: disposition || 'APPROVED',
      inspectorId: inspector_id || (requestedMode === 'live' ? '' : 'INSP-TECH-401'),
      inspectorName: inspector_name || 'Sarah Jenkins',
      findings: findings || '',
      correctiveAction: corrective_action,
      as9100Code: 'D2-RIG-LOG',
      signature: signature || 'Inspector Sign-Off Logged',
    });
    res.status(201).json({ status: 'SUCCESS', inspection: review });
  } catch (err: any) {
    console.error('Failed to create inspection review:', err);
    res.status(500).json({ error: err.message || 'Failed to create inspection review' });
  }
});

app.get('/api/handling-events', async (req, res) => {
  const requestedMode = (req.query.mode as string) || currentOperatingMode;
  try {
    const limit = req.query.limit ? parseInt(req.query.limit as string, 10) : 50;
    const events = await dbGetHandlingEvents(limit);
    res.json({ status: 'SUCCESS', mode: requestedMode, events: events || [] });
  } catch (err: any) {
    console.error('Failed to get handling events:', err);
    res.status(503).json({ status: 'ERROR', mode: requestedMode, events: [], error: err.message || 'Failed to get handling events' });
  }
});

app.post('/api/handling-events', async (req, res) => {
  try {
    const requestedMode = (req.query.mode as string) || req.body?.mode || currentOperatingMode;
    const { component_id, beacon_mac, risk_level, peak_g, peak_jerk, peak_tilt, action_taken, tray_servo_state, release_gate_state, ai_disposition, ai_explanation } = req.body || {};
    if (requestedMode === 'live' && !component_id) {
      return res.status(400).json({ error: 'component_id is required in Live Mode.' });
    }
    const eventId = req.body.event_id || `HE-${Date.now().toString(36).toUpperCase()}`;
    const event = await dbInsertHandlingEvent({
      eventId,
      componentId: component_id || 'COMP-TB88-001',
      beaconMac: beacon_mac || (requestedMode === 'live' ? '' : 'C3:44:88:A1:01:92'),
      riskLevel: risk_level || 'NOMINAL',
      peakG: parseFloat(peak_g ?? 0),
      peakJerk: parseFloat(peak_jerk ?? 0),
      peakTilt: parseFloat(peak_tilt ?? 0),
      shockExceeded: String(parseFloat(peak_g ?? 0) > 2.5),
      jerkExceeded: String(parseFloat(peak_jerk ?? 0) > 15.0),
      tiltExceeded: String(parseFloat(peak_tilt ?? 0) > 25.0),
      actionTaken: action_taken || 'ROUTINE_TRANSPORT',
      trayServoState: tray_servo_state || 'CLOSED',
      releaseGateState: release_gate_state || 'OPEN',
      aiDisposition: ai_disposition,
      aiExplanation: ai_explanation,
    });
    res.status(201).json({ status: 'SUCCESS', event });
  } catch (err: any) {
    console.error('Failed to record handling event:', err);
    res.status(500).json({ error: err.message || 'Failed to record handling event' });
  }
});

app.get('/api/dashboard', async (req, res) => {
  const requestedMode = (req.query.mode as string) || currentOperatingMode;
  try {
    const metrics = await getDatabaseMetrics();
    const recentHandling = await dbGetHandlingEvents(5).catch(() => []);
    const recentReviews = await dbGetInspectionReviews(5).catch(() => []);
    res.json({
      status: 'SUCCESS',
      mode: requestedMode,
      database: metrics,
      summary: {
        componentsCount: metrics.counts?.components ?? 0,
        beaconsCount: metrics.counts?.beacons ?? 0,
        gatewaysCount: metrics.counts?.gateways ?? 0,
        handlingEventsCount: metrics.counts?.handlingEvents ?? 0,
        inspectionsCount: metrics.counts?.qualityReviews ?? 0,
        auditLogsCount: metrics.counts?.auditLogs ?? 0,
      },
      recentHandling: recentHandling || [],
      recentReviews: recentReviews || [],
      timestamp: new Date().toISOString(),
    });
  } catch (err: any) {
    console.warn('Dashboard metrics error:', err?.message || err);
    res.status(503).json({
      status: 'ERROR',
      mode: requestedMode,
      database: { connected: false },
      summary: {
        componentsCount: 0,
        beaconsCount: 0,
        gatewaysCount: 0,
        handlingEventsCount: 0,
        inspectionsCount: 0,
        auditLogsCount: 0,
      },
      recentHandling: [],
      recentReviews: [],
      error: err?.message || 'Database unavailable',
    });
  }
});

app.post('/api/demo/run', async (req, res) => {
  const requestedMode = (req.query.mode as string) || req.body?.mode || currentOperatingMode;
  if (requestedMode === 'live') {
    return res.status(400).json({ status: 'ERROR', error: 'Demo run is disabled in Live Mode.' });
  }
  const result = await callPythonBridge('run_demo', req.body);
  res.json(result);
});

// -----------------------------------------------------------------------------
// 5. PostgreSQL Database Status & Schema
// -----------------------------------------------------------------------------

app.get('/api/db/status', async (req, res) => {
  try {
    const metrics = await getDatabaseMetrics();
    res.json({
      status: 'SUCCESS',
      db: {
        database_type: 'Cloud SQL Developer Edition (PostgreSQL 16)',
        region: 'asia-southeast1',
        is_connected: metrics.connected,
        tables: metrics.counts,
      },
    });
  } catch (err: any) {
    console.warn('Database status check fallback:', err?.message || err);
    res.json({
      status: 'SUCCESS',
      db: {
        database_type: 'Cloud SQL Developer Edition (PostgreSQL 16)',
        region: 'asia-southeast1',
        is_connected: false,
        tables: {},
      },
    });
  }
});

app.get('/api/db/schema', async (req, res) => {
  const result = await callPythonBridge('get_db_schema');
  res.json(result);
});


// Background synthetic line-simulator removed to keep Demo Mode and Live Mode strictly separate.



// -----------------------------------------------------------------------------
// Health Check
// -----------------------------------------------------------------------------

app.get('/api/healthz', (req, res) => {
  const policy = getD2Policy();
  res.json({
    status: 'ok',
    gateway: 'GAO 217030 BLE Gateway',
    beacons: 'KKM S5 Sensor Beacon (1 active, low-rate telemetry)',
    high_rate_capture: `${policy?.high_rate_capture?.sample_rate_hz ?? 400} Hz window ingestion`,
    database: 'PostgreSQL D2 Traceability Schema',
    ai_engine: 'Google Gemini Narration (Advisory Only)',
    disclaimer: policy?.disclaimer || 'Demonstration design, not a certified aerospace inspection or safety system.',
    timestamp: new Date().toISOString(),
  });
});

// -----------------------------------------------------------------------------
// Server Setup with WebSocket Streaming
// -----------------------------------------------------------------------------

async function startServer() {
  const server = http.createServer(app);

  // Initialize WebSocket server on /ws/telemetry
  const wss = new WebSocketServer({ server, path: '/ws/telemetry' });

  wss.on('connection', (ws: WebSocket) => {
    console.log('🔌 [WebSocket] Client connected to live telemetry stream');

    ws.send(JSON.stringify({
      type: 'CONNECTION_ESTABLISHED',
      gateway: 'GAO 217030 BLE Gateway',
      rate_hz: 2.5,
      timestamp: Date.now()
    }));

    ws.on('message', async (message: string) => {
      try {
        const parsed = JSON.parse(message.toString());
        if (parsed.type === 'SET_SCENARIO') {
          await callPythonBridge('simulation_control', { scenario: parsed.scenario });
          ws.send(JSON.stringify({ type: 'SCENARIO_ACK', scenario: parsed.scenario }));
        } else if (parsed.type === 'SET_MODE') {
          await callPythonBridge('set_hardware_mode', { mode: parsed.mode });
          ws.send(JSON.stringify({ type: 'MODE_ACK', mode: parsed.mode }));
        }
      } catch (e) {
        // Ignore unparseable client messages
      }
    });

    ws.on('close', () => {
      console.log('🔌 [WebSocket] Client disconnected');
    });
  });

  // Background broadcast interval: only push simulation telemetry in demo mode
  setInterval(async () => {
    if (wss.clients.size > 0 && currentOperatingMode === 'demo') {
      try {
        const telemetryRes = await callPythonBridge('get_device_telemetry', { mac: 'C3:44:88:A1:01:92' });
        const gatewayRes = await callPythonBridge('get_gateway_status');
        const stationRes = await callPythonBridge('get_station_hardware');
        const payload = JSON.stringify({
          type: 'TELEMETRY_UPDATE',
          gateway: gatewayRes?.data,
          station: stationRes?.data,
          servo_tray: stationRes?.data?.servos?.inspection_tray || gatewayRes?.data?.servo_tray,
          servo_gate: stationRes?.data?.servos?.quarantine_gate || gatewayRes?.data?.servo_gate,
          switch_tray: stationRes?.data?.switches?.tray_confirm || gatewayRes?.data?.switch_tray,
          switch_gate: stationRes?.data?.switches?.gate_confirm || gatewayRes?.data?.switch_gate,
          workflow_step: stationRes?.data?.workflow_step || gatewayRes?.data?.workflow_step,
          handling_classification: stationRes?.data?.handling_classification || gatewayRes?.data?.handling_classification,
          latest_telemetry: telemetryRes?.telemetry?.slice(-2),
          timestamp: Date.now()
        });

        for (const client of wss.clients) {
          if (client.readyState === WebSocket.OPEN) {
            client.send(payload);
          }
        }
      } catch (err) {
        // suppress interval errors
      }
    }
  }, 400);

  const isProduction = process.env.NODE_ENV === 'production';

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('/{*path}', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Aerospace GAO 217030 & KKM S5 Handling Platform running at http://0.0.0.0:${PORT}`);
    console.log(`WebSocket live telemetry available at ws://0.0.0.0:${PORT}/ws/telemetry`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
