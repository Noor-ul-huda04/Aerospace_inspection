import test from 'node:test';
import assert from 'node:assert/strict';
import { HandlingAiEngine } from './handlingAiEngine.ts';

test('HandlingAiEngine - 400 Hz sample buffer and frame addition', () => {
  const engine = new HandlingAiEngine();
  const now = Date.now();
  
  // Feed 10 steady 1.0G resting samples
  for (let i = 0; i < 10; i++) {
    const s = engine.addSample(0, 0, 1.0, now + i * 2.5);
    assert.equal(s.totalG, 1.0);
  }

  const buf = engine.getRecentBuffer();
  assert.equal(buf.length, 10);
});

test('HandlingAiEngine - 6-feature window extraction matches specifications', () => {
  const engine = new HandlingAiEngine();
  const now = Date.now();

  // Feed 800 samples simulating a 400 Hz window (2.0s) with an impact shock
  for (let i = 0; i < 800; i++) {
    if (i === 200) {
      // Impact pulse at trigger
      engine.addSample(1.5, 1.2, 3.2, now + i * 2.5);
    } else {
      engine.addSample(0.02, 0.01, 1.0, now + i * 2.5);
    }
  }

  const [peakG, rmsVib, jerk, pulseDur, peakCount, orientChange] = engine.extractWindowFeatures();
  
  // Peak dynamic acceleration should capture ~3.74G shock
  assert.ok(peakG >= 3.5, `Peak G ${peakG} should be >= 3.5`);
  assert.ok(jerk > 10.0, `Jerk ${jerk} should exceed 10.0 G/s`);
  assert.equal(typeof pulseDur, 'number');
  assert.equal(typeof peakCount, 'number');
  assert.equal(typeof orientChange, 'number');

  const uiFeats = engine.extractFeatures();
  assert.equal(uiFeats.peakG, peakG);
  assert.equal(uiFeats.peakJerk, jerk);
});

test('HandlingAiEngine - Controlled rotation orientation calculation', () => {
  const engine = new HandlingAiEngine();
  const now = Date.now();

  // First 200 samples vertical (z=1.0)
  for (let i = 0; i < 200; i++) {
    engine.addSample(0.0, 0.0, 1.0, now + i * 2.5);
  }
  // Next 400 samples rotating to horizontal (x=1.0)
  for (let i = 200; i < 600; i++) {
    engine.addSample(0.5, 0.0, 0.866, now + i * 2.5);
  }
  // Last 200 samples horizontal (x=1.0, z=0.0) -> ~90 degree rotation
  for (let i = 600; i < 800; i++) {
    engine.addSample(1.0, 0.0, 0.0, now + i * 2.5);
  }

  const [peakG, rmsVib, jerk, pulseDur, peakCount, orientChange] = engine.extractWindowFeatures();
  assert.ok(orientChange >= 80.0, `Orientation change ${orientChange} should reflect ~90 deg rotation`);
});

test('HandlingAiEngine - Offline/model unavailable returns REVIEW_REQUIRED with score=null', async () => {
  const engine = new HandlingAiEngine();
  const now = Date.now();

  // Single sample / insufficient window
  engine.addSample(0.0, 0.0, 1.0, now);
  const result = await engine.inferHandling(undefined, { missingHistory: true });

  assert.equal(result.classification, 'REVIEW_REQUIRED');
  assert.equal(result.recommendedDecision, 'REVIEW_REQUIRED');
  assert.equal(result.score, null);
  assert.equal(result.model_status, 'MODEL_UNAVAILABLE');
  assert.equal(result.requires_inspection, true);
  assert.equal(result.targetServoTray, 'CLOSED');
  assert.equal(result.targetServoGate, 'CLOSED');
});
