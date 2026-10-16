import { z } from 'zod';

export const FindingSeverityEnum = z.enum(['CRITICAL', 'MAJOR', 'MINOR']);
export type FindingSeverity = z.infer<typeof FindingSeverityEnum>;

export const BoundingBoxSchema = z.object({
  x: z.number().min(0).max(100),
  y: z.number().min(0).max(100),
  w: z.number().min(0).max(100),
  h: z.number().min(0).max(100),
});

export const InspectionFindingSchema = z.object({
  id: z.string().optional(),
  type: z.string().min(1),
  severity: FindingSeverityEnum,
  description: z.string(),
  bbox: BoundingBoxSchema,
  estimatedSizeMm: z.number().nonnegative(),
  confidence: z.number().min(0).max(1),
  inspectorDecision: z.enum(['Confirmed', 'Dismissed', 'Pending', 'Reinspect']).optional(),
  comments: z.string().optional(),
});
export type InspectionFinding = z.infer<typeof InspectionFindingSchema>;

export const OverallResultEnum = z.enum(['NORMAL', 'ANOMALY_DETECTED', 'REVIEW_REQUIRED']);
export type OverallResult = z.infer<typeof OverallResultEnum>;

export const GeminiInspectionResponseSchema = z.object({
  findings: z.array(InspectionFindingSchema),
  overallResult: OverallResultEnum,
  reasoning: z.string(),
  confidence: z.number().min(0).max(1).default(0.92),
});
export type GeminiInspectionResponse = z.infer<typeof GeminiInspectionResponseSchema>;

export const HandlingEventExplanationSchema = z.object({
  summary: z.string(),
  riskLevel: z.enum(['LOW', 'MODERATE', 'CRITICAL']),
  potentialDamage: z.string(),
  recommendedAction: z.string(),
  ruleFallbackUsed: z.boolean().default(false),
});
export type HandlingEventExplanation = z.infer<typeof HandlingEventExplanationSchema>;

export const ReferenceComparisonSchema = z.object({
  hasDifferences: z.boolean(),
  summary: z.string(),
  differences: z.array(z.object({
    location: z.string(),
    description: z.string(),
    severity: FindingSeverityEnum,
  })),
  recommendedDisposition: z.enum(['RELEASE_AUTHORIZED', 'INSPECTION_REQUIRED', 'QUARANTINE_RECOMMENDED']),
});
export type ReferenceComparison = z.infer<typeof ReferenceComparisonSchema>;
