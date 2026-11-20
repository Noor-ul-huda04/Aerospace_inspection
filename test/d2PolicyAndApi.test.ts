import assert from 'node:assert/strict';
import { describe, it, after } from 'node:test';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const TMP_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'd2-api-test-'));
const STATE_PATH = path.join(TMP_DIR, 'runtime_state.json');

after(() => {
  fs.rmSync(TMP_DIR, { recursive: true, force: true });
});

function callBridge(bridgeAction: string, payload: Record<string, any> = {}): Promise<any> {
  return new Promise((resolve, reject) => {
    const proc = spawn('python3', ['python/api_bridge.py'], {
      cwd: process.cwd(),
      env: {
        ...process.env,
        PYTHONPATH: process.cwd(),
        D2_RUNTIME_STATE_PATH: STATE_PATH,
      },
    });
    let stdout = '';
    let stderr = '';
    proc.stdout.on('data', (d) => (stdout += d.toString()));
    proc.stderr.on('data', (d) => (stderr += d.toString()));
    proc.on('close', (code) => {
      if (code !== 0 && !stdout.trim()) {
        return reject(new Error(`Bridge exited ${code}: ${stderr}`));
      }
      try {
        resolve(JSON.parse(stdout.trim()));
      } catch (err) {
        reject(new Error(`Invalid JSON from bridge (${stdout}): ${err}`));
      }
    });
    proc.stdin.write(JSON.stringify({ bridge_action: bridgeAction, ...payload }));
    proc.stdin.end();
  });
}

function make400HzWindow(peakZ = 1.0, count = 800, clipped = false) {
  return Array.from({ length: count }, (_, i) => ({
    seq: i,
    timestamp: 1728420000000 + i * 2.5,
    x: clipped && i === 200 ? 15.95 : 0.02,
    y: 0.01,
    z: i === 200 ? peakZ : 1.0,
    clipped: clipped && i === 200,
  }));
}

