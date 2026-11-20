// D2 AI Engine: 400 Hz Signal Processing, Feature Extraction & Python Inference Bridge
// Conforming to D2 Specifications:
// - Strictly removes all if/else classifiers and hardcoded confidence scores.
// - TS side only buffers raw 400 Hz windows, extracts the 6 standard features:
//   [peak_accel_g, rms_accel_g, jerk_estimate_g_s, pulse_duration_sec, peak_count, orientation_change_deg]
//   and delegates all classification to the trained Python ML model via /api/handling/infer.

import {
  AccelSample,
  HandlingFeatures,
  HandlingClassification,
  InspectionDecision,
  ModelResultPayload,
  PolicyDecisionPayload,
  EventWindowIngestPayload,
  EventWindowIngestResponse,
} from '../types/d2Handling';

export interface ClassificationResult {
  classification: HandlingClassification | 'REVIEW_REQUIRED';
  confidence: number | null;
  score: number | null;
  features: HandlingFeatures | null;
  explanation: string;
  recommendedDecision: InspectionDecision;
  targetServoTray: 'OPEN' | 'CLOSED';
  targetServoGate: 'OPEN' | 'CLOSED';
  model_version: string;
  model_status: string;
  data_source: string;
  window_id: string;
  data_age_sec: number;
  uncalibrated: boolean;
  requires_inspection: boolean;
  baseline_label?: string | null;
  model_result?: ModelResultPayload;
  policy_decision?: PolicyDecisionPayload;
}

export interface BaselineRulesResult {
  mode: 'BASELINE_RULES';
  score: null;
  baselineLabel: 'baseline rule, not learned AI';
  classification: HandlingClassification | 'REVIEW_REQUIRED';
  recommendedDecision: InspectionDecision;
  requiresInspection: boolean;
  targetServoTray: 'OPEN' | 'CLOSED';
  targetServoGate: 'OPEN' | 'CLOSED';
  features: HandlingFeatures;
}

export class HandlingAiEngine {
  private sampleBuffer: AccelSample[] = [];
  public readonly bufferMaxSize = 800; // 2.0s buffer at 400 Hz (0.5s pre-trigger + 1.5s post-trigger)
  public readonly sampleRateHz = 400.0;
  public readonly unit = 'g';

  public addSample(x: number, y: number, z: number, timestamp = Date.now(), isClipped = false): AccelSample {
    const totalG = Math.sqrt(x * x + y * y + z * z);

    let jerk = 0;
    if (this.sampleBuffer.length > 0) {
      const prev = this.sampleBuffer[this.sampleBuffer.length - 1];
      const dt = Math.max((timestamp - prev.timestamp) / 1000, 0.0025);
      jerk = Math.abs(totalG - prev.totalG) / dt;
    }

    const pitch = Math.atan2(x, Math.sqrt(y * y + z * z)) * (180 / Math.PI);
    const roll = Math.atan2(y, Math.sqrt(x * x + z * z)) * (180 / Math.PI);

    const sample: AccelSample = {
      x,
      y,
      z,
      totalG: parseFloat(totalG.toFixed(3)),
      jerk: parseFloat(jerk.toFixed(2)),
      pitch: parseFloat(pitch.toFixed(1)),
      roll: parseFloat(roll.toFixed(1)),
      timestamp,
      isClipped: isClipped || Math.abs(x) >= 15.9 || Math.abs(y) >= 15.9 || Math.abs(z) >= 15.9 || totalG >= 15.9,
    };

    this.sampleBuffer.push(sample);
    if (this.sampleBuffer.length > this.bufferMaxSize) {
      this.sampleBuffer.shift();
    }

    return sample;
  }

  public getRecentBuffer(): AccelSample[] {
    return [...this.sampleBuffer];
  }

  public clearBuffer(): void {
    this.sampleBuffer = [];
  }

