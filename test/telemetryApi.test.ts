import test from 'node:test';
import assert from 'node:assert/strict';
import {
  fetchLatestBleTelemetry,
  fetchBleTelemetryHistory,
  extractAccelerationPoints,
  LatestBleTelemetryResponse,
  BleTelemetryHistoryResponse,
} from '../src/services/telemetryApi.ts';
import { mergeAccelerationBuffer } from '../src/hooks/useTelemetryData.ts';

test('telemetryApi: fetchLatestBleTelemetry returns parsed latest telemetry and surfaces HTTP errors cleanly', async () => {
  const originalFetch = globalThis.fetch;

  try {
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      assert.equal(String(input), '/api/gateway/ble/telemetry/latest?mode=live');
      return new Response(
        JSON.stringify({
          success: true,
          method_used: 'GET',
          gateway_mac: 'BC572900AABB',
          received_at: '2026-11-26T12:00:00.000Z',
          sample_rate_hz: 2.5,
          unique_devices_count: 1,
          has_accel_stream: true,
          devices: [
            {
              dmac: 'BC5729112233',
              rssi: -58,
              battery_pct: 92,
              is_kkm: true,
              has_accel: true,
              accel_x: 0.05,
              accel_y: -0.02,
              accel_z: 1.01,
              last_time: 1764158400,
            },
          ],
          mode: 'live',
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }) as typeof fetch;

    const latest = await fetchLatestBleTelemetry('live');
    assert.equal(latest.success, true);
    assert.equal(latest.gateway_mac, 'BC572900AABB');
    assert.equal(latest.devices.length, 1);

    globalThis.fetch = (async () =>
      new Response(
        JSON.stringify({ success: false, error: 'Upstream gateway unreachable' }),
        { status: 502, headers: { 'Content-Type': 'application/json' } }
      )) as typeof fetch;

    await assert.rejects(
      () => fetchLatestBleTelemetry('live'),
      /Upstream gateway unreachable/
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('telemetryApi: fetchBleTelemetryHistory and extractAccelerationPoints normalize mg and g units properly', async () => {
  const originalFetch = globalThis.fetch;

  try {
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      assert.equal(String(input), '/api/gateway/ble/telemetry/history?mode=live');
      return new Response(
        JSON.stringify({
          success: true,
          method_used: 'GET',
          count: 1,
          data: [
            {
              received_at: '2026-11-26T12:00:01.000Z',
              data: {
                gmac: 'BC572900AABB',
                obj: [
                  {
                    dmac: 'BC5729112233',
                    x0: 100, // 100 mg -> 0.1 g
                    y0: -50, // -50 mg -> -0.05 g
                    z0: 1000, // 1000 mg -> 1.0 g
                    rssi: -61,
                    vbatt: 3000,
                    time: 1764158401,
                  },
                ],
              },
            },
          ],
          mode: 'live',
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }) as typeof fetch;

    const history: BleTelemetryHistoryResponse = await fetchBleTelemetryHistory('live');
    assert.equal(history.count, 1);

    const latest: LatestBleTelemetryResponse = {
      success: true,
      method_used: 'GET',
      gateway_mac: 'BC572900AABB',
      received_at: '2026-11-26T12:00:02.000Z',
      unique_devices_count: 1,
      has_accel_stream: true,
      devices: [
        {
          dmac: 'BC5729112233',
          rssi: -59,
          battery_pct: 90,
          is_kkm: true,
          has_accel: true,
          accel_x: 0.02,
          accel_y: 0.01,
          accel_z: 1.48,
          last_time: 1764158402,
        },
      ],
      mode: 'live',
    };

    const points = extractAccelerationPoints(latest, history, 'live');
    assert.equal(points.length, 2);
    assert.equal(points[0].x, 0.1);
    assert.equal(points[0].z, 1);
    assert.ok(points[1].totalG > 1.47 && points[1].totalG < 1.5);
    assert.ok(points[1].jerk > 0);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('useTelemetryData buffer helper deduplicates points and caps buffer size', () => {
  const base = [
    {
      x: 0,
      y: 0,
      z: 1,
      totalG: 1,
      jerk: 0,
      pitch: 0,
      roll: 0,
      timestamp: 1000,
      deviceMac: 'AA:BB',
      sourceMode: 'live',
    },
  ];

  const incoming = [
    ...base,
    {
      x: 0.2,
      y: 0.1,
      z: 1.5,
      totalG: 1.5166,
      jerk: 0.5,
      pitch: 7.5,
      roll: 3.8,
      timestamp: 2000,
      deviceMac: 'AA:BB',
      sourceMode: 'live',
    },
  ];

  const merged = mergeAccelerationBuffer(base, incoming, 60);
  assert.equal(merged.length, 2);
  assert.equal(merged[0].timestamp, 1000);
  assert.equal(merged[1].timestamp, 2000);
});
