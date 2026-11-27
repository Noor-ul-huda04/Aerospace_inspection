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
  | 'ACCEPTED'
  | 'COMPLETE'
  | 'COMMANDED'
  | 'VERIFIED'
  | 'UNVERIFIED'
  | 'FAULT'
  | 'TIMEOUT';

export type StationOperationalState = 
  | 'READY'
  | 'MONITORING'
  | 'ELIGIBLE_FOR_RELEASE'
  | 'REVIEW_REQUIRED'
  | 'INSPECTION_REQUIRED'
  | 'QUARANTINED'
  | 'FAULT'
  | 'E_STOP'
  | 'OFFLINE'
  | 'NOT CONFIGURED'
  | 'WAITING FOR DATA';

/** Acceleration values are documented strictly in units of standard gravity ('g'). */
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

export interface ModelResultPayload {
  classification: HandlingClassification | 'REVIEW_REQUIRED';
  score: number | null;
  uncalibrated: boolean;
  model_version: string;
  model_status: 'LOADED' | 'MODEL_UNAVAILABLE' | 'BASELINE_RULES' | string;
  data_source: 'SYNTHETIC' | 'REPLAY' | 'LIVE' | string;
  window_id: string;
  data_age_sec: number;
  baseline_label?: string | null;
  probabilities?: Record<string, number> | null;
}

export interface PolicyDecisionPayload {
  decision: InspectionDecision | string;
  requires_inspection: boolean;
  latch_state: 'LATCHED' | 'NONE' | string;
  tray_action: 'OPEN_INSPECTION_TRAY' | 'CLOSE_INSPECTION_TRAY' | 'HOLD' | string;
  release_gate_action: 'CLOSED_BLOCKED' | 'ELIGIBLE_FOR_EXPLICIT_RELEASE' | string;
  policy_step?: string;
  deterministic_override?: boolean;
  reason?: string;
}

export interface EventWindowSample {
  seq?: number;
  timestamp?: string | number;
  x: number;
  y: number;
  z: number;
  clipped?: boolean;
}

export interface EventWindowIngestPayload {
  component_id: string;
  session_id: string;
  event_id: string;
  window_id?: string;
  sample_rate_hz: number;
  accel_range_g: number;
  unit: 'g';
  data_source?: 'SYNTHETIC' | 'REPLAY' | 'LIVE' | string;
  sequence_numbers?: number[];
  timestamps?: Array<string | number>;
  clipping_flags?: boolean[];
  samples: EventWindowSample[];
  use_baseline_rules?: boolean;
  uncertain_identity?: boolean;
}

export interface EventWindowIngestResponse {
  status: string;
  duplicate_event: boolean;
  event_id: string;
  window_id: string;
  session_id: string;
  component_id: string;
  sample_count: number;
  sample_rate_hz: number;
  unit: string;
  classification: HandlingClassification | 'REVIEW_REQUIRED';
  score: number | null;
  uncalibrated: boolean;
  decision: InspectionDecision | string;
  requires_inspection: boolean;
  tray_action: string;
  release_gate_action: string;
  explanation: string;
  quarantine_latched: boolean;
  latency_ms: number;
  server_latency_ms?: number;
  within_latency_target: boolean;
  sequence_validation: {
    sequence_gaps: number;
    duplicate_packets: number;
    reordered_packets: number;
    is_clipped: boolean;
    missing_history: boolean;
    uncertain_id: boolean;
  };
  model_result: ModelResultPayload;
  policy_decision: PolicyDecisionPayload;
  features: Record<string, number> | null;
  beacon_id?: string;
  rule_result?: {
    triggered: boolean;
    reasons: string[];
    peak_g: number;
    jerk_g_s: number;
    tilt_deg: number;
  };
  active_critical_rule?: boolean;
  commands?: Array<{
    command_id: string;
    action: string;
    feedback: string;
    timestamp_utc?: string;
  }>;
  frames?: CameraFrameRecord[];
  camera_result?: Record<string, any> | null;
  camera_confidence?: number | null;
  final_disposition?: string;
  latencies?: {
    event_to_command_ms: number | null;
    event_to_camera_ms: number | null;
  };
}