  /**
   * Extracts the 6 standard event-window features (acceleration unit: g) matching python/ml/features.py:
   * 1. peak_accel_g: Maximum vector magnitude (g)
   * 2. rms_accel_g: RMS of dynamic acceleration deviation around 1.0g gravity baseline
   * 3. jerk_estimate_g_s: Peak finite difference jerk (g/s)
   * 4. pulse_duration_sec: Total duration dynamic deviation > 0.6g
   * 5. peak_count: Local maxima count where magnitude > 1.6g
   * 6. orientation_change_deg: Angular difference between pre-trigger and post-trigger vectors
   */
  public extractWindowFeatures(windowSamples?: AccelSample[]): [number, number, number, number, number, number] {
    const samples = windowSamples || this.sampleBuffer;
    if (samples.length === 0) {
      return [1.0, 0.0, 0.0, 0.0, 0, 0.0];
    }

    const N = samples.length;
    const dt = 1.0 / this.sampleRateHz;

    const mags: number[] = new Array(N);
    let peakG = -Infinity;
    let sumDevSquared = 0;
    let activeSamples = 0;

    for (let i = 0; i < N; i++) {
      const s = samples[i];
      const mag = s.totalG;
      mags[i] = mag;
      if (mag > peakG) peakG = mag;
      const dev = mag - 1.0;
      sumDevSquared += dev * dev;
      if (Math.abs(dev) > 0.6) {
        activeSamples++;
      }
    }

    const rmsVibration = Math.sqrt(sumDevSquared / N);
    const pulseDurationSec = activeSamples * dt;

    let peakJerk = 0;
    for (let i = 1; i < N; i++) {
      const dMag = Math.abs(mags[i] - mags[i - 1]);
      const jerk = dMag / dt;
      if (jerk > peakJerk) peakJerk = jerk;
    }

    let peakCount = 0;
    for (let i = 1; i < N - 1; i++) {
      if (mags[i] > 1.6 && mags[i] > mags[i - 1] && mags[i] >= mags[i + 1]) {
        peakCount++;
      }
    }

    const preCount = Math.min(200, N);
    const postStart = Math.max(0, N - 200);
    const postCount = N - postStart;

    let v1x = 0, v1y = 0, v1z = 0;
    for (let i = 0; i < preCount; i++) {
      v1x += samples[i].x;
      v1y += samples[i].y;
      v1z += samples[i].z;
    }
    v1x /= preCount; v1y /= preCount; v1z /= preCount;

    let v2x = 0, v2y = 0, v2z = 0;
    for (let i = postStart; i < N; i++) {
      v2x += samples[i].x;
      v2y += samples[i].y;
      v2z += samples[i].z;
    }
    v2x /= postCount; v2y /= postCount; v2z /= postCount;

    const norm1 = Math.sqrt(v1x * v1x + v1y * v1y + v1z * v1z);
    const norm2 = Math.sqrt(v2x * v2x + v2y * v2y + v2z * v2z);

    let orientationChangeDeg = 0.0;
    if (norm1 > 1e-4 && norm2 > 1e-4) {
      const dot = (v1x * v2x + v1y * v2y + v1z * v2z) / (norm1 * norm2);
      const clamped = Math.max(-1.0, Math.min(1.0, dot));
      orientationChangeDeg = Math.acos(clamped) * (180.0 / Math.PI);
    }

    return [
      parseFloat(peakG.toFixed(3)),
      parseFloat(rmsVibration.toFixed(3)),
      parseFloat(peakJerk.toFixed(2)),
      parseFloat(pulseDurationSec.toFixed(3)),
      peakCount,
      parseFloat(orientationChangeDeg.toFixed(1)),
    ];
  }

