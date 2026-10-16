// D2 Physical AI Project: Aerospace Component Handling Inspection Types

export type HandlingClassification = 
  | 'ROUTINE_MOVEMENT'
  | 'CONTROLLED_ROTATION'
  | 'UNUSUAL_IMPACT_JOLT'
  | 'REPEATED_ROUGH_HANDLING'
  | 'IDLE_STABLE';

export type InspectionDecision = 
  | 'RELEASE_AUTHORIZED'
  | 'INSPECTION_REQUIRED'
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
}

export interface ServoActuator {
  id: 'SERVO_1_TRAY' | 'SERVO_2_GATE';
  name: string;
  role: string;
  angleDeg: number;
  targetState: ServoTargetState;
  mechanicalStatus: ServoMechanicalStatus;
  limitSwitchOpenTriggered: boolean;
  limitSwitchClosedTriggered: boolean;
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
  testSurface: 'PADDED_TEST_SURFACE' | 'RIG_BASE';
  enclosureType: 'FOAM_LINED_DUMMY_CASE';
  telemetrySnapshot: {
    peakG: number;
    peakJerk: number;
    tiltAngleDeg: number;
    durationMs: number;
    samplesCount: number;
  };
  features: HandlingFeatures;
  classification: HandlingClassification;
  confidence: number;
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
  faaTraceabilityHash: string;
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
    sensorType: 'BLE_3AXIS_ACCEL_NODE' | 'BROWSER_IMU' | 'OFFLINE';
  };
  dummyCase: {
    id: string;
    name: string;
    serialNumber: string;
    partNumber: string;
    foamLiningIntact: boolean;
    weightKg: number;
    surface: 'PADDED_TEST_SURFACE' | 'FREE_AIR';
    seatedOnRig: boolean;
    pitchDeg: number;
    rollDeg: number;
  };
  actuators: {
    servo1Tray: ServoActuator;
    servo2Gate: ServoActuator;
    statusBeacon: 'OFF' | 'GREEN_PULSE' | 'AMBER_STEADY' | 'RED_STROBE';
  };
  positionSwitches: PositionSwitchState;
  activeClassification: HandlingClassification;
  activeDecision: InspectionDecision;
  lastClassificationTime: string;
  systemWorkflowStage: 
    | 'IDLE_WAITING_FOR_HANDLING'
    | 'CAPTURING_ACCEL_STREAM'
    | 'AI_CLASSIFYING'
    | 'DECISION_GENERATED'
    | 'ACTUATING_SERVOS'
    | 'LIMIT_SWITCH_VERIFYING'
    | 'CYCLE_COMPLETE';
}
