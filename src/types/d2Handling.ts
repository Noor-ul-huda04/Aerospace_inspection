// D2 Physical AI Project: Aerospace Component Handling Inspection Types

export type HandlingClassification = 
  | 'NORMAL_HANDLING'
  | 'IMPACT'
  | 'REPEATED_ROUGH_HANDLING';

export type InspectionDecision = 
  | 'ELIGIBLE_FOR_RELEASE'
  | 'INSPECTION_REQUIRED'
  | 'REVIEW_REQUIRED'
  | 'AWAITING_CLASSIFICATION';

export type ServoTargetState = 'OPEN' | 'CLOSED';
export type ServoMechanicalStatus = 'CLOSED' | 'OPEN' | 'IN_TRANSIT' | 'OFFLINE';

export interface AccelSample {
  x: number;
  y: number;
  z: number;
  totalG: number;
  jerk: number;
  pitch: number;
  roll: number;
  timestamp: number;
  isClipped?: boolean;
}

export interface HandlingFeatures {
  peakG: number;
  minG: number;
  peakToPeakG: number;
  peakJerk: number;
  meanG: number;
  rmsVibration: number;
  impactDurationMs: number;
  tiltChangeDeg: number;
  shockIndex: number;
  pulseDurationSec: number;
  peakCount: number;
}

export interface HighRateEventWindow {
  windowId: string;
  timestamp: number;
  sampleRateHz: number; // 400Hz
  samples: AccelSample[];
  isClipped: boolean;
  sequenceCounter: number;
  nodeId: string;
}

export interface ServoActuator {
  id: 'OPEN_INSPECTION_TRAY' | 'SET_RELEASE_GATE';
  name: string;
  role: string;
  angleDeg: number;
  targetState: ServoTargetState;
  mechanicalStatus: ServoMechanicalStatus;
  limitSwitchOpenTriggered: boolean;
  limitSwitchClosedTriggered: boolean;
  lastCommandId?: string;
  commandExpiryMs?: number;
  lastCommandTimestamp?: string;
  lastVerifiedTimestamp?: string;
}

export interface PositionSwitchState {
  trayOpenSwitch: boolean;
  trayClosedSwitch: boolean;
  gateOpenSwitch: boolean;
  gateClosedSwitch: boolean;
  caseSeatedProximity: boolean;
}

export interface HandlingEventRecord {
  id: string;
  timestamp: string;
  componentId: string;
  componentName: string;
  serialNumber: string;
  testSurface: 'PADDED_TEST_SURFACE';
  enclosureType: 'FOAM_LINED_DUMMY_CASE';
  telemetrySnapshot: {
    peakG: number;
    peakJerk: number;
    tiltAngleDeg: number;
    durationMs: number;
    samplesCount: number;
    isClipped: boolean;
  };
  features: HandlingFeatures;
  classification: HandlingClassification;
  confidence: number;
  score: number;
  aiExplanation: string;
  decision: InspectionDecision;
  servoActions: {
    servo1Tray: ServoTargetState;
    servo2Gate: ServoTargetState;
    commandSent: boolean;
    commandTime: string;
  };
  verification: {
    traySwitchVerified: boolean;
    gateSwitchVerified: boolean;
    verifiedAt?: string;
    hardwareConfirmed: boolean;
    statusText: string;
  };
  inspectorNotes?: string;
  modelVersion: string;
  disclaimer: string;
}

export interface D2RigState {
  bleNode: {
    id: string;
    name: string;
    connected: boolean;
    rssiDb?: number;
    batteryPct?: number;
    macAddress?: string;
    sampleRateHz: number;
    lastSeen: string;
    sensorType: 'BLE_3AXIS_ACCEL_NODE' | 'HIGH_RATE_400HZ' | 'LOW_RATE_KKM_S5';
    lowRateWarning?: boolean;
  };
  dummyCase: {
    id: string;
    name: string;
    serialNumber: string;
    partNumber: string;
    foamLiningIntact: boolean;
    weightKg: number;
    surface: 'PADDED_TEST_SURFACE';
    seatedOnRig: boolean;
  };
  actuators: {
    inspectionTray: ServoActuator;
    releaseGate: ServoActuator;
  };
  positionSwitches: PositionSwitchState;
  activeClassification: HandlingClassification;
  activeDecision: InspectionDecision;
  lastClassificationTime: string;
  latchedInspectionRequired: boolean;
  latchedReviewRequired: boolean;
  systemWorkflowStage: 
    | 'IDLE_WAITING_FOR_HANDLING'
    | 'CAPTURING_ACCEL_STREAM'
    | 'AI_CLASSIFYING'
    | 'DECISION_GENERATED'
    | 'ACTUATING_SERVOS'
    | 'LIMIT_SWITCH_VERIFYING'
    | 'CYCLE_COMPLETE';
}