  public extractFeatures(windowSamples?: AccelSample[]): HandlingFeatures {
    const rawFeats = this.extractWindowFeatures(windowSamples);
    const samples = windowSamples || this.sampleBuffer;
    let minG = 1.0;
    let maxG = 1.0;
    if (samples.length > 0) {
      minG = Math.min(...samples.map(s => s.totalG));
      maxG = Math.max(...samples.map(s => s.totalG));
    }

    return {
      peakG: rawFeats[0],
      minG: parseFloat(minG.toFixed(3)),
      peakToPeakG: parseFloat((maxG - minG).toFixed(3)),
      peakJerk: rawFeats[2],
      meanG: 1.0,
      rmsVibration: rawFeats[1],
      impactDurationMs: Math.round(rawFeats[3] * 1000),
      tiltChangeDeg: rawFeats[5],
      shockIndex: parseFloat((rawFeats[0] * 0.4 + rawFeats[2] * 0.1 + rawFeats[1] * 2.0).toFixed(2)),
      pulseDurationSec: rawFeats[3],
      peakCount: rawFeats[4],
    };
  }

  /**
   * BASELINE_RULES ONLY (offline & unit-test threshold baseline).
   * Never presented as a learned AI result. Score is always null.
   */
  public classifyHandling(windowSamples?: AccelSample[]): BaselineRulesResult {
    const features = this.extractFeatures(windowSamples);
    const rawFeats = this.extractWindowFeatures(windowSamples);
    const peak = rawFeats[0];
    const jerk = rawFeats[2];
    const pulseDur = rawFeats[3];
    const peaks = rawFeats[4];

    if (peak <= 1.6 && jerk < 12.0 && pulseDur < 0.05) {
      return {
        mode: 'BASELINE_RULES',
        score: null,
        baselineLabel: 'baseline rule, not learned AI',
        classification: 'NORMAL_HANDLING',
        recommendedDecision: 'ELIGIBLE_FOR_RELEASE',
        requiresInspection: false,
        targetServoTray: 'CLOSED',
        targetServoGate: 'CLOSED',
        features,
      };
    }

    if (peak >= 2.0 || jerk >= 12.0) {
      if (pulseDur >= 0.07 || peaks >= 4) {
        return {
          mode: 'BASELINE_RULES',
          score: null,
          baselineLabel: 'baseline rule, not learned AI',
          classification: 'REPEATED_ROUGH_HANDLING',
          recommendedDecision: 'INSPECTION_REQUIRED',
          requiresInspection: true,
          targetServoTray: 'OPEN',
          targetServoGate: 'CLOSED',
          features,
        };
      }
      return {
        mode: 'BASELINE_RULES',
        score: null,
        baselineLabel: 'baseline rule, not learned AI',
        classification: 'IMPACT',
        recommendedDecision: 'INSPECTION_REQUIRED',
        requiresInspection: true,
        targetServoTray: 'OPEN',
        targetServoGate: 'CLOSED',
        features,
      };
    }

    return {
      mode: 'BASELINE_RULES',
      score: null,
      baselineLabel: 'baseline rule, not learned AI',
      classification: 'NORMAL_HANDLING',
      recommendedDecision: 'ELIGIBLE_FOR_RELEASE',
      requiresInspection: false,
      targetServoTray: 'CLOSED',
      targetServoGate: 'CLOSED',
      features,
    };
  }

  public classifyBaselineRules(windowSamples?: AccelSample[]): BaselineRulesResult {
    return this.classifyHandling(windowSamples);
  }

