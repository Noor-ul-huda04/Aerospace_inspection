import assert from 'node:assert';
import test, { describe, it } from 'node:test';
import { HandlingAiEngine } from '../src/services/handlingAiEngine.js';

describe('HandlingAiEngine Unit Tests', () => {
  const engine = new HandlingAiEngine();

  it('correctly calculates totalG, jerk, and tilt from raw accelerometer samples', () => {
    const s1 = engine.addSample(0, 0, 1, 1000);
    assert.strictEqual(s1.totalG, 1);
    assert.strictEqual(s1.pitch, 0);
    assert.strictEqual(s1.roll, 0);

    // Sudden 2.5G spike 20ms later
    const s2 = engine.addSample(1.5, 1.0, 1.7, 1020);
    assert(s2.totalG > 2.0, `Expected totalG > 2.0, got ${s2.totalG}`);
    assert(s2.jerk > 10.0, `Expected jerk > 10.0, got ${s2.jerk}`);
  });

  it('classifies idle stable conditions as IDLE_STABLE', () => {
    const localEngine = new HandlingAiEngine();
    // Simulate 50 steady 1G samples
    for (let i = 0; i < 50; i++) {
      localEngine.addSample(0, 0, 1.0, 1000 + i * 20);
    }
    const result = localEngine.classifyHandling();
    assert.strictEqual(result.classification, 'IDLE_STABLE');
    assert.strictEqual(result.recommendedDecision, 'AWAITING_CLASSIFICATION');
    assert.strictEqual(result.targetServoTray, 'CLOSED');
  });

  it('detects unusual impact jolts exceeding shock threshold and requires inspection', () => {
    const localEngine = new HandlingAiEngine();
    for (let i = 0; i < 20; i++) {
      localEngine.addSample(0, 0, 1.0, 1000 + i * 20);
    }
    // High impact shock (2.8G)
    localEngine.addSample(1.8, 1.4, 1.6, 1420);
    localEngine.addSample(0.5, 0.4, 0.8, 1440);

    const result = localEngine.classifyHandling();
    assert.strictEqual(result.classification, 'UNUSUAL_IMPACT_JOLT');
    assert.strictEqual(result.recommendedDecision, 'INSPECTION_REQUIRED');
    assert.strictEqual(result.targetServoTray, 'OPEN');
    assert.strictEqual(result.targetServoGate, 'CLOSED');
    assert(result.features.peakG >= 2.0);
  });

  it('classifies smooth reorientation as CONTROLLED_ROTATION', () => {
    const localEngine = new HandlingAiEngine();
    for (let i = 0; i < 30; i++) {
      // Gentle tilt rotation from pitch 0 to pitch ~45 without high G
      const angleRad = (i / 30) * (Math.PI / 4);
      const x = Math.sin(angleRad);
      const z = Math.cos(angleRad);
      localEngine.addSample(x, 0, z, 1000 + i * 50);
    }
    const result = localEngine.classifyHandling();
    assert.strictEqual(result.classification, 'CONTROLLED_ROTATION');
    assert.strictEqual(result.recommendedDecision, 'RELEASE_AUTHORIZED');
    assert.strictEqual(result.targetServoGate, 'OPEN');
  });
});
