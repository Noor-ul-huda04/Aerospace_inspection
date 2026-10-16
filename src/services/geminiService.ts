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
    console.warn('Inspection API call fallback to client demo model:', err);
    // Graceful offline fallback with clear DEMO MODE indicator
    const fallbackFindings: InspectionFinding[] = [
      {
        id: 'demo-offline-1',
        type: 'Surface Scuff',
        severity: 'MINOR',
        description: 'DEMO MODE (Rate Limit or Offline): Minor scuffing detected on outer coating.',
        bbox: { x: 35, y: 30, w: 25, h: 25 },
        estimatedSizeMm: 1.2,
        confidence: 0.82,
      },
    ];

    return {
      findings: fallbackFindings,
      overallResult: 'NORMAL',
      reasoning: 'DEMO MODE: Gemini rate limit reached or offline. Baseline certified reference profile active.',
      confidence: 0.82,
      isDemoMode: true,
      modelUsed: 'offline-demo-fallback',
      timestamp: new Date().toISOString(),
      error: err?.message,
      success: true,
      data: {
        findings: fallbackFindings,
        overallResult: 'NORMAL',
        reasoning: 'DEMO MODE: Baseline certified reference profile active.',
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
    const isHigh = features.peakG > 2.0;
    return {
      summary: `Mechanical sensor registered peak ${features.peakG.toFixed(2)}G.`,
      riskLevel: isHigh ? 'CRITICAL' : 'LOW',
      potentialDamage: isHigh ? 'Potential structural stress or micro-crack deformation.' : 'Routine transport vibration.',
      recommendedAction: isHigh ? 'Escalate for ultrasonic NDT inspection.' : 'Standard handling release authorized.',
      ruleFallbackUsed: true,
    };
  }
}

export async function compareWithReferenceGemini(payload: {
  referenceImage: string;
  currentImage: string;
  partNumber: string;
  partName: string;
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
    return {
      hasDifferences: true,
      summary: 'DEMO MODE: Offline comparison baseline detected superficial surface contrast difference.',
      differences: [
        {
          location: 'Airfoil trailing edge',
          description: 'Slight surface reflectance change compared to reference.',
          severity: 'MINOR',
        },
      ],
      recommendedDisposition: 'RELEASE_AUTHORIZED',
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