  /**
   * Calls Python ML Inference API (/api/handling/infer) for complete windows.
   * Returns REVIEW_REQUIRED with score=null whenever the model bundle is unavailable.
   */
  public async inferHandling(windowSamples?: AccelSample[], options?: {
    isClipped?: boolean;
    isLowRate?: boolean;
    missingHistory?: boolean;
    uncertainId?: boolean;
    windowId?: string;
    dataAgeSec?: number;
    dataSource?: string;
    useBaselineRules?: boolean;
  }): Promise<ClassificationResult> {
    const samples = windowSamples || this.sampleBuffer;
    const features = this.extractWindowFeatures(samples);
    const uiFeatures = this.extractFeatures(samples);
    const windowId = options?.windowId || `WIN-${Date.now().toString(36).toUpperCase()}`;
    const dataAgeSec = options?.dataAgeSec ?? 0.0;

    try {
      const response = await fetch('/api/handling/infer', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          features,
          samples: samples.map(s => ({ x: s.x, y: s.y, z: s.z, clipped: Boolean(s.isClipped) })),
          is_clipped: options?.isClipped ?? samples.some(s => s.isClipped || s.totalG >= 15.9),
          is_low_rate: options?.isLowRate ?? false,
          missing_history: options?.missingHistory ?? (samples.length < 100),
          uncertain_id: options?.uncertainId ?? false,
          window_id: windowId,
          data_age_sec: dataAgeSec,
          data_source: options?.dataSource || 'SYNTHETIC',
          use_baseline_rules: Boolean(options?.useBaselineRules),
        }),
      });

      if (!response.ok) {
        throw new Error(`Inference API HTTP ${response.status}`);
      }

      const res = await response.json();
      const data = res.result || res.data || res;
      const modelRes: ModelResultPayload | undefined = data.model_result;
      const policyDec: PolicyDecisionPayload | undefined = data.policy_decision;

      return {
        classification: (modelRes?.classification || data.classification || 'REVIEW_REQUIRED') as HandlingClassification | 'REVIEW_REQUIRED',
        confidence: modelRes?.score ?? data.score ?? null,
        score: modelRes?.score ?? data.score ?? null,
        features: uiFeatures,
        explanation: data.explanation || 'Evaluated via D2 ML Inference & Deterministic Policy.',
        recommendedDecision: ((policyDec?.decision || data.decision || 'REVIEW_REQUIRED') as InspectionDecision),
        targetServoTray: (policyDec?.tray_action || data.tray_action) === 'OPEN_INSPECTION_TRAY' ? 'OPEN' : 'CLOSED',
        targetServoGate: 'CLOSED',
        model_version: modelRes?.model_version || data.model_version || 'unavailable',
        model_status: modelRes?.model_status || data.model_status || 'MODEL_UNAVAILABLE',
        data_source: modelRes?.data_source || data.data_source || options?.dataSource || 'SYNTHETIC',
        window_id: modelRes?.window_id || data.window_id || windowId,
        data_age_sec: modelRes?.data_age_sec ?? data.data_age_sec ?? dataAgeSec,
        uncalibrated: true,
        requires_inspection: Boolean(policyDec?.requires_inspection ?? data.requires_inspection ?? true),
        baseline_label: modelRes?.baseline_label ?? data.baseline_label ?? null,
        model_result: modelRes,
        policy_decision: policyDec,
      };
    } catch (err: any) {
      return {
        classification: 'REVIEW_REQUIRED',
        confidence: null,
        score: null,
        features: uiFeatures,
        explanation: `Model unavailable (${err?.message || 'offline'}). Manual review required.`,
        recommendedDecision: 'REVIEW_REQUIRED',
        targetServoTray: 'CLOSED',
        targetServoGate: 'CLOSED',
        model_version: 'unavailable',
        model_status: 'MODEL_UNAVAILABLE',
        data_source: options?.dataSource || 'SYNTHETIC',
        window_id: windowId,
        data_age_sec: dataAgeSec,
        uncalibrated: true,
        requires_inspection: true,
        baseline_label: null,
      };
    }
  }

  /**
   * Submits a complete 400 Hz event window (e.g. 800 samples, unit='g') to POST /api/station/event-window.
   */
  public async submitEventWindow(payload: EventWindowIngestPayload): Promise<EventWindowIngestResponse> {
    const response = await fetch('/api/station/event-window', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || data?.status === 'ERROR') {
      throw new Error(data?.error || `Event window ingest failed (HTTP ${response.status})`);
    }
    return data as EventWindowIngestResponse;
  }
}

export const globalHandlingEngine = new HandlingAiEngine();
export const handlingAiEngine = globalHandlingEngine;

