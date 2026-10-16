import assert from 'node:assert';
import { describe, it } from 'node:test';
import { 
  GeminiInspectionResponseSchema, 
  HandlingEventExplanationSchema,
  ReferenceComparisonSchema 
} from '../src/types/inspectionSchema.js';

describe('Gemini Inspection Schema Validation Unit Tests', () => {
  it('validates conforming Gemini visual inspection response', () => {
    const validGeminiOutput = {
      findings: [
        {
          id: 'find-1',
          type: 'Surface Scratch',
          severity: 'MINOR',
          description: 'Micro-abrasion along secondary shroud edge.',
          bbox: { x: 30.5, y: 40.0, w: 15.2, h: 10.1 },
          estimatedSizeMm: 1.4,
          confidence: 0.91,
        },
        {
          id: 'find-2',
          type: 'Crack Suspicion',
          severity: 'CRITICAL',
          description: 'Potential hairline fissure near root fillet radius.',
          bbox: { x: 50.0, y: 70.0, w: 8.0, h: 12.0 },
          estimatedSizeMm: 3.2,
          confidence: 0.95,
        }
      ],
      overallResult: 'REVIEW_REQUIRED',
      reasoning: 'Critical hairline fissure suspected near root radius requires ultrasonic NDT confirmation.',
      confidence: 0.93,
    };

    const parsed = GeminiInspectionResponseSchema.parse(validGeminiOutput);
    assert.strictEqual(parsed.findings.length, 2);
    assert.strictEqual(parsed.overallResult, 'REVIEW_REQUIRED');
    assert.strictEqual(parsed.findings[1].severity, 'CRITICAL');
  });

  it('rejects malformed output missing required bbox coordinates', () => {
    const invalidOutput = {
      findings: [
        {
          type: 'Dent',
          severity: 'MAJOR',
          description: 'Leading edge impact mark',
          // Missing bbox
          estimatedSizeMm: 2.0,
          confidence: 0.88,
        }
      ],
      overallResult: 'REVIEW_REQUIRED',
      reasoning: 'Missing bounding box',
    };

    assert.throws(() => {
      GeminiInspectionResponseSchema.parse(invalidOutput);
    }, /bbox/);
  });

  it('rejects invalid severity values outside CRITICAL | MAJOR | MINOR', () => {
    const invalidSeverity = {
      findings: [
        {
          type: 'Dent',
          severity: 'HIGH_PRIORITY_VERY_BAD', // Invalid enum
          description: 'Unknown severity string',
          bbox: { x: 10, y: 10, w: 20, h: 20 },
          estimatedSizeMm: 1.0,
          confidence: 0.8,
        }
      ],
      overallResult: 'NORMAL',
      reasoning: 'Test',
    };

    assert.throws(() => {
      GeminiInspectionResponseSchema.parse(invalidSeverity);
    });
  });

  it('validates Handling Event Explanation response', () => {
    const explanation = {
      summary: 'High G-force impact detected on receiving dock transport rig.',
      riskLevel: 'CRITICAL',
      potentialDamage: 'Internal stress concentration and seal dislocation.',
      recommendedAction: 'Mandatory quarantine and ultrasonic inspection.',
      ruleFallbackUsed: false,
    };

    const parsed = HandlingEventExplanationSchema.parse(explanation);
    assert.strictEqual(parsed.riskLevel, 'CRITICAL');
    assert.strictEqual(parsed.ruleFallbackUsed, false);
  });

  it('validates Reference Comparison schema', () => {
    const comparison = {
      hasDifferences: true,
      summary: 'Subtle surface oxidation detected relative to golden sample.',
      differences: [
        {
          location: 'Pressure face near tip',
          description: 'Thermal coating discoloration',
          severity: 'MINOR',
        }
      ],
      recommendedDisposition: 'RELEASE_AUTHORIZED',
    };

    const parsed = ReferenceComparisonSchema.parse(comparison);
    assert.strictEqual(parsed.hasDifferences, true);
    assert.strictEqual(parsed.recommendedDisposition, 'RELEASE_AUTHORIZED');
  });
});