describe('D2 Policy, Event Window & Controller Bridge Integration Tests', () => {
  it('routes 400 Hz nominal window through inference -> MODEL_UNAVAILABLE -> REVIEW_REQUIRED with score=null', async () => {
    const res = await callBridge('ingest_event_window', {
      event_id: 'TS-EV-400HZ-1',
      session_id: 'TS-SESS-1',
      component_id: 'COMP-TB88-001',
      sample_rate_hz: 400,
      accel_range_g: 16.0,
      unit: 'g',
      samples: make400HzWindow(1.02, 800, false),
    });

    assert.equal(res.status, 'SUCCESS');
    assert.equal(res.unit, 'g');
    assert.equal(res.sample_count, 800);
    assert.equal(res.model_result.model_status, 'MODEL_UNAVAILABLE');
    assert.equal(res.classification, 'REVIEW_REQUIRED');
    assert.equal(res.score, null);
    assert.equal(res.decision, 'REVIEW_REQUIRED');
    assert.equal(res.quarantine_latched, true);
  });

  it('deduplicates duplicate event_id and preserves latch across restarts', async () => {
    const payload = {
      event_id: 'TS-EV-DUP-99',
      session_id: 'TS-SESS-1',
      component_id: 'COMP-TB88-001',
      sample_rate_hz: 400,
      accel_range_g: 16.0,
      unit: 'g',
      samples: make400HzWindow(4.2, 800, false),
    };

    const first = await callBridge('ingest_event_window', payload);
    assert.equal(first.status, 'SUCCESS');
    assert.equal(first.duplicate_event, false);
    assert.equal(first.decision, 'INSPECTION_REQUIRED');
    assert.equal(first.quarantine_latched, true);

    // Subsequent subprocess invocation simulates restart -> same event_id returns duplicate_event=true
    const dup = await callBridge('ingest_event_window', payload);
    assert.equal(dup.duplicate_event, true);
    assert.equal(dup.event_id, 'TS-EV-DUP-99');

    // Persisted latch survives restart
    const status = await callBridge('get_station_hardware_status');
    assert.equal(status.station.quarantine_latched, true);
    assert.equal(status.station.decision_state, 'INSPECTION_REQUIRED');

    // Inspector clears latch (Policy Step e)
    const cleared = await callBridge('clear_quarantine', {
      inspector_name: 'Test Inspector',
      badge_number: 'QA-101',
      disposition: 'RELEASE_AUTHORIZED',
      reason_notes: 'Resetting test latch',
    });
    assert.equal(cleared.success, true);
    assert.equal(cleared.status, 'QUARANTINE_CLEARED');
  });

  it('handles clipped event windows -> INSPECTION_REQUIRED & gate blocked', async () => {
    const res = await callBridge('ingest_event_window', {
      event_id: 'TS-EV-CLIP-1',
      session_id: 'TS-SESS-2',
      component_id: 'COMP-TB88-001',
      sample_rate_hz: 400,
      accel_range_g: 16.0,
      unit: 'g',
      samples: make400HzWindow(15.95, 800, true),
    });

    assert.equal(res.decision, 'INSPECTION_REQUIRED');
    assert.equal(res.score, null);
    assert.equal(res.tray_action, 'OPEN_INSPECTION_TRAY');
    assert.equal(res.release_gate_action, 'CLOSED_BLOCKED');
    assert.equal(res.sequence_validation.is_clipped, true);

    await callBridge('clear_quarantine', {
      inspector_name: 'Test Inspector',
      badge_number: 'QA-101',
      disposition: 'RELEASE_AUTHORIZED',
      reason_notes: 'Clear clip test',
    });
  });

  it('flags low-rate ~2.5 Hz stream as REVIEW_REQUIRED with explicit low-rate label', async () => {
    const res = await callBridge('ingest_event_window', {
      event_id: 'TS-EV-LOWRATE-1',
      session_id: 'TS-SESS-3',
      component_id: 'COMP-TB88-001',
      sample_rate_hz: 2.5,
      accel_range_g: 16.0,
      unit: 'g',
      samples: make400HzWindow(1.0, 200, false),
    });

    assert.equal(res.classification, 'REVIEW_REQUIRED');
    assert.equal(res.decision, 'REVIEW_REQUIRED');
    assert.equal(res.score, null);
    assert.match(res.explanation, /short impact peaks may be missed; inspection-grade decision unavailable/i);
  });

  it('rejects unknown acceleration units', async () => {
    const res = await callBridge('ingest_event_window', {
      event_id: 'TS-EV-UNIT-ERR',
      session_id: 'TS-SESS-3',
      component_id: 'COMP-TB88-001',
      sample_rate_hz: 400,
      accel_range_g: 16.0,
      unit: 'm/s2',
      samples: make400HzWindow(1.0, 800, false),
    });
    assert.equal(res.status, 'ERROR');
    assert.match(res.error, /Unsupported acceleration unit/i);
  });

  it('enforces command_id idempotency, expired command rejection, and toggle rejection', async () => {
    const first = await callBridge('esp32_command', {
      action: 'OPEN_INSPECTION_TRAY',
      target: 'TRAY',
      command_id: 'TS-CMD-IDEM-1',
      operator_id: 'OP-TEST',
    });
    assert.equal(first.success, true);
    assert.equal(first.status, 'ACCEPTED');
    assert.equal(first.command_status, 'ACCEPTED');

    const replay = await callBridge('esp32_command', {
      action: 'OPEN_INSPECTION_TRAY',
      target: 'TRAY',
      command_id: 'TS-CMD-IDEM-1',
      operator_id: 'OP-TEST',
    });
    assert.equal(replay.idempotent_replay, true);

    const expired = await callBridge('esp32_command', {
      action: 'CLOSE_INSPECTION_TRAY',
      target: 'TRAY',
      command_id: 'TS-CMD-EXPIRED-1',
      expires_at: '2020-01-01T00:00:00Z',
    });
    assert.equal(expired.status, 'ERROR');
    assert.equal(expired.command_status, 'EXPIRED');

    const toggle = await callBridge('esp32_command', {
      action: 'TOGGLE_TRAY',
      target: 'TRAY',
      command_id: 'TS-CMD-TOG-1',
    });
    assert.equal(toggle.status, 'ERROR');
    assert.equal(toggle.command_status, 'REJECTED');
  });

  it('loads d2_policy.json timing limits confirming 5.0 s controller heartbeat, camera auto-release flags, and disabled RFID', () => {
    const policy = JSON.parse(fs.readFileSync(path.join(process.cwd(), 'config', 'd2_policy.json'), 'utf-8'));
    assert.equal(policy.timing_limits.controller_heartbeat_timeout_sec, 5.0);
    assert.equal(policy.optional_features.rfid_portal_reader, false);
    assert.equal(policy.camera_inspection.AUTO_RELEASE_AFTER_INSPECTION, true);
    assert.equal(policy.camera_inspection.REQUIRE_OPERATOR_CONFIRM, false);
    assert.equal(policy.disclaimer, 'Demonstration design, not a certified aerospace inspection or safety system.');
    assert.equal(policy.messages.flagged_event, 'Unusual handling detected — inspection required.');
  });

  it('executes scripted cycles, JSON/PDF event report export, and all 12 fault-injection tests via bridge', async () => {
    const cyc = await callBridge('run_scripted_cycles', { cycles: 2, interval_sec: 0 });
    assert.equal(cyc.status, 'SUCCESS');
    assert.equal(cyc.total_cycles, 2);
    assert.equal(cyc.passed_cycles, 2);
    assert.equal(cyc.all_passed, true);

    const evId = cyc.cycles[0].event_id;
    const jsonRep = await callBridge('get_event_report', { event_id: evId, format: 'json' });
    assert.equal(jsonRep.status, 'SUCCESS');
    assert.equal(jsonRep.report.event_id, evId);
    assert.equal(jsonRep.report.disclaimer, 'Demonstration design, not a certified aerospace inspection or safety system.');

    const pdfRep = await callBridge('get_event_report', { event_id: evId, format: 'pdf' });
    assert.equal(pdfRep.status, 'SUCCESS');
    const pdfText = Buffer.from(pdfRep.pdf_base64, 'base64').toString('ascii');
    assert.ok(pdfText.startsWith('%PDF-1.4'));
    assert.ok(pdfText.trimEnd().endsWith('%%EOF'));

    const fi = await callBridge('run_fault_injection', {});
    assert.equal(fi.status, 'SUCCESS');
    assert.equal(fi.total_faults, 12);
    assert.equal(fi.passed_count, 12);
    assert.equal(fi.all_passed, true);
  });
});

