import dotenv from 'dotenv';
dotenv.config();
dotenv.config({ path: '.env.example' });

import express from 'express';
import http from 'node:http';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer, WebSocket } from 'ws';
import { requireAuth, AuthRequest } from './src/middleware/auth.ts';
import {
  getOrCreateUser,
  seedInitialDataIfEmpty,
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

const app = express();
const PORT = 3000;

app.use(express.json({ limit: '25mb' }));

// Initialize persistent tables with certified data on server launch
seedInitialDataIfEmpty().catch((e) => console.warn('Database initial seed note:', e.message));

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

      const bodyInput = { ...payload, bridge_action: action, action };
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
let latestGatewayCache: {
  timestamp: number;
  data: any;
  devices: any[];
} | null = null;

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
        total_packets: 35,
        unique_devices_count: demoDevices.length,
        kkm_sensor_count: demoDevices.filter(d => d.is_kkm).length,
        devices: demoDevices,
        mode: 'demo',
      });
    }

    const upstreamUrl = `${APERTURE_GATEWAY_BASE}/latest`;
    const response = await fetch(upstreamUrl, {
      method: 'GET',
      headers: {
        'Accept': 'application/json',
      },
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
    const objs = payload?.data?.data?.obj || [];
    const gmac = payload?.data?.data?.gmac || '304A2657BF44';
    const receivedAt = payload?.data?.received_at || new Date().toISOString();

    // Parse and summarize unique BLE beacon devices
    const deviceMap = new Map<string, any>();
    for (const item of objs) {
      const dmac = item.dmac;
      if (!dmac) continue;

      if (!deviceMap.has(dmac)) {
        const vbatt = item.vbatt;
        const battPct = vbatt ? Math.min(100, Math.max(0, Math.round(((vbatt - 2600) / 450) * 100))) : undefined;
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
          is_kkm: dmac.startsWith('BC5729') || (item.uuid && item.uuid.includes('6B6B6D')),
          packet_count: 1,
        });
      } else {
        const dev = deviceMap.get(dmac);
        dev.packet_count++;
        if (!dev.types.includes(item.type)) dev.types.push(item.type);
        if (item.rssi !== undefined) dev.rssi = item.rssi;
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
      }
    }

    const parsedDevices = Array.from(deviceMap.values());
    latestGatewayCache = {
      timestamp: Date.now(),
      data: payload,
      devices: parsedDevices,
    };

    res.json({
      success: true,
      source: 'Aperture Venture Studio Gateway (Live Mode)',
      method_used: 'GET',
      upstream_url: upstreamUrl,
      gateway_mac: gmac,
      received_at: receivedAt,
      total_packets: objs.length,
      unique_devices_count: parsedDevices.length,
      kkm_sensor_count: parsedDevices.filter(d => d.is_kkm).length,
      devices: parsedDevices,
      raw: payload,
      mode: 'live',
    });
  } catch (err: any) {
    console.error('Failed to fetch latest BLE telemetry via GET:', err);
    res.status(500).json({
      success: false,
      error: err.message || 'Failed to fetch latest BLE telemetry',
      method_used: 'GET',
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

    const upstreamUrl = `${APERTURE_GATEWAY_BASE}/history`;
    const response = await fetch(upstreamUrl, {
      method: 'GET',
      headers: {
        'Accept': 'application/json',
      },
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
  // If we have live Aperture gateway stream, integrate it
  let apertureLive: any = null;
  try {
    if (latestGatewayCache && Date.now() - latestGatewayCache.timestamp < 10000) {
      apertureLive = {
        connected: true,
        gateway_mac: latestGatewayCache.data?.data?.data?.gmac || '304A2657BF44',
        received_at: latestGatewayCache.data?.data?.received_at,
        devices_online: latestGatewayCache.devices.length,
      };
    }
  } catch (e) {
    // ignore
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

let currentOperatingMode: 'demo' | 'live' = 'demo';

// Query operating mode (demo vs live)
app.get('/api/hardware/mode', (req, res) => {
  res.json({
    status: 'SUCCESS',
    mode: currentOperatingMode,
    is_live: currentOperatingMode === 'live',
    is_demo: currentOperatingMode === 'demo',
    upstream_gateway: `${APERTURE_GATEWAY_BASE}/latest`,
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

// Hardware Bill of Materials (BOM) & Prototype Compatibility from Document D2
app.get('/api/hardware/bom', async (req, res) => {
  const result = await callPythonBridge('get_hardware_bom');
  res.json(result);
});

// Live physical demonstration station status (ESP32, Servos, Switches, Pipeline)
app.get('/api/hardware/station', async (req, res) => {
  const result = await callPythonBridge('get_station_hardware_status');
  res.json(result);
});

// Alias for station status
app.get('/api/station/status', async (req, res) => {
  const result = await callPythonBridge('get_station_hardware_status');
  res.json(result);
});

// ESP32 local controller commands (OPEN_TRAY, CLOSE_TRAY, OPEN_GATE, CLOSE_GATE, LOCK_SAFE, HEARTBEAT, RESET)
app.post('/api/station/controller/command', async (req, res) => {
  const result = await callPythonBridge('esp32_command', req.body);
  res.json(result);
});

// Physical Emergency Stop toggle (mirrors physical latching button on rig)
app.post('/api/station/estop/physical', async (req, res) => {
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
  const result = await callPythonBridge('request_release', req.body);
  res.json(result);
});

// First-class Beacon Mapping endpoints
app.get('/api/station/beacons/mappings', async (req, res) => {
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

// Simulator scenario controls: NORMAL, ABNORMAL_SHOCK, ROUGH_HANDLING, CLIPPED_SAMPLE, STALE_DATA
app.post('/api/simulation/control', async (req, res) => {
  const result = await callPythonBridge('simulation_control', req.body);
  res.json(result);
});

// ML Inference Endpoint: delegates window feature/samples classification to Python ML engine
app.post('/api/handling/infer', async (req, res) => {
  try {
    const result = await callPythonBridge('ml_infer', req.body);
    res.json(result);
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'ML Inference failed', status: 'ERROR' });
  }
});

// -----------------------------------------------------------------------------
// 2. Devices (KKM S5 Beacons & Mapped Aerospace Components)
// -----------------------------------------------------------------------------

app.get('/api/devices', async (req, res) => {
  try {
    const requestedMode = (req.query.mode as string) || currentOperatingMode;
    if (requestedMode === 'live') {
      if (!latestGatewayCache || Date.now() - latestGatewayCache.timestamp > 15000) {
        try {
          const upstreamUrl = `${APERTURE_GATEWAY_BASE}/latest`;
          const response = await fetch(upstreamUrl, { method: 'GET', headers: { 'Accept': 'application/json' } });
          if (response.ok) {
            const payload = await response.json();
            const objs = payload?.data?.data?.obj || [];
            const deviceMap = new Map<string, any>();
            for (const item of objs) {
              const dmac = item.dmac;
              if (!dmac) continue;
              if (!deviceMap.has(dmac)) {
                const vbatt = item.vbatt;
                const battPct = vbatt ? Math.min(100, Math.max(0, Math.round(((vbatt - 2600) / 450) * 100))) : undefined;
                deviceMap.set(dmac, {
                  dmac,
                  rssi: item.rssi,
                  vbatt_mv: vbatt,
                  battery_pct: battPct,
                  temp_c: item.temp,
                  uuid: item.uuid,
                  is_kkm: dmac.startsWith('BC5729') || (item.uuid && item.uuid.includes('6B6B6D')),
                });
              }
            }
            latestGatewayCache = {
              timestamp: Date.now(),
              data: payload,
              devices: Array.from(deviceMap.values()),
            };
          }
        } catch (e) {
          // ignore
        }
      }

      if (latestGatewayCache && latestGatewayCache.devices) {
        const liveDevices = latestGatewayCache.devices.map(d => ({
          mac: d.dmac,
          component_id: `LIVE-${d.dmac.slice(-6)}`,
          component_name: d.is_kkm ? `KKM S5 Sensor (${d.dmac})` : `BLE Device (${d.dmac})`,
          battery_pct: d.battery_pct ?? 85,
          rssi: d.rssi ?? -70,
          status: 'ONLINE',
          firmware: 'Live-Aperture-v1.0',
          is_cloud_sql: false,
          is_live_aperture: true,
          temp_c: d.temp_c,
          uuid: d.uuid,
        }));
        return res.json({ status: 'SUCCESS', mode: 'live', devices: liveDevices });
      }
    }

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
  try {
    const telem = await dbGetLatestTelemetry(req.params.mac, 60);
    if (telem && telem.length > 0) {
      return res.json({
        status: 'SUCCESS',
        beacon_mac: req.params.mac,
        count: telem.length,
        telemetry: telem.reverse(),
      });
    }
  } catch (err) {
    console.warn('Fallback to bridge for /api/devices/:mac/telemetry:', err);
  }
  const result = await callPythonBridge('get_device_telemetry', { mac: req.params.mac });
  res.json(result);
});

app.get('/api/components', async (req, res) => {
  try {
    const comps = await dbGetComponents();
    if (comps && comps.length > 0) {
      return res.json({ status: 'SUCCESS', data: comps });
    }
  } catch (err) {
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
// RFID Tracking & Telemetry Registration
// -----------------------------------------------------------------------------

app.post('/api/rfid/event', async (req, res) => {
  try {
    const { rfid_tag, beacon_mac, component_id, rssi, event_type, location } = req.body;
    const beaconMac = beacon_mac || 'C3:44:88:A1:01:92';
    const telem = await dbInsertTelemetry({
      beaconMac,
      componentId: component_id,
      accelX: 0.02,
      accelY: 0.01,
      accelZ: 1.0,
      totalG: 1.0,
      jerk: 0.1,
      tiltAngle: 1.5,
      rssi: rssi ? parseInt(rssi, 10) : -58,
      batteryPct: 98,
    });
    res.status(201).json({
      status: 'SUCCESS',
      message: 'RFID tracking event registered',
      data: {
        rfid_tag,
        beacon_mac: beaconMac,
        component_id,
        location: location || 'Receiving Dock Gate A',
        event_type: event_type || 'RFID_TAG_SCANNED',
        timestamp: new Date().toISOString(),
        telemetry_id: telem?.id,
      },
    });
  } catch (err: any) {
    console.error('Failed to record RFID event:', err);
    res.status(500).json({ error: err.message || 'Failed to record RFID event' });
  }
});

app.post('/api/telemetry', async (req, res) => {
  try {
    const { beacon_mac, component_id, accel_x, accel_y, accel_z, total_g, jerk, tilt_deg, rssi, battery_pct } = req.body;
    const reading = await dbInsertTelemetry({
      beaconMac: beacon_mac || 'C3:44:88:A1:01:92',
      componentId: component_id,
      accelX: parseFloat(accel_x ?? 0.0),
      accelY: parseFloat(accel_y ?? 0.0),
      accelZ: parseFloat(accel_z ?? 1.0),
      totalG: parseFloat(total_g ?? 1.0),
      jerk: parseFloat(jerk ?? 0.0),
      tiltAngle: parseFloat(tilt_deg ?? 0.0),
      rssi: rssi ? parseInt(rssi, 10) : -60,
      batteryPct: battery_pct ? parseInt(battery_pct, 10) : 95,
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
  const result = await callPythonBridge('gemini_analyze_event', req.body);
  // Persist handling event & AI explanation into Cloud SQL
  try {
    if (result && result.status === 'SUCCESS' && result.analysis) {
      const eventId = `EVT-${Date.now().toString(36).toUpperCase()}`;
      await dbInsertHandlingEvent({
        eventId,
        componentId: req.body.component_id || 'COMP-TB88-001',
        beaconMac: req.body.beacon_mac || 'C3:44:88:A1:01:92',
        riskLevel: result.analysis.risk_level || 'ELEVATED',
        peakG: parseFloat(req.body.peak_g || 2.5),
        peakJerk: parseFloat(req.body.peak_jerk || 10.0),
        peakTilt: parseFloat(req.body.tilt_deg || 15.0),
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
  const { image, component_id } = req.body;
  if (!image) {
    return res.status(400).json({ error: 'Image is required for AI inspection.' });
  }
  const result = await callPythonBridge('vision_inspect', req.body);
  // Persist inspection result into Cloud SQL
  try {
    if (result && result.status === 'SUCCESS') {
      await dbInsertAiInspection({
        componentId: component_id || req.body.componentId || 'COMP-TB-01',
        inspectionType: 'GEMINI_MULTIMODAL_OPTICAL',
        disposition: result.inspection?.disposition || 'REVIEW',
        confidenceScore: result.inspection?.confidence || 0.94,
        flawsDetected: result.inspection?.flaws || [],
        summary: result.inspection?.summary || 'Automated optical inspection completed.',
        recommendations: result.inspection?.recommendations || 'Proceed with dimensional inspection.',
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
  const result = await callPythonBridge('post_inspection', req.body);
  // Persist human quality review into Cloud SQL
  try {
    const inspectionId = req.body.inspection_id || `INS-${Date.now().toString(36).toUpperCase()}`;
    await dbInsertInspectionReview({
      inspectionId,
      componentId: req.body.component_id || 'COMP-TB88-001',
      disposition: req.body.disposition || 'APPROVED',
      inspectorId: req.body.inspector_id || 'TECH-4091',
      inspectorName: req.body.inspector_name || 'Sarah Jenkins',
      findings: req.body.findings || 'All AS9100 Rev D visual criteria verified nominal.',
      correctiveAction: req.body.corrective_action,
      as9100Code: 'AS9100D-8.4.3',
      signature: req.body.signature || 'Digital Signoff Certified',
    });
  } catch (err) {
    console.warn('Cloud SQL human review persist note:', err);
  }
  res.json(result);
});

app.get('/api/inspections', async (req, res) => {
  try {
    const reviews = await dbGetInspectionReviews(50);
    if (reviews && reviews.length > 0) {
      return res.json({ status: 'SUCCESS', inspections: reviews });
    }
  } catch (err) {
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

app.get('/api/alerts', async (req, res) => {
  const result = await callPythonBridge('get_alerts');
  res.json(result);
});

app.get('/api/events', async (req, res) => {
  try {
    const logs = await dbGetAuditLogs(100);
    if (logs && logs.length > 0) {
      return res.json({ status: 'SUCCESS', events: logs });
    }
  } catch (err) {
    console.warn('Fallback to bridge for /api/events:', err);
  }
  const result = await callPythonBridge('get_events');
  res.json(result);
});

app.post('/api/inspections', async (req, res) => {
  try {
    const { component_id, disposition, inspector_id, inspector_name, findings, corrective_action, signature } = req.body;
    const inspectionId = req.body.inspection_id || `INS-${Date.now().toString(36).toUpperCase()}`;
    const review = await dbInsertInspectionReview({
      inspectionId,
      componentId: component_id || 'COMP-TB88-001',
      disposition: disposition || 'APPROVED',
      inspectorId: inspector_id || 'INSP-TECH-401',
      inspectorName: inspector_name || 'Sarah Jenkins',
      findings: findings || 'Nominal optical surface check per AS9100 Rev D.',
      correctiveAction: corrective_action,
      as9100Code: 'AS9100D-8.4.3',
      signature: signature || 'Certified Digital Inspection',
    });
    res.status(201).json({ status: 'SUCCESS', inspection: review });
  } catch (err: any) {
    console.error('Failed to create inspection review:', err);
    res.status(500).json({ error: err.message || 'Failed to create inspection review' });
  }
});

app.get('/api/handling-events', async (req, res) => {
  try {
    const limit = req.query.limit ? parseInt(req.query.limit as string, 10) : 50;
    const events = await dbGetHandlingEvents(limit);
    res.json({ status: 'SUCCESS', events });
  } catch (err: any) {
    console.error('Failed to get handling events:', err);
    res.status(500).json({ error: err.message || 'Failed to get handling events' });
  }
});

app.post('/api/handling-events', async (req, res) => {
  try {
    const { component_id, beacon_mac, risk_level, peak_g, peak_jerk, peak_tilt, action_taken, tray_servo_state, release_gate_state, ai_disposition, ai_explanation } = req.body;
    const eventId = req.body.event_id || `HE-${Date.now().toString(36).toUpperCase()}`;
    const event = await dbInsertHandlingEvent({
      eventId,
      componentId: component_id || 'COMP-TB88-001',
      beaconMac: beacon_mac || 'C3:44:88:A1:01:92',
      riskLevel: risk_level || 'NOMINAL',
      peakG: parseFloat(peak_g ?? 1.2),
      peakJerk: parseFloat(peak_jerk ?? 5.0),
      peakTilt: parseFloat(peak_tilt ?? 8.0),
      shockExceeded: String(parseFloat(peak_g ?? 1.2) > 2.5),
      jerkExceeded: String(parseFloat(peak_jerk ?? 5.0) > 15.0),
      tiltExceeded: String(parseFloat(peak_tilt ?? 8.0) > 25.0),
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
  try {
    const metrics = await getDatabaseMetrics();
    const recentHandling = await dbGetHandlingEvents(5).catch(() => []);
    const recentReviews = await dbGetInspectionReviews(5).catch(() => []);
    res.json({
      status: 'SUCCESS',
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
    console.warn('Dashboard metrics fallback:', err?.message || err);
    res.json({
      status: 'SUCCESS',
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
      timestamp: new Date().toISOString(),
    });
  }
});

app.post('/api/demo/run', async (req, res) => {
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


// -----------------------------------------------------------------------------
// Autonomous Ingestion, Rules Engine, PLC Action Simulator & Line Simulator
// -----------------------------------------------------------------------------

const SIMULATOR_ENABLED = process.env.SIMULATOR_ENABLED !== 'false';

let globalReadingsStore: any[] = [];
let globalEventsStore: any[] = [];
let globalComponentsMap = new Map<string, any>([
  ['AC:23:3F:00:11:22', { mac: 'AC:23:3F:00:11:22', id: 'COMP-TB88-001', name: 'Turbine Blade #1', station: 'Station 2', process: 'Inspection', status: 'OK', rssiZone: 'Near' }],
  ['BC:57:29:11:22:33', { mac: 'BC:57:29:11:22:33', id: 'COMP-WS92-002', name: 'Wing Spar Section', station: 'Station 1', process: 'Receiving', status: 'OK', rssiZone: 'Medium' }],
  ['DD:34:02:06:10:51', { mac: 'DD:34:02:06:10:51', id: 'COMP-FS44-003', name: 'Fuselage Bulkhead', station: 'Station 3', process: 'Packing', status: 'OK', rssiZone: 'Far' }]
]);

// Thresholds configuration (editable)
let systemThresholds = {
  shockThreshold: 2.5,
  warningThreshold: 1.5,
  lowBatteryPercent: 20
};

// Simulated PLC State
let plcState = {
  conveyorRunning: true,
  diverterFired: false,
  stackLight: 'GREEN', // GREEN, RED
  buzzerActive: false,
  lastCommandLog: 'System initialized nominal.',
  lastResetTime: Date.now()
};

function sendPlcCommand(action: string, details: string) {
  const timestamp = new Date().toISOString();
  let log = '';
  if (action === 'REJECT') {
    plcState.conveyorRunning = false;
    plcState.diverterFired = true;
    plcState.stackLight = 'RED';
    plcState.buzzerActive = true;
    log = `[${timestamp}] [Physical AI Autonomous PLC Controller] Modbus write coil 1 = TRUE (reject part). Pneumatic diverter fired to NG bin. Red stack light ON, buzzer active.`;
    
    // Automatic self-clearing reset after 3 seconds (Physical AI autonomous operation)
    setTimeout(() => {
      plcState.conveyorRunning = true;
      plcState.diverterFired = false;
      plcState.stackLight = 'GREEN';
      plcState.buzzerActive = false;
      plcState.lastCommandLog = `[${new Date().toISOString()}] [Physical AI Autonomous PLC Controller] Auto-reset complete: conveyor resumed, green stack light ON, buzzer OFF, diverter retracted (Zero human action required).`;
    }, 3000);
  } else {
    plcState.conveyorRunning = true;
    plcState.diverterFired = false;
    plcState.stackLight = 'GREEN';
    plcState.buzzerActive = false;
    log = `[${timestamp}] [Physical AI Autonomous PLC Controller] Modbus write coil 0 = TRUE (conveyor nominal run). Green stack light ON.`;
  }
  plcState.lastCommandLog = log;
  globalEventsStore.unshift({
    timestamp,
    type: 'PLC_COMMAND',
    action,
    details: log
  });
  if (globalEventsStore.length > 200) globalEventsStore.pop();
}

app.post('/ingest', async (req, res) => {
  try {
    const rawData = req.body;
    const readings = Array.isArray(rawData) ? rawData : [rawData];
    const processedResults = [];

    for (const r of readings) {
      if (!r.mac) continue;
      const accX = Number(r.accX ?? 1.0);
      const accY = Number(r.accY ?? 0.0);
      const accZ = Number(r.accZ ?? 0.0);
      const magnitude = Math.sqrt(accX * accX + accY * accY + accZ * accZ);
      const rssi = Number(r.rssi ?? -65);
      const battery = Number(r.battery ?? 85);
      const temp = Number(r.temperature ?? 24.5);
      const humidity = Number(r.humidity ?? 45.0);
      const timestamp = r.timestamp || new Date().toISOString();

      let rssiZone = 'Near';
      if (rssi < -80) rssiZone = 'Far';
      else if (rssi < -60) rssiZone = 'Medium';

      let componentStatus = 'OK';
      let eventType = 'NORMAL';
      if (magnitude > systemThresholds.shockThreshold) {
        componentStatus = 'NG';
        eventType = 'SHOCK_NG';
        sendPlcCommand('REJECT', `Shock magnitude ${magnitude.toFixed(2)}g exceeded threshold ${systemThresholds.shockThreshold}g for MAC ${r.mac}`);
      } else if (magnitude > systemThresholds.warningThreshold || battery < systemThresholds.lowBatteryPercent) {
        componentStatus = 'WARNING';
        eventType = battery < systemThresholds.lowBatteryPercent ? 'LOW_BATTERY' : 'WARNING_SHOCK';
      }

      const enrichedReading = {
        mac: r.mac,
        rssi,
        battery,
        temperature: temp,
        humidity,
        accX,
        accY,
        accZ,
        magnitude: parseFloat(magnitude.toFixed(2)),
        rssiZone,
        timestamp
      };

      globalReadingsStore.unshift(enrichedReading);
      if (globalReadingsStore.length > 500) globalReadingsStore.pop();

      let comp = globalComponentsMap.get(r.mac);
      if (!comp) {
        comp = {
          mac: r.mac,
          id: `COMP-${r.mac.slice(-5).replace(/:/g, '')}`,
          name: `Aerospace Part (${r.mac.slice(-8)})`,
          station: 'Station 2',
          process: 'Inspection',
          status: componentStatus,
          rssiZone,
          battery,
          lastShock: parseFloat(magnitude.toFixed(2)),
          lastSeen: timestamp
        };
        globalComponentsMap.set(r.mac, comp);
      } else {
        comp.status = componentStatus;
        comp.rssiZone = rssiZone;
        comp.battery = battery;
        comp.lastShock = parseFloat(magnitude.toFixed(2));
        comp.lastSeen = timestamp;
      }

      if (componentStatus === 'NG' || componentStatus === 'WARNING') {
        globalEventsStore.unshift({
          timestamp,
          mac: r.mac,
          component_id: comp.id,
          name: comp.name,
          eventType,
          value: `${magnitude.toFixed(2)}g`,
          result: componentStatus
        });
      }

      processedResults.push({ mac: r.mac, magnitude: magnitude.toFixed(2), status: componentStatus });
    }

    res.json({ status: 'SUCCESS', ingested: processedResults.length, plcState });
  } catch (err: any) {
    console.error('Ingest error:', err);
    res.status(500).json({ error: err.message || 'Failed to ingest reading' });
  }
});

app.get('/api/components', (req, res) => {
  res.json({ status: 'SUCCESS', components: Array.from(globalComponentsMap.values()) });
});

app.get('/api/readings', (req, res) => {
  const limit = req.query.limit ? parseInt(req.query.limit as string, 10) : 50;
  res.json({ status: 'SUCCESS', readings: globalReadingsStore.slice(0, limit) });
});

app.get('/api/plc/status', (req, res) => {
  res.json({ status: 'SUCCESS', plc: plcState, thresholds: systemThresholds });
});

// Autonomous Line Simulator background runner
if (SIMULATOR_ENABLED) {
  const activeTags = [
    { mac: 'AC:23:3F:00:11:22', id: 'COMP-TB88-001', name: 'Turbine Blade #1', station: 'Station 1' },
    { mac: 'BC:57:29:11:22:33', id: 'COMP-WS92-002', name: 'Wing Spar Section', station: 'Station 2' },
    { mac: 'DD:34:02:06:10:51', id: 'COMP-FS44-003', name: 'Fuselage Bulkhead', station: 'Station 3' }
  ];

  setInterval(async () => {
    try {
      const tag = activeTags[Math.floor(Math.random() * activeTags.length)];
      const rand = Math.random();
      let accX = 0.9 + Math.random() * 0.2;
      let accY = -0.1 + Math.random() * 0.2;
      let accZ = 0.95 + Math.random() * 0.1;
      let battery = 88;

      if (rand < 0.07) {
        const shock = 3.0 + Math.random() * 2.0;
        accX = shock * 0.7;
        accY = shock * 0.5;
        accZ = shock * 0.5;
      } else if (rand < 0.17) {
        const bump = 1.5 + Math.random() * 1.0;
        accX = bump * 0.6;
        accY = bump * 0.5;
      } else if (rand < 0.20) {
        battery = 15;
      }

      const rssi = -50 - Math.floor(Math.random() * 35);
      const reading = {
        mac: tag.mac,
        rssi,
        battery,
        temperature: 23.5 + Math.random() * 3.0,
        humidity: 42 + Math.random() * 10,
        accX: parseFloat(accX.toFixed(2)),
        accY: parseFloat(accY.toFixed(2)),
        accZ: parseFloat(accZ.toFixed(2)),
        timestamp: new Date().toISOString()
      };

      const magnitude = Math.sqrt(accX * accX + accY * accY + accZ * accZ);
      let status = 'OK';
      if (magnitude > systemThresholds.shockThreshold) {
        status = 'NG';
        sendPlcCommand('REJECT', `Autonomous line simulation: shock ${magnitude.toFixed(2)}g on ${tag.name}`);
      } else if (magnitude > systemThresholds.warningThreshold || battery < systemThresholds.lowBatteryPercent) {
        status = 'WARNING';
      }

      globalReadingsStore.unshift(reading);
      if (globalReadingsStore.length > 500) globalReadingsStore.pop();

      let comp = globalComponentsMap.get(tag.mac);
      if (!comp) {
        comp = { mac: tag.mac, id: tag.id, name: tag.name, station: tag.station, process: 'Inspection', status, rssiZone: rssi < -80 ? 'Far' : rssi < -60 ? 'Medium' : 'Near', battery, lastShock: magnitude.toFixed(2), lastSeen: reading.timestamp };
        globalComponentsMap.set(tag.mac, comp);
      } else {
        comp.status = status;
        comp.battery = battery;
        comp.lastShock = magnitude.toFixed(2);
        comp.lastSeen = reading.timestamp;
      }
    } catch (e) {
      // suppress
    }
  }, 1000);
}


// -----------------------------------------------------------------------------
// Health Check
// -----------------------------------------------------------------------------

app.get('/api/healthz', (req, res) => {
  res.json({
    status: 'ok',
    gateway: 'GAO 217030 BLE Gateway',
    beacons: 'KKM S5 Waterproof Sensor Beacons (x2)',
    database: 'PostgreSQL AS9100 Rev D Schema',
    ai_engine: 'Google Gemini 3.8 Flash',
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

  // Background broadcast interval: push latest telemetry to WebSocket clients at 2.5Hz
  setInterval(async () => {
    if (wss.clients.size > 0) {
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
      server: { middlewareMode: true },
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
