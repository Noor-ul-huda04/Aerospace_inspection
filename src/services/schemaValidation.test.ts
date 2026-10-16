import test from 'node:test';
import assert from 'node:assert/strict';
import { z } from 'zod';

const FindingSchema = z.object({
  type: z.string(),
  severity: z.enum(['CRITICAL', 'MAJOR', 'MINOR']),
  description: z.string(),
  bbox: z.object({
    x: z.number().min(0).max(100),
    y: z.number().min(0).max(100),
    w: z.number().min(0).max(100),
    h: z.number().min(0).max(100),
  }),
  estimatedSizeMm: z.number().optional().default(0),
  confidence: z.number().min(0).max(1),
});

const InspectionResultSchema = z.object({
  findings: z.array(FindingSchema),
  overallResult: z.enum(['CONFORMING', 'NON_CONFORMING', 'INSPECTION_REQUIRED']),
  reasoning: z.string(),
});

test('InspectionResultSchema - Valid conforming response parses cleanly', () => {
  const sampleAiPayload = {
    findings: [],
    overallResult: 'CONFORMING',
    reasoning: 'Component surfaces are free of visible cracks, scratches, and FOD.',
  };

  const parsed = InspectionResultSchema.parse(sampleAiPayload);
  assert.equal(parsed.overallResult, 'CONFORMING');
  assert.equal(parsed.findings.length, 0);
});

test('InspectionResultSchema - Valid non-conforming payload with bounding boxes', () => {
  const sampleAiPayload = {
    findings: [
      {
        type: 'Surface scratch',
        severity: 'MAJOR',
        description: 'Linear 4.2mm scratch on airfoil suction surface.',
        bbox: { x: 35.5, y: 40.2, w: 12.0, h: 8.5 },
        estimatedSizeMm: 4.2,
        confidence: 0.92,
      },
    ],
    overallResult: 'NON_CONFORMING',
    reasoning: 'Critical stress concentration area exhibits linear discontinuity.',
  };

  const parsed = InspectionResultSchema.parse(sampleAiPayload);
  assert.equal(parsed.overallResult, 'NON_CONFORMING');
  assert.equal(parsed.findings[0].severity, 'MAJOR');
  assert.equal(parsed.findings[0].bbox.x, 35.5);
});

test('InspectionResultSchema - Rejects invalid severity values', () => {
  const invalidPayload = {
    findings: [
      {
        type: 'Dent',
        severity: 'SUPER_URGENT', // Invalid enum
        description: 'Dent near root',
        bbox: { x: 10, y: 10, w: 10, h: 10 },
        confidence: 0.8,
      },
    ],
    overallResult: 'NON_CONFORMING',
    reasoning: 'Invalid severity enum test',
  };

  assert.throws(() => {
    InspectionResultSchema.parse(invalidPayload);
  }, z.ZodError);
});

test('InspectionResultSchema - Out of bounds bbox coordinates are rejected', () => {
  const invalidBbox = {
    findings: [
      {
        type: 'Corrosion',
        severity: 'MINOR',
        description: 'Pitting on outer flange',
        bbox: { x: 150, y: 20, w: 10, h: 10 }, // x > 100 invalid
        confidence: 0.85,
      },
    ],
    overallResult: 'INSPECTION_REQUIRED',
    reasoning: 'Out of bounds test',
  };

  assert.throws(() => {
    InspectionResultSchema.parse(invalidBbox);
  }, z.ZodError);
});
