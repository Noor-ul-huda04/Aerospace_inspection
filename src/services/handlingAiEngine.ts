// D2 AI Engine: Signal Processing, Feature Extraction, and Handling Classification
// Conforming to D2 Specifications: 3 classes (NORMAL_HANDLING, IMPACT, REPEATED_ROUGH_HANDLING)

import { AccelSample, HandlingFeatures, HandlingClassification, InspectionDecision } from '../types/d2Handling';

export interface ClassificationResult {
  classification: HandlingClassification;
  confidence: number;
  features: HandlingFeatures;
  explanation: string;
  recommendedDecision: InspectionDecision;
  targetServoTray: 'OPEN' | 'CLOSED';
  targetServoGate: 'OPEN' | 'CLOSED';
  model_version: string;
  uncalibrated: boolean;
}

export class HandlingAiEngine {
  private sampleBuffer: AccelSample[] = [];
  private readonly bufferMaxSize = 200; // ~4 seconds at 50Hz / window capture

  public impactThresholdG = 2.5;
  public roughThresholdG = 1.8;
  public jerkThreshold = 12.0;

  public addSample(x: number, y: number, z: number, timestamp = Date.now(), isClipped = false): AccelSample {
    const totalG = Math.sqrt(x * x + y * y + z * z);
    
    let jerk = 0;
    if (this.sampleBuffer.length > 0) {
      const prev = this.sampleBuffer[this.sampleBuffer.length - 1];
      const dt = Math.max((timestamp - prev.timestamp) / 1000, 0.01);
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
      isClipped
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

  public clearBuffer() {
    this.sampleBuffer = [];
  }

  public extractFeatures(windowSamples?: AccelSample[]): HandlingFeatures {
    const samples = windowSamples || this.sampleBuffer;
    if (samples.length === 0) {
      return {
        peakG: 1.0,
        minG: 1.0,
        peakToPeakG: 0,
        peakJerk: 0,
        meanG: 1.0,
        rmsVibration: 0,
        impactDurationMs: 0,
        tiltChangeDeg: 0,
        shockIndex: 0,
        pulseDurationSec: 0,
        peakCount: 0
      };
    }

    let maxG = -Infinity;
    let minG = Infinity;
    let maxJerk = 0;
    let sumG = 0;
    let sumSquaredG = 0;
    let peakCount = 0;

    const firstPitch = samples[0].pitch;
    const firstRoll = samples[0].roll;
    let maxTiltDelta = 0;
    let highShockSamples = 0;

    for (const s of samples) {
      if (s.totalG > maxG) maxG = s.totalG;
      if (s.totalG < minG) minG = s.totalG;
      if (s.jerk > maxJerk) maxJerk = s.jerk;
      sumG += s.totalG;
      sumSquaredG += (s.totalG - 1.0) * (s.totalG - 1.0);

      if (s.totalG > 1.8) {
        peakCount++;
      }

      const dPitch = Math.abs(s.pitch - firstPitch);
      const dRoll = Math.abs(s.roll - firstRoll);
      const tiltDelta = Math.sqrt(dPitch * dPitch + dRoll * dRoll);
      if (tiltDelta > maxTiltDelta) maxTiltDelta = tiltDelta;

      if (s.totalG >= this.roughThresholdG || s.jerk >= 8.0) {
        highShockSamples++;
      }
    }

    const n = samples.length;
    const meanG = sumG / n;
    const rmsVibration = Math.sqrt(sumSquaredG / n);
    const peakToPeakG = maxG - minG;
    const impactDurationMs = highShockSamples * 25;
    const pulseDurationSec = parseFloat((impactDurationMs / 1000).toFixed(3));
    const shockIndex = parseFloat(((peakToPeakG * 0.4) + (maxJerk * 0.1) + (rmsVibration * 2.0)).toFixed(2));

    return {
      peakG: parseFloat(maxG.toFixed(3)),
      minG: parseFloat(minG.toFixed(3)),
      peakToPeakG: parseFloat(peakToPeakG.toFixed(3)),
      peakJerk: parseFloat(maxJerk.toFixed(2)),
      meanG: parseFloat(meanG.toFixed(3)),
      rmsVibration: parseFloat(rmsVibration.toFixed(3)),
      impactDurationMs,
      tiltChangeDeg: parseFloat(maxTiltDelta.toFixed(1)),
      shockIndex,
      pulseDurationSec,
      peakCount
    };
  }

  public classifyHandling(windowSamples?: AccelSample[]): ClassificationResult {
    const samples = windowSamples || this.sampleBuffer;
    const features = this.extractFeatures(samples);

    // Check clipping
    const hasClipped = samples.some(s => s.isClipped || s.totalG >= 15.9);
    if (hasClipped) {
      return {
        classification: 'IMPACT',
        confidence: 0.95,
        features,
        explanation: 'Clipped sample or severe impact detected — inspection required.',
        recommendedDecision: 'INSPECTION_REQUIRED',
        targetServoTray: 'OPEN',
        targetServoGate: 'CLOSED',
        model_version: 'd2_rf_v1.0.4',
        uncalibrated: true
      };
    }

    if (features.peakG >= this.impactThresholdG || features.peakJerk >= this.jerkThreshold) {
      return {
        classification: 'IMPACT',
        confidence: 0.88,
        features,
        explanation: `Unusual handling detected — inspection required. Peak shock ${features.peakG}G.`,
        recommendedDecision: 'INSPECTION_REQUIRED',
        targetServoTray: 'OPEN',
        targetServoGate: 'CLOSED',
        model_version: 'd2_rf_v1.0.4',
        uncalibrated: true
      };
    }

    if (features.peakG >= this.roughThresholdG || features.peakCount >= 4 || features.rmsVibration >= 1.0) {
      return {
        classification: 'REPEATED_ROUGH_HANDLING',
        confidence: 0.84,
        features,
        explanation: 'Unusual handling detected — inspection required. Repeated rough handling.',
        recommendedDecision: 'INSPECTION_REQUIRED',
        targetServoTray: 'OPEN',
        targetServoGate: 'CLOSED',
        model_version: 'd2_rf_v1.0.4',
        uncalibrated: true
      };
    }

    return {
      classification: 'NORMAL_HANDLING',
      confidence: 0.94,
      features,
      explanation: 'Normal handling trajectory observed. Eligible for explicit operator release.',
      recommendedDecision: 'ELIGIBLE_FOR_RELEASE',
      targetServoTray: 'CLOSED',
      targetServoGate: 'CLOSED',
      model_version: 'd2_rf_v1.0.4',
      uncalibrated: true
    };
  }
}

export const globalHandlingEngine = new HandlingAiEngine();
export const handlingAiEngine = globalHandlingEngine;

