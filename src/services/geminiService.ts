import { 
  InspectionFinding, 
  GeminiInspectionResponse, 
  HandlingEventExplanation, 
  ReferenceComparison 
} from '../types/inspectionSchema';

export interface InspectRequest {
  image: string;
  partNumber: string;
  partName: string;
  material: string;
  spec?: string;
  userThreshold?: number;
  mode?: 'demo' | 'live';
}

export interface InspectResult extends GeminiInspectionResponse {
  modelUsed?: string;
  isDemoMode?: boolean;
  timestamp?: string;
  error?: string;
  success?: boolean;
  data?: {
    findings: InspectionFinding[];
    overallResult: string;
    reasoning: string;
  };
}

export type AiInspectionResponse = InspectResult;
export type AiReferenceComparisonResponse = ReferenceComparison & { isDemoMode?: boolean };

export async function inspectComponentWithGemini(request: InspectRequest): Promise<InspectResult> {
  try {
    const response = await fetch('/api/inspect', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(request),
    });

    if (!response.ok) {
      const errData = await response.json().catch(() => ({}));
      throw new Error(errData.error || `Inspection request failed with status ${response.status}`);
    }

    const data: InspectResult = await response.json();
    return {
      ...data,
      success: true,
      data: {
        findings: data.findings || [],
        overallResult: data.overallResult || 'NORMAL',
        reasoning: data.reasoning || '',
      },
    };
  } catch (err: any) {
    if (request.mode === 'live') {
      throw new Error(err?.message || 'Live inspection API unavailable.');
    }
    console.warn('Inspection API call fallback to client demo model:', err);
    // Graceful offline fallback with clear DEMO MODE indicator
    const fallbackFindings: InspectionFinding[] = [
      {
        id: 'demo-offline-1',
        type: 'Visible Anomaly Candidate',
        severity: 'MINOR',
        description: 'DEMO MODE (Offline Fallback): visible anomaly candidates flagged for operator review.',
        bbox: { x: 35, y: 30, w: 25, h: 25 },
        estimatedSizeMm: 1.2,
        confidence: 0.82,
      },
    ];

    return {
      findings: fallbackFindings,
      overallResult: 'REVIEW_REQUIRED',
      reasoning:
        'DEMO MODE: Gemini offline fallback (read-only narration). Demonstration design, not a certified aerospace inspection or safety system.',
      confidence: 0.82,
      isDemoMode: true,
      modelUsed: 'offline-demo-fallback',
      timestamp: new Date().toISOString(),
      error: err?.message,
      success: true,
      data: {
        findings: fallbackFindings,
        overallResult: 'REVIEW_REQUIRED',
        reasoning:
          'DEMO MODE: Offline preview fallback. Demonstration design, not a certified aerospace inspection or safety system.',
      },
    };
  }
}

export async function explainHandlingEventWithGemini(features: {
  peakG: number;
  peakJerk: number;
  tiltChangeDeg: number;
  durationMs?: number;
  rmsVibration?: number;
  classification?: string;
  mode?: 'demo' | 'live';
}): Promise<HandlingEventExplanation> {
  try {
    const response = await fetch('/api/explain-event', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(features),
    });

    if (!response.ok) {
      throw new Error(`Failed to explain event: ${response.statusText}`);
    }

    return await response.json();
  } catch (err: any) {
    if (features.mode === 'live') {
      throw new Error(err?.message || 'Live event explanation service unavailable.');
    }
    const isHigh = features.peakG >= 2.5 || features.peakJerk >= 12.0 || features.tiltChangeDeg >= 45.0;
    return {
      summary: isHigh
        ? `Unusual handling detected — inspection required. Logged event: peak ${features.peakG.toFixed(2)} g, jerk ${features.peakJerk.toFixed(1)} g/s.`
        : `Logged event within nominal thresholds (peak ${features.peakG.toFixed(2)} g).`,
      riskLevel: isHigh ? 'CRITICAL' : 'LOW',
      potentialDamage: isHigh
        ? 'Unusual handling detected — inspection required. Acceleration indicates inspection required only (not proof of damage or airworthiness).'
        : 'No anomalous handling threshold exceeded. Demonstration design, not a certified aerospace inspection or safety system.',
      recommendedAction: isHigh
        ? 'Unusual handling detected — inspection required. Operator review required before clearing latch.'
        : 'Narration of logged decision only. Release requires verified safety checks.',
      ruleFallbackUsed: true,
    };
  }
}

export async function compareWithReferenceGemini(payload: {
  referenceImage: string;
  currentImage: string;
  partNumber: string;
  partName: string;
  mode?: 'demo' | 'live';
}): Promise<ReferenceComparison & { isDemoMode?: boolean }> {
  try {
    const response = await fetch('/api/compare-reference', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });

    if (!response.ok) {
      const err = await response.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to compare reference');
    }

    return await response.json();
  } catch (err: any) {
    if (payload.mode === 'live') {
      throw new Error(err?.message || 'Live reference comparison unavailable.');
    }
    return {
      hasDifferences: true,
      summary:
        'DEMO MODE: Offline comparison detected visible anomaly candidates vs. reference frame. Demonstration design, not a certified aerospace inspection or safety system.',
      differences: [
        {
          location: 'Case surface region',
          description: 'Visible surface contrast difference compared to session reference frame.',
          severity: 'MINOR',
        },
      ],
      recommendedDisposition: 'INSPECTION_REQUIRED',
      isDemoMode: true,
    };
  }
}

export const geminiService = {
  runVisualInspection: async (
    imageDataUri: string, 
    partMetadata: { partNumber: string; name?: string; material?: string; spec?: string }, 
    threshold?: number
  ) => {
    return inspectComponentWithGemini({
      image: imageDataUri,
      partNumber: partMetadata.partNumber,
      partName: partMetadata.name || '',
      material: partMetadata.material || '',
      spec: partMetadata.spec || '',
      userThreshold: threshold,
    });
  },
  explainHandlingEvent: async (
    event: { peakG: number; jerk?: number; peakJerk?: number; tilt?: number; tiltChangeDeg?: number; rmsVibration?: number; classification: string }
  ) => {
    return explainHandlingEventWithGemini({
      peakG: event.peakG,
      peakJerk: event.jerk || event.peakJerk || 0,
      tiltChangeDeg: event.tilt || event.tiltChangeDeg || 0,
      rmsVibration: event.rmsVibration,
      classification: event.classification,
    });
  },
  compareWithReference: async (
    refImg: string, 
    curImg: string, 
    partMetadata?: { partNumber: string; name?: string }
  ) => {
    return compareWithReferenceGemini({
      referenceImage: refImg,
      currentImage: curImg,
      partNumber: partMetadata?.partNumber || '',
      partName: partMetadata?.name || '',
    });
  },
};
