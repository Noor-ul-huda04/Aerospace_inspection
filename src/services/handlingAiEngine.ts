// D2 AI Engine: Signal Processing, Feature Extraction, and Handling Classification
import { AccelSample, HandlingFeatures, HandlingClassification, InspectionDecision } from '../types/d2Handling';

export interface ClassificationResult {
  classification: HandlingClassification;
  confidence: number;
  features: HandlingFeatures;
  explanation: string;
  recommendedDecision: InspectionDecision;
  targetServoTray: 'OPEN' | 'CLOSED';
  targetServoGate: 'OPEN' | 'CLOSED';
}

export class HandlingAiEngine {
  private sampleBuffer: AccelSample[] = [];
  private readonly bufferMaxSize = 100; // ~2 seconds of 50Hz telemetry
  private lastSampleTime = 0;

  // Threshold configurations (tunable via settings)
  public impactThresholdG = 2.0;
  public jerkThreshold = 7.0;
  public rotationAngleThresholdDeg = 30.0;
  public routineMaxG = 1.4;

  public addSample(x: number, y: number, z: number, timestamp = Date.now()): AccelSample {
    const totalG = Math.sqrt(x * x + y * y + z * z);
    
    let jerk = 0;
    if (this.sampleBuffer.length > 0) {
      const prev = this.sampleBuffer[this.sampleBuffer.length - 1];
      const dt = Math.max((timestamp - prev.timestamp) / 1000, 0.01);
      jerk = Math.abs(totalG - prev.totalG) / dt;
    }

    // Estimate orientation angles in degrees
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
      timestamp
    };

    this.sampleBuffer.push(sample);
    if (this.sampleBuffer.length > this.bufferMaxSize) {
      this.sampleBuffer.shift();
    }

    this.lastSampleTime = timestamp;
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
        shockIndex: 0
      };
    }

    let maxG = -Infinity;
    let minG = Infinity;
    let maxJerk = 0;
    let sumG = 0;
    let sumSquaredG = 0;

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

      const dPitch = Math.abs(s.pitch - firstPitch);
      const dRoll = Math.abs(s.roll - firstRoll);
      const tiltDelta = Math.sqrt(dPitch * dPitch + dRoll * dRoll);
      if (tiltDelta > maxTiltDelta) maxTiltDelta = tiltDelta;

      if (s.totalG > this.impactThresholdG || s.jerk > this.jerkThreshold) {
        highShockSamples++;
      }
    }

    const n = samples.length;
    const meanG = sumG / n;
    const rmsVibration = Math.sqrt(sumSquaredG / n);
    const peakToPeakG = maxG - minG;
    const impactDurationMs = highShockSamples * 20; // 20ms per sample approx at 50Hz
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
      shockIndex
    };
  }

  public classifyHandling(windowSamples?: AccelSample[]): ClassificationResult {
    const features = this.extractFeatures(windowSamples);

    // Rule 1: Idle / Resting
    if (features.peakToPeakG < 0.15 && features.peakJerk < 1.0 && features.tiltChangeDeg < 5.0) {
      return {
        classification: 'IDLE_STABLE',
        confidence: 0.99,
        features,
        explanation: 'Case is resting stably on padded test rig. No dynamic handling event detected.',
        recommendedDecision: 'AWAITING_CLASSIFICATION',
        targetServoTray: 'CLOSED',
        targetServoGate: 'CLOSED'
      };
    }

    // Rule 2: Unusual Impact / Controlled Jolt on Padded Surface
    if (features.peakG >= this.impactThresholdG || (features.peakJerk >= this.jerkThreshold && features.peakToPeakG > 1.2)) {
      const confidence = Math.min(0.92 + (features.peakG - this.impactThresholdG) * 0.05, 0.995);
      return {
        classification: 'UNUSUAL_IMPACT_JOLT',
        confidence: parseFloat(confidence.toFixed(3)),
        features,
        explanation: `Controlled jolt / sharp impact detected on padded surface (Peak G: ${features.peakG}g, Jerk: ${features.peakJerk} g/s). Exceeds aerospace handling limits.`,
        recommendedDecision: 'INSPECTION_REQUIRED',
        targetServoTray: 'OPEN',
        targetServoGate: 'CLOSED'
      };
    }

    // Rule 3: Repeated Rough Handling
    if (features.rmsVibration > 0.45 && features.peakG > 1.6) {
      return {
        classification: 'REPEATED_ROUGH_HANDLING',
        confidence: 0.94,
        features,
        explanation: `Continuous high-vibration turbulence and repeated rough handling detected (RMS: ${features.rmsVibration}g, Peak: ${features.peakG}g).`,
        recommendedDecision: 'INSPECTION_REQUIRED',
        targetServoTray: 'OPEN',
        targetServoGate: 'CLOSED'
      };
    }

    // Rule 4: Controlled Rotation
    if (features.tiltChangeDeg >= this.rotationAngleThresholdDeg && features.peakG <= this.routineMaxG && features.peakJerk < 4.0) {
      return {
        classification: 'CONTROLLED_ROTATION',
        confidence: 0.97,
        features,
        explanation: `Smooth case reorientation / rotation (${features.tiltChangeDeg}° tilt) without abnormal acceleration peaks.`,
        recommendedDecision: 'RELEASE_AUTHORIZED',
        targetServoTray: 'CLOSED',
        targetServoGate: 'OPEN'
      };
    }

    // Rule 5: Routine Normal Movement
    return {
      classification: 'ROUTINE_MOVEMENT',
      confidence: 0.96,
      features,
      explanation: `Normal smooth aerospace handling pattern (Peak G: ${features.peakG}g, Jerk: ${features.peakJerk} g/s, RMS: ${features.rmsVibration}g within standard tolerance envelope).`,
      recommendedDecision: 'RELEASE_AUTHORIZED',
      targetServoTray: 'CLOSED',
      targetServoGate: 'OPEN'
    };
  }
}

export const handlingAiEngine = new HandlingAiEngine();
