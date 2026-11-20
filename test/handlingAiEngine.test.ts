import assert from 'node:assert';
import test, { describe, it } from 'node:test';
import { HandlingAiEngine } from '../src/services/handlingAiEngine.js';

describe('D2 HandlingAiEngine Unit Tests', () => {
  const engine = new HandlingAiEngine();

  it('correctly calculates totalG, jerk, and tilt from raw accelerometer samples', () => {
    const s1 = engine.addSample(0, 0, 1, 1000);
    assert.strictEqual(s1.totalG, 1);
    assert.strictEqual(s1.pitch, 0);
    assert.strictEqual(s1.roll, 0);

    const s2 = engine.addSample(1.5, 1.0, 1.7, 1020);
    assert(s2.totalG > 2.0, `Expected totalG > 2.0, got ${s2.totalG}`);
    assert(s2.jerk > 10.0, `Expected jerk > 10.0, got ${s2.jerk}`);
  });

  it('classifies normal stable or routine movement as NORMAL_HANDLING under BASELINE_RULES', () => {
    const localEngine = new HandlingAiEngine();
    for (let i = 0; i < 50; i++) {
      localEngine.addSample(0, 0, 1.0, 1000 + i * 20);
    }
    const result = localEngine.classifyHandling();
    assert.strictEqual(result.mode, 'BASELINE_RULES');
    assert.strictEqual(result.score, null);
    assert.strictEqual(result.baselineLabel, 'baseline rule, not learned AI');
    assert.strictEqual(result.classification, 'NORMAL_HANDLING');
    assert.strictEqual(result.recommendedDecision, 'ELIGIBLE_FOR_RELEASE');
    assert.strictEqual(result.targetServoTray, 'CLOSED');
  });

  it('detects impact jolts exceeding shock threshold as IMPACT under BASELINE_RULES', () => {
    const localEngine = new HandlingAiEngine();
    for (let i = 0; i < 20; i++) {
      localEngine.addSample(0, 0, 1.0, 1000 + i * 20);
    }
    localEngine.addSample(1.8, 1.4, 2.1, 1420);
    localEngine.addSample(0.5, 0.4, 0.8, 1440);

    const result = localEngine.classifyHandling();
    assert.strictEqual(result.mode, 'BASELINE_RULES');
    assert.strictEqual(result.score, null);
    assert.strictEqual(result.baselineLabel, 'baseline rule, not learned AI');
    assert.strictEqual(result.classification, 'IMPACT');
    assert.strictEqual(result.recommendedDecision, 'INSPECTION_REQUIRED');
    assert.strictEqual(result.targetServoTray, 'OPEN');
    assert.strictEqual(result.targetServoGate, 'CLOSED');
    assert(result.features.peakG >= 2.0);
  });

  it('classifies rough handling as REPEATED_ROUGH_HANDLING under BASELINE_RULES', () => {
    const localEngine = new HandlingAiEngine();
    for (let i = 0; i < 30; i++) {
      localEngine.addSample(1.2, 1.0, 1.5, 1000 + i * 50);
    }
    const result = localEngine.classifyHandling();
    assert.strictEqual(result.mode, 'BASELINE_RULES');
    assert.strictEqual(result.score, null);
    assert.strictEqual(result.baselineLabel, 'baseline rule, not learned AI');
    assert.strictEqual(result.classification, 'REPEATED_ROUGH_HANDLING');
    assert.strictEqual(result.recommendedDecision, 'INSPECTION_REQUIRED');
    assert.strictEqual(result.targetServoTray, 'OPEN');
  });
});
