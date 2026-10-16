import test from 'node:test';
import assert from 'node:assert/strict';
import { HandlingAiEngine } from './handlingAiEngine.js';

test('HandlingAiEngine - Idle / Resting classification', () => {
  const engine = new HandlingAiEngine();
  const now = Date.now();
  
  // Feed 10 steady 1.0G resting samples
  for (let i = 0; i < 10; i++) {
    engine.addSample(0, 0, 1.0, now + i * 20);
  }

  const result = engine.classifyHandling();
  assert.equal(result.classification, 'IDLE_STABLE');
  assert.equal(result.recommendedDecision, 'AWAITING_CLASSIFICATION');
  assert.equal(result.targetServoTray, 'CLOSED');
  assert.equal(result.targetServoGate, 'CLOSED');
});

test('HandlingAiEngine - Unusual Impact / Jolt triggers INSPECTION_REQUIRED', () => {
  const engine = new HandlingAiEngine();
  const now = Date.now();

  // Baseline resting sample
  engine.addSample(0, 0, 1.0, now);
  // Sharp high-G impact sample (3.2G shock pulse, high jerk)
  engine.addSample(1.5, 1.5, 2.5, now + 20);

  const result = engine.classifyHandling();
  assert.equal(result.classification, 'UNUSUAL_IMPACT_JOLT');
  assert.equal(result.recommendedDecision, 'INSPECTION_REQUIRED');
  assert.equal(result.targetServoTray, 'OPEN'); // Tray opens for diverter / inspection
  assert.equal(result.targetServoGate, 'CLOSED');
  assert.ok(result.features.peakG >= 2.0);
});

test('HandlingAiEngine - Controlled Rotation without high shock authorizes release', () => {
  const engine = new HandlingAiEngine();
  const now = Date.now();

  // Smooth rotation: change pitch/roll without exceeding routineMaxG (1.4G)
  engine.addSample(0.1, 0, 0.99, now);
  engine.addSample(0.6, 0.5, 0.63, now + 100); // ~45 deg tilt, totalG ~1.0G

  const result = engine.classifyHandling();
  assert.equal(result.classification, 'CONTROLLED_ROTATION');
  assert.equal(result.recommendedDecision, 'RELEASE_AUTHORIZED');
  assert.equal(result.targetServoGate, 'OPEN');
});

test('HandlingAiEngine - Repeated rough handling with high vibration RMS flags inspection', () => {
  const engine = new HandlingAiEngine();
  const now = Date.now();

  // Smooth sinusoidal vibration with high RMS (variance around 1.0G) and peakG 1.7G (< 2.0G impactThreshold)
  // jerk = |deltaG| / dt is kept below jerkThreshold (7.0 g/s)
  for (let i = 0; i < 40; i++) {
    const angle = (i / 40) * Math.PI * 4; // 2 cycles
    const totalG = 1.0 + 0.65 * Math.sin(angle); // oscillates between 0.35G and 1.65G (RMS ~ 0.46)
    // 50ms intervals -> max deltaG between steps is ~0.1, dt = 0.05s -> jerk ~ 2.0 g/s
    engine.addSample(0, 0, totalG, now + i * 50);
  }

  const result = engine.classifyHandling();
  assert.equal(result.classification, 'REPEATED_ROUGH_HANDLING');
  assert.equal(result.recommendedDecision, 'INSPECTION_REQUIRED');
});