export interface ReplayWindowItem {
  event_id: string;
  window_id: string;
  sequence_id?: string;
  session_id: string;
  component_id: string;
  label?: string;
  true_label?: string;
  description?: string;
  sample_rate_hz: number;
  accel_range_g: number;
  unit: 'g';
  data_source: 'REPLAY' | string;
  features?: number[];
  samples?: EventWindowSample[];
  sequence_numbers?: number[];
  timestamps?: Array<string | number>;
  clipping_flags?: boolean[];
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
  enabled?: boolean;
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
  lowRateWarning?: string;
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
  classification: HandlingClassification | 'REVIEW_REQUIRED';
  confidence: number | null;
  score: number | null;
  uncalibrated?: boolean;
  modelStatus?: string;
  dataSource?: string;
  windowId?: string;
  dataAgeSec?: number;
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

export type CameraSourceType = 'SIMULATED' | 'USB' | 'IP_ESP32_CAM';

export interface CameraFrameRecord {
  frame_id: string;
  role: string;
  component_id: string;
  event_id: string;
  source: CameraSourceType | string;
  source_type: 'LIVE' | 'SIMULATED' | string;
  captured_at_utc: string;
  sha256: string;
  size_bytes: number;
  image_data_url?: string;
}

export interface CameraInspectionResult {
  status: 'COMPLETE' | 'HOLD' | 'FAULT' | string;
  event_id: string;
  component_id: string;
  source: CameraSourceType | string;
  source_type: 'LIVE' | 'SIMULATED' | string;
  image_quality: 'GOOD' | 'POOR' | string;
  anomalies: Array<{ type: string; detail: string }>;
  confidence: number;
  decision: 'PASS' | 'FAIL' | 'UNCERTAIN' | string;
  passed: boolean;
  auto_released: boolean;
  auto_release_log_message?: string | null;
  blocking_reasons?: string[];
  final_disposition?: string;
  exception_raised?: string | null;
  retries_used: number;
  summary?: string;
  frames: CameraFrameRecord[];
  reference_frame_sha256?: string | null;
  latency_ms?: number;
  event_to_camera_ms?: number | null;
  timestamp_utc?: string;
  disclaimer?: string;
}

export interface CameraStatusPayload {
  source: CameraSourceType | string;
  source_type: 'LIVE' | 'SIMULATED' | 'NOT_CONFIGURED' | string;
  configured?: boolean;
  status?: string;
  usb_device_index: number;
  stream_url: string;
  camera_online: boolean;
  simulated_scenario: string;
  frames_per_inspection: number;
  frame_interval_sec: number;
  max_quality_retries: number;
  min_confidence: number;
  last_exception: string | null;
  reference_frame: CameraFrameRecord | null;
  latest_preview_frame: CameraFrameRecord | null;
  latest_inspection_result: CameraInspectionResult | null;
  timestamp_utc: string;
}

export type CollectionPrompt = 'normal carry' | 'padded jolt' | 'rough handling';

export interface CollectionRunSummary {
  run_id: string;
  prompt: string;
  label: HandlingClassification | string;
  session: string;
  operator: string;
  orientation: string;
  hardware_revision: string;
  mounting: string;
  label_source: string;
  sample_count: number;
  recorded_at_utc: string;
}

export interface ScriptedCycleItem {
  cycle: number;
  event_id: string;
  expected_disposition: string;
  actual_disposition: string;
  camera_decision: string;
  tray_verified: boolean;
  passed: boolean;
  duration_ms: number;
}

export interface ScriptedCycleReport {
  status: string;
  total_cycles: number;
  passed_cycles: number;
  failed_cycles: number;
  all_passed: boolean;
  total_duration_ms: number;
  cycles: ScriptedCycleItem[];
  timestamp_utc: string;
  disclaimer: string;
}

export interface FaultInjectionItem {
  id: string;
  name: string;
  expected: string;
  actual: string;
  passed: boolean;
  duration_ms: number;
}

export interface FaultInjectionReport {
  status: string;
  total_faults: number;
  passed_count: number;
  all_passed: boolean;
  total_duration_ms: number;
  results: FaultInjectionItem[];
  timestamp_utc: string;
  disclaimer: string;
}

