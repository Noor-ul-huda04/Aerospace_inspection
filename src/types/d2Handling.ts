// D2 Physical AI Project: Real Hardware Data Types & Protocol Contracts
// Source of truth: D2 Hardware Specification
// - 1x KKM S5/W8 BLE Accelerometer Beacon (~2.5 Hz advertising)
// - 1x GAO 217030 BLE Gateway (Webhook / MQTT ingestion)
// - 1x ESP32-WROOM-32 Station Controller (reads limit switches, drives PCA9685/MG996R, hardware watchdog)
// - 2x MG996R Servos (Servo 1: Inspection Tray, Servo 2: Release Gate)
// - 2x ME-8108 Limit Switches (Tray verification, Gate verification)
// - 1x Physical Emergency Stop (1NO+1NC latching) + Manual Reset Button
// - 1x Padded Test Surface with Foam-Lined Dummy Component Case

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

export type ActuatorVerificationStatus = 
  | 'COMMANDED'
  | 'VERIFIED'
  | 'UNVERIFIED'
  | 'FAULT';

export type StationOperationalState = 
  | 'READY'
  | 'MONITORING'
  | 'QUARANTINED'
  | 'FAULT'
  | 'E_STOP';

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

export interface ServoActuatorState {
  id: 'SERVO_1_TRAY' | 'SERVO_2_GATE';
  name: string;
  role: 'INSPECTION_TRAY' | 'RELEASE_GATE';
  angleDeg: number;
  targetState: ServoTargetState;
  verificationStatus: ActuatorVerificationStatus;
  limitSwitchConfirmed: boolean;
  activeSwitchContact: 'OPEN_SWITCH' | 'CLOSED_SWITCH' | 'IN_TRANSIT' | 'MISMATCH';
  lastCommandId?: string;
  commandTimestamp?: number;
  verificationTimestamp?: number;
  faultMessage?: string;
}

export interface PositionSwitchHardware {
  switchId: string;
  name: string;
  model: string; // ME-8108 Roller Lever
  targetMechanism: 'SERVO_1_TRAY' | 'SERVO_2_GATE';
  normallyClosedPin: string;
  isOpenTriggered: boolean;
  isClosedTriggered: boolean;
  isOpenContactMade?: boolean;
  isClosedContactMade?: boolean;
  lastStateChangeMs: number;
  hardwareDebounced: boolean;
}

export interface Esp32ControllerContract {
  controllerId: string;
  firmwareVersion: string;
  ipAddress: string;
  connected: boolean;
  lastHeartbeatMs: number;
  heartbeatAgeSec: number;
  watchdogTimerMs: number;
  physicalEstopActive: boolean;
  physicalResetPressed: boolean;
  activeFaultCode: string | null;
  servo1Tray: ServoActuatorState;
  servo2Gate: ServoActuatorState;
  switchTray: PositionSwitchHardware;
  switchGate: PositionSwitchHardware;
}

export interface ComponentBeaconMapping {
  beaconMac: string;
  componentId: string;
  componentName: string;
  partNumber: string;
  material: string;
  spec: string;
  batteryPercent: number;
  batteryPct?: number;
  batteryWarning?: boolean;
  rssi: number;
  lastSeenMs: number;
  packetAgeSec: number;
  isStale: boolean;
  sampleRateHz: number; // ~2.5 Hz real advertising rate
  unassigned?: boolean;
}

export interface PipelineLink {
  id: 'beacon' | 'gateway' | 'backend' | 'controller' | 'servos' | 'switches';
  name: string;
  hardwareModel: string;
  status: 'HEALTHY' | 'WARNING' | 'FAULT' | 'OFFLINE';
  latencyMs?: number;
  detail: string;
  lastSeen: string;
}

export interface StationHardwarePipeline {
  beaconLink: PipelineLink;
  gatewayLink: PipelineLink;
  backendLink: PipelineLink;
  controllerLink: PipelineLink;
  servoLink: PipelineLink;
  switchLink: PipelineLink;
}

export interface HandlingEventRecord {
  id: string;
  timestamp: string;
  componentId: string;
  componentName: string;
  partNumber: string;
  serialNumber: string;
  beaconMac: string;
  testSurface: 'PADDED_TEST_SURFACE';
  enclosureType: 'FOAM_LINED_DUMMY_CASE';
  telemetrySnapshot: {
    peakG: number;
    peakJerk: number;
    tiltAngleDeg: number;
    durationMs: number;
    samplesCount: number;
    isClipped: boolean;
    packetRateHz: number;
    dataQuality: string;
  };
  features: HandlingFeatures;
  classification: HandlingClassification;
  confidence: number | null;
  score: number | null;
  deterministicDecision: InspectionDecision;
  aiAdvisoryExplanation?: string;
  esp32Commands: {
    trayCommand: 'OPEN' | 'CLOSE';
    gateCommand: 'OPEN' | 'LOCK_SAFE';
    commandId: string;
    verifiedBySwitch: boolean;
    verificationStatus: ActuatorVerificationStatus;
  };
  quarantineRequired: boolean;
  quarantineCleared: boolean;
  clearedByInspector?: {
    inspectorName: string;
    inspectorBadge: string;
    clearanceDate: string;
    disposition: 'RELEASE_AUTHORIZED' | 'REWORK_REQUIRED' | 'SCRAP';
    reasonNotes: string;
    signatureHash: string;
  };
  tamperEvidentHash: string;
  modelVersion: string;
  disclaimer: string;
}

export interface CalibrationBaseline {
  baselineZGravity: number; // nominal 1.0G
  zeroOffsetX: number;
  zeroOffsetY: number;
  calibratedAt: string;
  calibratedBy: string;
  tareComplete: boolean;
}
