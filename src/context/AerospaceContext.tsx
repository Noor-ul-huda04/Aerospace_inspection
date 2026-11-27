import React, { createContext, useContext, useState, useEffect, ReactNode, useCallback, useRef } from 'react';
import {
  AerospaceComponent,
  InspectionRecord,
  WorkOrder,
  QuarantineRecord,
  SystemAlert,
  AuditLogEntry,
  UserRole,
} from '../types/aerospace';
import { NavigationTab, HardwareConnectionStatus, LiveBeaconPacket } from '../types/physicalAi';
import {
  AccelSample,
  HandlingFeatures,
  HandlingClassification,
  StationOperationalState,
  Esp32ControllerContract,
  StationHardwarePipeline,
  ComponentBeaconMapping,
  CalibrationBaseline,
  ActuatorVerificationStatus,
  ModelResultPayload,
  PolicyDecisionPayload,
  EventWindowIngestPayload,
  EventWindowIngestResponse,
  ReplayWindowItem,
  CameraStatusPayload,
  CameraInspectionResult,
  CollectionPrompt,
  CollectionRunSummary,
  ScriptedCycleReport,
  FaultInjectionReport,
} from '../types/d2Handling';
import { handlingAiEngine, HandlingAiEngine } from '../services/handlingAiEngine';
import {
  loadStoredData,
  saveStoredData,
  resetAllDemoData,
  STORAGE_KEYS,
  SEED_COMPONENTS,
  SEED_INSPECTIONS,
  SEED_WORK_ORDERS,
  SEED_QUARANTINE_RECORDS,
  SEED_ALERTS,
  SEED_AUDIT_LOGS,
} from './persistence';

export type { NavigationTab };

export interface HandlingMonitorEvent {
  id: string;
  timestamp: string;
  componentId: string;
  partNumber: string;
  beaconMac: string;
  peakG: number;
  peakJerk: number;
  tiltChangeDeg: number;
  durationMs: number;
  rmsVibration: number;
  classification: HandlingClassification | 'REVIEW_REQUIRED';
  riskLevel: 'LOW' | 'MODERATE' | 'CRITICAL';
  status: 'PENDING_REVIEW' | 'INSPECTED' | 'QUARANTINED' | 'DISMISSED';
  verificationStatus: ActuatorVerificationStatus;
  aiExplanation?: string;
  clearedBy?: string;
  score?: number | null;
  uncalibrated?: boolean;
  modelVersion?: string;
  modelStatus?: string;
  dataSource?: string;
  windowId?: string;
  dataAgeSec?: number;
  decision?: string;
  latencyMs?: number;
  commandId?: string;
  replay?: boolean;
  commands?: Array<{ command_id: string; action: string; feedback: string; timestamp_utc?: string }>;
  frames?: Array<{ frame_id: string; sha256: string; captured_at_utc?: string; source_type?: string; image_data_url?: string }>;
  cameraResult?: Record<string, any> | null;
  cameraConfidence?: number | null;
  finalDisposition?: string;
  autoReleaseLogMessage?: string | null;
  latencies?: { event_to_command_ms?: number | null; event_to_camera_ms?: number | null };
  ruleResult?: Record<string, any> | null;
}

export interface LiveConnectionDetails {
  isConnected: boolean;
  gatewayConfigured: boolean;
  gatewayConnected: boolean;
  gatewayStatus: 'ONLINE' | 'WAITING FOR DATA' | 'OFFLINE' | 'NOT CONFIGURED';
  controllerConfigured: boolean;
  controllerConnected: boolean;
  controllerStatus: 'ONLINE' | 'OFFLINE' | 'NOT CONFIGURED';
  databaseConnected: boolean;
  hasAccelStream: boolean;
  source: string | null;
  gatewayMac: string | null;
  deviceCount: number;
  kkmSensorCount: number;
  lastReceivedAt: string | null;
  error: string | null;
}

export interface GatewayConfig {
  upstreamBaseUrl: string;
  gaoWebhookEndpoint: string;
  pollingIntervalMs: number;
  esp32ControllerUrl: string;
  stationId: string;
}

export interface AerospaceContextType {
  // Navigation & Role
  activeTab: NavigationTab;
  setActiveTab: (tab: NavigationTab) => void;
  currentUserRole: UserRole;
  setCurrentUserRole: (role: UserRole) => void;
  aiConfidenceThreshold: number;
  setAiConfidenceThreshold: (val: number) => void;
  theme: 'dark' | 'light';
  setTheme: (theme: 'dark' | 'light') => void;
  stationId: string;
  gatewayConfig: GatewayConfig;
  fetchGatewayConfig: () => Promise<void>;
  updateGatewayConfig: (cfg: Partial<GatewayConfig>) => Promise<boolean>;

  // Operating Modes: Demo (Simulation) vs Live (Real Connected APIs)
  operatingMode: 'demo' | 'live';
  setOperatingMode: (mode: 'demo' | 'live') => void;
  isLiveConnected: boolean;
  liveConnectionDetails: LiveConnectionDetails;
  liveBeacons: LiveBeaconPacket[];
  retryLiveConnection: () => Promise<void>;

  // Station State
  stationState: StationOperationalState;
  stationPipeline: StationHardwarePipeline;
  esp32Controller: Esp32ControllerContract;
  packetAgeSec: number;
  isStale: boolean;
  sampleRateHz: number;
  quarantineLatched: boolean;
  quarantineReason: string | null;
  quarantineEventId: string | null;
  emergencyStopped: boolean;
  servoTrayState: 'OPEN' | 'CLOSED';
  servoGateState: 'OPEN' | 'CLOSED';
  trayVerificationStatus: ActuatorVerificationStatus;
  gateVerificationStatus: ActuatorVerificationStatus;

  // D2 Model vs Policy & High-Rate Window State
  latestModelResult: ModelResultPayload | null;
  latestPolicyDecision: PolicyDecisionPayload | null;
  activeWindowId: string | null;
  dataAgeSec: number;
  dataSource: string;
  replayWindows: ReplayWindowItem[];
  isReplayActive: boolean;
  activeReplayMeta: ReplayWindowItem | null;
  lastCommandFeedback: string | null;
  automationMode: string;

  // Part C: Camera Inspection State & Actions
  cameraStatus: CameraStatusPayload | null;
  latestCameraInspection: CameraInspectionResult | null;
  refreshCameraStatus: () => Promise<void>;
  configureCamera: (cfg: {
    source?: string;
    usb_device_index?: number;
    stream_url?: string;
    simulated_scenario?: string;
    camera_online?: boolean;
  }) => Promise<void>;
  captureCameraReference: () => Promise<void>;
  runCameraInspection: (opts?: {
    event_id?: string;
    operator_confirmed?: boolean;
    scenario_override?: string;
  }) => Promise<CameraInspectionResult | null>;

  // Part A4: Collection Mode & Retrain
  collectionRuns: CollectionRunSummary[];
  recordCollectionWindow: (
    prompt: CollectionPrompt,
    metadata?: {
      operator?: string;
      orientation?: string;
      session?: string;
      hardware_revision?: string;
      mounting?: string;
    }
  ) => Promise<{ success: boolean; run?: any; error?: string }>;
  retrainFromCollections: () => Promise<any>;

  // Part D3 & D4: Scripted Cycle Runner & Fault Injection Suite
  scriptedCycleReport: ScriptedCycleReport | null;
  runScriptedCycle: (cycles: 1 | 10) => Promise<ScriptedCycleReport | null>;
  faultInjectionReport: FaultInjectionReport | null;
  runFaultInjection: (faultId?: string) => Promise<FaultInjectionReport | null>;

  // Operator & Inspector Actions
  clearQuarantineByInspector: (inspectorName: string, badgeNumber: string, disposition: string, reasonNotes: string) => Promise<boolean>;
  requestComponentRelease: () => Promise<{ success: boolean; error?: string }>;
  triggerEmergencyStop: () => void;
  resetStationSafety: () => Promise<void>;
  actuateServoTray: (open: boolean) => Promise<void>;
  actuateServoGate: (open: boolean) => Promise<void>;
  submitEventWindow: (payload: EventWindowIngestPayload) => Promise<EventWindowIngestResponse | null>;
  runReplayWindow: (windowIdOrItem: string | ReplayWindowItem) => Promise<EventWindowIngestResponse | null>;
  simulateHandlingShock: (severity: 'routine' | 'moderate' | 'critical') => void;
  simulateStaleTelemetry: (enableStale: boolean) => void;

  // Component-to-Beacon Mapping
  beaconMappings: ComponentBeaconMapping[];
  assignBeaconMapping: (mac: string, componentId: string, name: string, partNumber: string) => Promise<boolean>;
  unassignBeaconMapping: (mac: string) => Promise<boolean>;
  assignBeaconToComponent: (mac: string, componentId: string, name: string, partNumber: string) => { success: boolean; error?: string };
  unassignBeacon: (mac: string) => { success: boolean; error?: string };

  // Calibration & Baseline
  calibration: CalibrationBaseline;
  calibrationBaseline: {
    zeroOffsetG: number;
    restingMagnitudeG: number;
    pitchBaselineDeg: number;
    rollBaselineDeg: number;
    calibratedAt: string | number;
  };
  calibrateStationBaseline: (tareZ: number, offsetX: number, offsetY: number) => void;
  calibrateBaseline: () => void;
  latestFeatures: HandlingFeatures;

  // Thresholds & Policy Editor
  thresholds: Record<string, number>;
  policyThresholds: {
    shockThresholdG: number;
    criticalThresholdG: number;
    jerkThresholdGS: number;
    tiltCriticalDeg: number;
    staleTimeoutSec: number;
    actuatorTimeoutSec: number;
    watchdogTimeoutMs: number;
  };
  updateThresholds: (newThresholds: Record<string, number>, changeReason: string) => void;
  updatePolicyThresholds: (newThresholds: any, updatedBy: string, reason: string) => void;
  thresholdHistory: Array<any>;
  handlingMonitorEvents: HandlingMonitorEvent[];

  // Components Registry
  components: AerospaceComponent[];
  getComponentById: (id: string) => AerospaceComponent | undefined;
  updateComponentStatus: (id: string, status: AerospaceComponent['status'], note?: string) => void;
  editComponent: (id: string, updates: Partial<AerospaceComponent>) => Promise<boolean>;
  addComponent: (comp: Partial<AerospaceComponent>) => void;

  // Visual Inspection (Advisory AI)
  inspections: InspectionRecord[];
  addInspectionRecord: (record: InspectionRecord) => void;
  submitHumanInspectionReview: (input: {
    componentId: string;
    eventId?: string;
    decision: 'APPROVED' | 'FURTHER_INSPECTION' | 'HOLD';
    notes: string;
    inspectorName?: string;
  }) => Promise<{ success: boolean; error?: string }>;
  selectedComponentForInspection: AerospaceComponent | null;
  setSelectedComponentForInspection: (comp: AerospaceComponent | null) => void;

  // Handling Telemetry Stream & Events
  telemetrySamples: AccelSample[];
  handlingEvents: HandlingMonitorEvent[];

  // Quality Review & Quarantine
  quarantineRecords: QuarantineRecord[];
  dispositionQuarantineRecord: (
    id: string,
    disposition: 'RELEASE_AUTHORIZED' | 'REWORK_REQUIRED' | 'SCRAP_AUTHORIZED' | 'REINSPECT',
    notes: string
  ) => boolean;

  // Work Orders & Alerts
  workOrders: WorkOrder[];
  addWorkOrder: (wo: Partial<WorkOrder>) => void;
  updateWorkOrderStatus: (id: string, status: WorkOrder['status'], notes?: string) => Promise<void>;
  editWorkOrder: (id: string, updates: Partial<WorkOrder>) => Promise<void>;
  alerts: SystemAlert[];
  acknowledgeAlert: (id: string) => void;
  resolveAlert: (id: string, notes?: string) => Promise<void>;
  dismissAlert: (id: string) => void;

  // Audit Ledger
  auditLogs: AuditLogEntry[];
  logAuditEvent: (action: string, componentId: string, partNumber: string, details: string) => void;

  // Reset Demo Data
  resetDemoData: () => void;

  // Modals
  viewingComponentModal: AerospaceComponent | null;
  setViewingComponentModal: (comp: AerospaceComponent | null) => void;
  viewingComplianceModal: AerospaceComponent | null;
  setViewingComplianceModal: (comp: AerospaceComponent | null) => void;
  isNewScanModalOpen: boolean;
  setIsNewScanModalOpen: (open: boolean) => void;
  isAddComponentModalOpen: boolean;
  setIsAddComponentModalOpen: (open: boolean) => void;
  isAddWorkOrderModalOpen: boolean;
  setIsAddWorkOrderModalOpen: (open: boolean) => void;

  // Hardware Status
  hardwareStatus: HardwareConnectionStatus;
}

const AerospaceContext = createContext<AerospaceContextType | null>(null);

const INITIAL_DEMO_CONTROLLER: Esp32ControllerContract = {
  controllerId: 'ESP32-DEMO-STATION-01',
  firmwareVersion: 'v2.4.1-sim',
  ipAddress: '192.168.1.188',
  connected: true,
  lastHeartbeatMs: Date.now(),
  heartbeatAgeSec: 0.2,
  watchdogTimerMs: 2500,
  physicalEstopActive: false,
  physicalResetPressed: false,
  activeFaultCode: null,
  servo1Tray: {
    id: 'SERVO_1_TRAY',
    name: 'Servo 1 (Inspection / Diverter Tray)',
    role: 'INSPECTION_TRAY',
    angleDeg: 0,
    targetState: 'CLOSED',
    verificationStatus: 'VERIFIED',
    limitSwitchConfirmed: true,
    activeSwitchContact: 'CLOSED_SWITCH',
  },
  servo2Gate: {
    id: 'SERVO_2_GATE',
    name: 'Servo 2 (Miniature Release Gate)',
    role: 'RELEASE_GATE',
    angleDeg: 0,
    targetState: 'CLOSED',
    verificationStatus: 'VERIFIED',
    limitSwitchConfirmed: true,
    activeSwitchContact: 'CLOSED_SWITCH',
  },
  switchTray: {
    switchId: 'SW-01-TRAY',
    name: 'Position Switch 1 (Tray Confirmation)',
    model: 'ME-8108 Roller Lever',
    targetMechanism: 'SERVO_1_TRAY',
    normallyClosedPin: 'GPIO_21',
    isOpenTriggered: false,
    isClosedTriggered: true,
    lastStateChangeMs: Date.now(),
    hardwareDebounced: true,
  },
  switchGate: {
    switchId: 'SW-02-GATE',
    name: 'Position Switch 2 (Gate Confirmation)',
    model: 'ME-8108 Roller Lever',
    targetMechanism: 'SERVO_2_GATE',
    normallyClosedPin: 'GPIO_22',
    isOpenTriggered: false,
    isClosedTriggered: true,
    lastStateChangeMs: Date.now(),
    hardwareDebounced: true,
  },
};

const DISCONNECTED_LIVE_CONTROLLER: Esp32ControllerContract = {
  controllerId: 'NOT CONNECTED',
  firmwareVersion: '--',
  ipAddress: '--',
  connected: false,
  lastHeartbeatMs: 0,
  heartbeatAgeSec: 0,
  watchdogTimerMs: 2500,
  physicalEstopActive: false,
  physicalResetPressed: false,
  activeFaultCode: 'CONTROLLER_OFFLINE',
  servo1Tray: {
    id: 'SERVO_1_TRAY',
    name: 'Servo 1 (Inspection / Diverter Tray)',
    role: 'INSPECTION_TRAY',
    angleDeg: 0,
    targetState: 'CLOSED',
    verificationStatus: 'UNVERIFIED',
    limitSwitchConfirmed: false,
    activeSwitchContact: 'MISMATCH',
  },
  servo2Gate: {
    id: 'SERVO_2_GATE',
    name: 'Servo 2 (Miniature Release Gate)',
    role: 'RELEASE_GATE',
    angleDeg: 0,
    targetState: 'CLOSED',
    verificationStatus: 'UNVERIFIED',
    limitSwitchConfirmed: false,
    activeSwitchContact: 'MISMATCH',
  },
  switchTray: {
    switchId: 'SW-01-TRAY',
    name: 'Position Switch 1 (Tray Confirmation)',
    model: 'ME-8108 Roller Lever',
    targetMechanism: 'SERVO_1_TRAY',
    normallyClosedPin: 'GPIO_21',
    isOpenTriggered: false,
    isClosedTriggered: false,
    lastStateChangeMs: 0,
    hardwareDebounced: false,
  },
  switchGate: {
    switchId: 'SW-02-GATE',
    name: 'Position Switch 2 (Gate Confirmation)',
    model: 'ME-8108 Roller Lever',
    targetMechanism: 'SERVO_2_GATE',
    normallyClosedPin: 'GPIO_22',
    isOpenTriggered: false,
    isClosedTriggered: false,
    lastStateChangeMs: 0,
    hardwareDebounced: false,
  },
};

const INITIAL_DEMO_BEACON_MAPPINGS: ComponentBeaconMapping[] = [
  {
    beaconMac: 'C3:44:88:A1:01:92',
    enabled: true,
    componentId: 'COMP-TB88-001',
    componentName: 'High-Pressure Turbine Blade Dummy Case',
    partNumber: 'TB-8840-HP',
    material: 'Instrumented Aluminum / Foam-Lined Dummy Case',
    spec: 'D2 Handling Rig Primary Beacon',
    batteryPercent: 94,
    rssi: -64,
    lastSeenMs: Date.now(),
    packetAgeSec: 0.4,
    isStale: false,
    sampleRateHz: 2.5,
    lowRateWarning: 'short impact peaks may be missed; inspection-grade decision unavailable',
  },
];

const INITIAL_DEMO_HANDLING_EVENTS: HandlingMonitorEvent[] = [
  {
    id: 'HE-1024',
    timestamp: new Date().toISOString().replace('T', ' ').slice(0, 19) + 'Z',
    componentId: 'COMP-TB88-001',
    partNumber: 'TB-8840-HP',
    beaconMac: 'C3:44:88:A1:01:92',
    peakG: 2.85,
    peakJerk: 15.4,
    tiltChangeDeg: 32,
    durationMs: 240,
    rmsVibration: 0.58,
    classification: 'IMPACT',
    riskLevel: 'CRITICAL',
    status: 'QUARANTINED',
    verificationStatus: 'VERIFIED',
    score: 0.91,
    uncalibrated: true,
    modelVersion: 'd2_rf_v2.0.0',
    modelStatus: 'LOADED',
    dataSource: 'SYNTHETIC',
    windowId: 'WIN-DEMO-1024',
    dataAgeSec: 0.12,
    decision: 'INSPECTION_REQUIRED',
    aiExplanation: 'Unusual handling detected — inspection required. Synthetic padded-surface impact window (2.85g). Inspection tray opened; release gate blocked.',
  },
];

export const AerospaceProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  // Navigation & Role
  const [activeTab, setActiveTab] = useState<NavigationTab>('station');
  const [currentUserRole, setCurrentUserRole] = useState<UserRole>('Quality Inspector');
  const [aiConfidenceThreshold, setAiConfidenceThreshold] = useState<number>(85);
  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    if (typeof window !== 'undefined') {
      const stored = localStorage.getItem('aerospace_theme_mode');
      if (stored === 'light' || stored === 'dark') return stored;
    }
    return 'light';
  });

  useEffect(() => {
    if (typeof document !== 'undefined') {
      const root = document.documentElement;
      if (theme === 'dark') {
        root.classList.add('dark');
        root.classList.remove('light');
        root.setAttribute('data-theme', 'dark');
      } else {
        root.classList.add('light');
        root.classList.remove('dark');
        root.setAttribute('data-theme', 'light');
      }
      localStorage.setItem('aerospace_theme_mode', theme);
    }
  }, [theme]);

  // Operating Mode: 'demo' (sample/simulation) vs 'live' (genuine connected APIs only)
  const [operatingMode, setOperatingModeState] = useState<'demo' | 'live'>('demo');
  const operatingModeRef = useRef<'demo' | 'live'>('demo');
  operatingModeRef.current = operatingMode;
  const liveHandlingEngineRef = useRef(new HandlingAiEngine());
  const lastLiveSampleTsRef = useRef<number>(0);

  // ---------------------------------------------------------------------------
  // DEMO MODE STATE (strictly isolated from Live Mode)
  // ---------------------------------------------------------------------------
  const [demoStationState, setDemoStationState] = useState<StationOperationalState>('READY');
  const [demoPacketAgeSec, setDemoPacketAgeSec] = useState<number>(0.4);
  const [demoIsStale, setDemoIsStale] = useState<boolean>(false);
  const [demoQuarantineLatched, setDemoQuarantineLatched] = useState<boolean>(false);
  const [demoQuarantineReason, setDemoQuarantineReason] = useState<string | null>(null);
  const [demoQuarantineEventId, setDemoQuarantineEventId] = useState<string | null>(null);
  const [demoEmergencyStopped, setDemoEmergencyStopped] = useState<boolean>(false);
  const [demoServoTrayState, setDemoServoTrayState] = useState<'OPEN' | 'CLOSED'>('CLOSED');
  const [demoServoGateState, setDemoServoGateState] = useState<'OPEN' | 'CLOSED'>('CLOSED');
  const [demoTrayVerificationStatus, setDemoTrayVerificationStatus] = useState<ActuatorVerificationStatus>('VERIFIED');
  const [demoGateVerificationStatus, setDemoGateVerificationStatus] = useState<ActuatorVerificationStatus>('VERIFIED');
  const [demoEsp32Controller, setDemoEsp32Controller] = useState<Esp32ControllerContract>(INITIAL_DEMO_CONTROLLER);
  const [demoBeaconMappings, setDemoBeaconMappings] = useState<ComponentBeaconMapping[]>(INITIAL_DEMO_BEACON_MAPPINGS);
  const [demoTelemetrySamples, setDemoTelemetrySamples] = useState<AccelSample[]>([]);
  const [demoHandlingEvents, setDemoHandlingEvents] = useState<HandlingMonitorEvent[]>(INITIAL_DEMO_HANDLING_EVENTS);
  const [demoLatestModelResult, setDemoLatestModelResult] = useState<ModelResultPayload | null>({
    classification: 'NORMAL_HANDLING',
    score: null,
    uncalibrated: true,
    model_version: 'baseline_init',
    model_status: 'AWAITING_400HZ_WINDOW',
    data_source: 'SYNTHETIC',
    window_id: 'WIN-STANDBY',
    data_age_sec: 0,
  });
  const [demoLatestPolicyDecision, setDemoLatestPolicyDecision] = useState<PolicyDecisionPayload | null>({
    decision: 'AWAITING_CLASSIFICATION',
    requires_inspection: false,
    latch_state: 'NONE',
    tray_action: 'CLOSE_INSPECTION_TRAY',
    release_gate_action: 'CLOSED_BLOCKED',
  });
  const [demoActiveWindowId, setDemoActiveWindowId] = useState<string | null>(null);
  const [demoDataAgeSec, setDemoDataAgeSec] = useState<number>(0);
  const [demoDataSource, setDemoDataSource] = useState<string>('SYNTHETIC');
  const [replayWindows, setReplayWindows] = useState<ReplayWindowItem[]>([]);
  const [isReplayActive, setIsReplayActive] = useState<boolean>(false);
  const [activeReplayMeta, setActiveReplayMeta] = useState<ReplayWindowItem | null>(null);
  const [lastCommandFeedback, setLastCommandFeedback] = useState<string | null>(null);
  const [automationMode, setAutomationMode] = useState<string>('LEARNED_ML');
  const [demoCameraStatus, setDemoCameraStatus] = useState<CameraStatusPayload | null>(null);
  const [demoLatestCameraInspection, setDemoLatestCameraInspection] = useState<CameraInspectionResult | null>(null);
  const [liveCameraStatus, setLiveCameraStatus] = useState<CameraStatusPayload | null>(null);
  const [liveLatestCameraInspection, setLiveLatestCameraInspection] = useState<CameraInspectionResult | null>(null);
  const [collectionRuns, setCollectionRuns] = useState<CollectionRunSummary[]>([]);
  const [scriptedCycleReport, setScriptedCycleReport] = useState<ScriptedCycleReport | null>(null);
  const [faultInjectionReport, setFaultInjectionReport] = useState<FaultInjectionReport | null>(null);

  const [gatewayConfig, setGatewayConfig] = useState<GatewayConfig>({
    upstreamBaseUrl: 'https://gateway.apertureventurestudio.com/api/v1/gateway/ble/telemetry',
    gaoWebhookEndpoint: '/api/gateway/gao-upload',
    pollingIntervalMs: 2500,
    esp32ControllerUrl: '',
    stationId: 'D2-STATION-01',
  });

  const [demoComponents, setDemoComponents] = useState<AerospaceComponent[]>(() =>
    loadStoredData(STORAGE_KEYS.COMPONENTS, SEED_COMPONENTS)
  );
  const [demoWorkOrders, setDemoWorkOrders] = useState<WorkOrder[]>(() =>
    loadStoredData(STORAGE_KEYS.WORK_ORDERS, SEED_WORK_ORDERS)
  );
  const [demoQuarantineRecords, setDemoQuarantineRecords] = useState<QuarantineRecord[]>(() =>
    loadStoredData(STORAGE_KEYS.QUARANTINE, SEED_QUARANTINE_RECORDS)
  );
  const [demoAlerts, setDemoAlerts] = useState<SystemAlert[]>(() =>
    loadStoredData(STORAGE_KEYS.ALERTS, SEED_ALERTS)
  );
  const [demoAuditLogs, setDemoAuditLogs] = useState<AuditLogEntry[]>(() =>
    loadStoredData(STORAGE_KEYS.AUDIT, SEED_AUDIT_LOGS)
  );
  const [demoInspections, setDemoInspections] = useState<InspectionRecord[]>(() =>
    loadStoredData(STORAGE_KEYS.INSPECTIONS, SEED_INSPECTIONS)
  );

  // ---------------------------------------------------------------------------
  // LIVE MODE STATE (starts completely empty; populated ONLY from genuine APIs)
  // ---------------------------------------------------------------------------
  const [liveConnectionDetails, setLiveConnectionDetails] = useState<LiveConnectionDetails>({
    isConnected: false,
    gatewayConfigured: true,
    gatewayConnected: false,
    gatewayStatus: 'OFFLINE',
    controllerConfigured: false,
    controllerConnected: false,
    controllerStatus: 'NOT CONFIGURED',
    databaseConnected: false,
    hasAccelStream: false,
    source: null,
    gatewayMac: null,
    deviceCount: 0,
    kkmSensorCount: 0,
    lastReceivedAt: null,
    error: 'Waiting for hardware response',
  });
  const [liveStationState, setLiveStationState] = useState<StationOperationalState>('OFFLINE');
  const [livePacketAgeSec, setLivePacketAgeSec] = useState<number>(0);
  const [liveIsStale, setLiveIsStale] = useState<boolean>(true);
  const [liveQuarantineLatched, setLiveQuarantineLatched] = useState<boolean>(false);
  const [liveQuarantineReason, setLiveQuarantineReason] = useState<string | null>(null);
  const [liveQuarantineEventId, setLiveQuarantineEventId] = useState<string | null>(null);
  const [liveEmergencyStopped, setLiveEmergencyStopped] = useState<boolean>(false);
  const [liveServoTrayState, setLiveServoTrayState] = useState<'OPEN' | 'CLOSED'>('CLOSED');
  const [liveServoGateState, setLiveServoGateState] = useState<'OPEN' | 'CLOSED'>('CLOSED');
  const [liveTrayVerificationStatus, setLiveTrayVerificationStatus] = useState<ActuatorVerificationStatus>('UNVERIFIED');
  const [liveGateVerificationStatus, setLiveGateVerificationStatus] = useState<ActuatorVerificationStatus>('UNVERIFIED');
  const [liveEsp32Controller, setLiveEsp32Controller] = useState<Esp32ControllerContract>(DISCONNECTED_LIVE_CONTROLLER);
  const [liveBeacons, setLiveBeacons] = useState<LiveBeaconPacket[]>([]);
  const [liveTelemetrySamples, setLiveTelemetrySamples] = useState<AccelSample[]>([]);
  const [liveHandlingEvents, setLiveHandlingEvents] = useState<HandlingMonitorEvent[]>([]);
  const [liveLatestModelResult, setLiveLatestModelResult] = useState<ModelResultPayload | null>(null);
  const [liveLatestPolicyDecision, setLiveLatestPolicyDecision] = useState<PolicyDecisionPayload | null>(null);
  const [liveActiveWindowId, setLiveActiveWindowId] = useState<string | null>(null);
  const [liveDataAgeSec, setLiveDataAgeSec] = useState<number>(0);
  const [liveComponents, setLiveComponents] = useState<AerospaceComponent[]>([]);
  const [liveWorkOrders, setLiveWorkOrders] = useState<WorkOrder[]>([]);
  const [liveQuarantineRecords, setLiveQuarantineRecords] = useState<QuarantineRecord[]>([]);
  const [liveAlerts, setLiveAlerts] = useState<SystemAlert[]>([]);
  const [liveAuditLogs, setLiveAuditLogs] = useState<AuditLogEntry[]>([]);
  const [liveInspections, setLiveInspections] = useState<InspectionRecord[]>([]);

  // Calibration, Thresholds & Modals (mode-scoped)
  const [demoCalibration, setDemoCalibration] = useState<CalibrationBaseline>({
    baselineZGravity: 1.0,
    zeroOffsetX: 0.0,
    zeroOffsetY: 0.0,
    calibratedAt: new Date().toISOString().slice(0, 16),
    calibratedBy: 'Sarah Jenkins (Tech Lead)',
    tareComplete: true,
  });
  const [liveCalibration, setLiveCalibration] = useState<CalibrationBaseline>({
    baselineZGravity: 0.0,
    zeroOffsetX: 0.0,
    zeroOffsetY: 0.0,
    calibratedAt: '',
    calibratedBy: '',
    tareComplete: false,
  });

  const [thresholds, setThresholds] = useState<Record<string, number>>({
    routine_handling_max_g: 1.4,
    moderate_shock_threshold_g: 1.8,
    impact_shock_threshold_g: 2.2,
    critical_impact_threshold_g: 2.5,
    jerk_threshold_g_per_sec: 12.0,
    stale_telemetry_threshold_sec: 5.0,
    actuator_verification_timeout_sec: 3.0,
  });

  const [demoThresholdHistory, setDemoThresholdHistory] = useState<Array<any>>([
    {
      timestamp: '2026-10-21 12:00',
      changedBy: 'Administrator',
      updatedBy: 'Administrator',
      changes: 'Initial policy baseline loaded from config/d2_policy.json',
      changeReason: 'Initial policy baseline',
      thresholds: {
        shockThresholdG: 1.8,
        criticalThresholdG: 2.5,
        jerkThresholdGS: 12.0,
        tiltCriticalDeg: 45.0,
        staleTimeoutSec: 5.0,
      },
    },
  ]);
  const [liveThresholdHistory, setLiveThresholdHistory] = useState<Array<any>>([]);

  const [selectedComponentForInspection, setSelectedComponentForInspection] = useState<AerospaceComponent | null>(null);
  const [viewingComponentModal, setViewingComponentModal] = useState<AerospaceComponent | null>(null);
  const [viewingComplianceModal, setViewingComplianceModal] = useState<AerospaceComponent | null>(null);
  const [isNewScanModalOpen, setIsNewScanModalOpen] = useState(false);
  const [isAddComponentModalOpen, setIsAddComponentModalOpen] = useState(false);
  const [isAddWorkOrderModalOpen, setIsAddWorkOrderModalOpen] = useState(false);

  // Sync DEMO state to localStorage only
  useEffect(() => { saveStoredData(STORAGE_KEYS.COMPONENTS, demoComponents); }, [demoComponents]);
  useEffect(() => { saveStoredData(STORAGE_KEYS.INSPECTIONS, demoInspections); }, [demoInspections]);
  useEffect(() => { saveStoredData(STORAGE_KEYS.WORK_ORDERS, demoWorkOrders); }, [demoWorkOrders]);
  useEffect(() => { saveStoredData(STORAGE_KEYS.QUARANTINE, demoQuarantineRecords); }, [demoQuarantineRecords]);
  useEffect(() => { saveStoredData(STORAGE_KEYS.ALERTS, demoAlerts); }, [demoAlerts]);
  useEffect(() => { saveStoredData(STORAGE_KEYS.AUDIT, demoAuditLogs); }, [demoAuditLogs]);

  const fetchGatewayConfig = useCallback(async () => {
    try {
      const res = await fetch('/api/gateway/config');
      if (res.ok) {
        const data = await res.json();
        if (data?.config) {
          setGatewayConfig(prev => ({ ...prev, ...data.config }));
        }
      }
    } catch {
      // ignore initial config fetch error
    }
  }, []);

  useEffect(() => {
    fetchGatewayConfig();
  }, [fetchGatewayConfig]);

  const updateGatewayConfig = async (cfg: Partial<GatewayConfig>): Promise<boolean> => {
    try {
      const res = await fetch('/api/gateway/config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(cfg),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data?.config) {
        setGatewayConfig(prev => ({ ...prev, ...data.config }));
        setLastCommandFeedback(`Gateway configuration updated (${data.config.upstreamBaseUrl})`);
        return true;
      }
      return false;
    } catch {
      return false;
    }
  };

  // Audit logging helper (Demo Mode client audit entries; Live Mode audit records come from PostgreSQL only)
  const logAuditEvent = useCallback((action: string, componentId: string, partNumber: string, details: string) => {
    if (operatingModeRef.current === 'live') {
      return;
    }
    const uniqueSuffix = `${Math.random().toString(36).substring(2, 7).toUpperCase()}`;
    const entry: AuditLogEntry = {
      id: `AUD-${Date.now().toString(36).toUpperCase()}-${uniqueSuffix}`,
      timestamp: new Date().toISOString().replace('T', ' ').slice(0, 16),
      user: currentUserRole,
      role: currentUserRole,
      userId: `USR-${currentUserRole.slice(0, 4).toUpperCase()}`,
      userName: currentUserRole === 'Quality Inspector' ? 'Sarah Jenkins' : currentUserRole === 'Administrator' ? 'System Admin' : 'Station Operator',
      userRole: currentUserRole,
      action,
      componentId,
      partNumber,
      details,
      hash: `SHA256-${Date.now().toString(16)}-${Math.random().toString(36).substring(2, 8)}`,
    };
    setDemoAuditLogs(prev => [entry, ...prev]);
  }, [currentUserRole]);

  // ---------------------------------------------------------------------------
  // DEMO MODE: Periodic Synthetic ~2.5 Hz Low-Rate Telemetry + Initial Replay/Latch Hydration
  // ---------------------------------------------------------------------------
  useEffect(() => {
    if (operatingMode !== 'demo') return;

    // Load replay windows catalog for Demo Mode inspection replay triggers
    fetch('/api/station/replay-windows')
      .then(r => (r.ok ? r.json() : null))
      .then(data => {
        if (data && Array.isArray(data.windows)) {
          setReplayWindows(data.windows);
        }
      })
      .catch(() => {});

    // Hydrate persisted station latch & controller state across restarts
    fetch('/api/station/status?mode=demo')
      .then(r => (r.ok ? r.json() : null))
      .then(data => {
        const hs = data?.hardware_status;
        if (!hs) return;
        if (hs.quarantine_latched) {
          setDemoQuarantineLatched(true);
          setDemoQuarantineReason(hs.quarantine_reason || 'Persisted station latch active.');
          setDemoQuarantineEventId(hs.quarantine_event_id || null);
          setDemoStationState((hs.decision_state as StationOperationalState) || 'INSPECTION_REQUIRED');
        } else if (hs.decision_state === 'ELIGIBLE_FOR_RELEASE') {
          setDemoStationState('ELIGIBLE_FOR_RELEASE');
        }
        if (hs.controller?.servo_tray?.commanded_state) {
          setDemoServoTrayState(hs.controller.servo_tray.commanded_state === 'OPEN' ? 'OPEN' : 'CLOSED');
        }
        if (hs.controller?.servo_gate?.commanded_state) {
          setDemoServoGateState(hs.controller.servo_gate.commanded_state === 'OPEN' ? 'OPEN' : 'CLOSED');
        }
        if (hs.latest_model_result) {
          setDemoLatestModelResult(hs.latest_model_result);
          setDemoActiveWindowId(hs.latest_model_result.window_id || null);
          setDemoDataAgeSec(hs.latest_model_result.data_age_sec ?? 0);
          setDemoDataSource(hs.latest_model_result.data_source || 'SYNTHETIC');
        }
        if (hs.latest_policy_decision) {
          setDemoLatestPolicyDecision(hs.latest_policy_decision);
        }
        if (hs.latest_camera_inspection) {
          setDemoLatestCameraInspection(hs.latest_camera_inspection);
        }
        if (hs.camera) {
          setDemoCameraStatus(hs.camera);
        }
      })
      .catch(() => {});

    fetch('/api/camera/status?mode=demo')
      .then(r => (r.ok ? r.json() : null))
      .then(data => {
        if (data?.camera) {
          setDemoCameraStatus(data.camera);
          if (data.camera.latest_inspection_result) {
            setDemoLatestCameraInspection(data.camera.latest_inspection_result);
          }
        }
      })
      .catch(() => {});

    fetch('/api/collection/runs')
      .then(r => (r.ok ? r.json() : null))
      .then(data => {
        if (data && Array.isArray(data.runs)) {
          setCollectionRuns(data.runs);
        }
      })
      .catch(() => {});

    fetch('/api/station/policy')
      .then(r => (r.ok ? r.json() : null))
      .then(data => {
        const mode = data?.evaluation?.recommended_automation_mode;
        if (mode) setAutomationMode(mode);
      })
      .catch(() => {});
  }, [operatingMode]);

  useEffect(() => {
    if (operatingMode !== 'demo') return;
    if (demoEmergencyStopped) return;

    const interval = setInterval(() => {
      const now = Date.now();
      const noiseX = (Math.random() - 0.5) * 0.04;
      const noiseY = (Math.random() - 0.5) * 0.04;
      const noiseZ = (Math.random() - 0.5) * 0.05;

      const sample = handlingAiEngine.addSample(
        noiseX + demoCalibration.zeroOffsetX,
        noiseY + demoCalibration.zeroOffsetY,
        1.0 + noiseZ,
        now
      );

      setDemoTelemetrySamples(prev => [...prev.slice(-49), sample]);
      setDemoPacketAgeSec(0.4);
      setDemoIsStale(false);
    }, 400);

    return () => clearInterval(interval);
  }, [operatingMode, demoEmergencyStopped, demoCalibration]);

  // ---------------------------------------------------------------------------
  // LIVE MODE: Real API Polling (zero dummy/fallback data)
  // ---------------------------------------------------------------------------
  const fetchLiveAll = useCallback(async () => {
    if (operatingModeRef.current !== 'live') return;

    try {
      const [gwRes, stRes, compRes, handRes, inspRes, evtRes, altRes, woRes, camRes] = await Promise.all([
        fetch('/api/gateway/ble/telemetry/latest?mode=live').catch(() => null),
        fetch('/api/station/status?mode=live').catch(() => null),
        fetch('/api/components?mode=live').catch(() => null),
        fetch('/api/handling-events?mode=live').catch(() => null),
        fetch('/api/inspections?mode=live').catch(() => null),
        fetch('/api/events?mode=live').catch(() => null),
        fetch('/api/alerts?mode=live').catch(() => null),
        fetch('/api/work-orders?mode=live').catch(() => null),
        fetch('/api/camera/status?mode=live').catch(() => null),
      ]);

      if (operatingModeRef.current !== 'live') return;

      // 1. Live Gateway Telemetry
      let gatewayConfigured = Boolean(gatewayConfig.upstreamBaseUrl && gatewayConfig.upstreamBaseUrl.trim().length > 0);
      let gatewayConnected = false;
      let gatewayStatus: 'ONLINE' | 'WAITING FOR DATA' | 'OFFLINE' | 'NOT CONFIGURED' = gatewayConfigured ? 'OFFLINE' : 'NOT CONFIGURED';
      let gatewayMac: string | null = null;
      let deviceCount = 0;
      let kkmSensorCount = 0;
      let hasAccelStream = false;
      let lastReceivedAt: string | null = null;
      let gatewayError: string | null = null;
      let parsedLiveBeacons: LiveBeaconPacket[] = [];

      if (gwRes && gwRes.ok) {
        const gwJson = await gwRes.json();
        if (gwJson && gwJson.success && gwJson.gateway_connected !== false) {
          gatewayConnected = true;
          gatewayMac = gwJson.gateway_mac || null;
          lastReceivedAt = gwJson.received_at || null;
          parsedLiveBeacons = Array.isArray(gwJson.devices) ? gwJson.devices : [];
          deviceCount = gwJson.unique_devices_count ?? parsedLiveBeacons.length;
          kkmSensorCount = gwJson.kkm_sensor_count ?? parsedLiveBeacons.filter(d => d.is_kkm).length;
          hasAccelStream = Boolean(gwJson.has_accel_stream || parsedLiveBeacons.some(d => d.has_accel));
          gatewayStatus = gwJson.gateway_status || (parsedLiveBeacons.length > 0 ? 'ONLINE' : 'WAITING FOR DATA');

          setLiveBeacons(parsedLiveBeacons);
          if (lastReceivedAt) {
            const age = Math.max(0, (Date.now() - new Date(lastReceivedAt).getTime()) / 1000);
            setLivePacketAgeSec(Number.isFinite(age) ? Number(age.toFixed(1)) : 0);
            setLiveIsStale(age > (thresholds.stale_telemetry_threshold_sec || 5.0));
          } else {
            setLivePacketAgeSec(0);
            setLiveIsStale(true);
          }

          const accelDev = parsedLiveBeacons.find(
            d => d.has_accel && d.accel_x !== undefined && d.accel_y !== undefined && d.accel_z !== undefined
          );
          if (accelDev) {
<<<<<<< HEAD
            const numLastTime = accelDev.last_time != null ? Number(accelDev.last_time) : NaN;
            const rawTs = Number.isFinite(numLastTime) && numLastTime > 0
              ? (numLastTime < 1e12 ? numLastTime * 1000 : numLastTime)
              : lastReceivedAt
              ? new Date(lastReceivedAt).getTime()
              : NaN;
=======
            let rawTs = NaN;
            if (accelDev.last_time !== undefined && accelDev.last_time !== null && accelDev.last_time !== '') {
              const numTs = typeof accelDev.last_time === 'number' ? accelDev.last_time : Number(accelDev.last_time);
              if (Number.isFinite(numTs) && numTs > 0) {
                rawTs = numTs < 1e12 ? numTs * 1000 : numTs;
              } else if (typeof accelDev.last_time === 'string') {
                const parsedMs = new Date(accelDev.last_time).getTime();
                if (Number.isFinite(parsedMs) && parsedMs > 0) rawTs = parsedMs;
              }
            } else if (lastReceivedAt) {
              rawTs = new Date(lastReceivedAt).getTime();
            }
>>>>>>> 26e3122468d5f768239b216c5e327a589063da57
            if (Number.isFinite(rawTs) && rawTs > 0 && rawTs > lastLiveSampleTsRef.current) {
              lastLiveSampleTsRef.current = rawTs;
              const sample = liveHandlingEngineRef.current.addSample(
                Number(accelDev.accel_x),
                Number(accelDev.accel_y),
                Number(accelDev.accel_z),
                rawTs
              );
              setLiveTelemetrySamples(prev => [...prev.slice(-49), sample]);
            }
          }
        } else {
          if (gwJson?.gateway_status === 'NOT CONFIGURED') {
            gatewayConfigured = false;
            gatewayStatus = 'NOT CONFIGURED';
          }
          gatewayError = gwJson?.error || 'Live gateway returned unsuccessful status';
          setLiveBeacons([]);
        }
      } else {
        const errBody = gwRes ? await gwRes.json().catch(() => null) : null;
        if (errBody?.gateway_status === 'NOT CONFIGURED') {
          gatewayConfigured = false;
          gatewayStatus = 'NOT CONFIGURED';
        }
        gatewayError = errBody?.error || (gwRes ? `Gateway proxy HTTP ${gwRes.status}` : 'Live gateway API unreachable');
        setLiveBeacons([]);
      }

      // 2. Live Station & Hardware Controller Status
      let controllerConfigured = Boolean(gatewayConfig.esp32ControllerUrl && gatewayConfig.esp32ControllerUrl.trim().length > 0);
      let controllerConnected = false;
      let controllerStatus: 'ONLINE' | 'OFFLINE' | 'NOT CONFIGURED' = controllerConfigured ? 'OFFLINE' : 'NOT CONFIGURED';
      let databaseConnected = false;
      if (stRes && stRes.ok) {
        const stJson = await stRes.json();
        const st = stJson?.station;
        if (st) {
          databaseConnected = Boolean(st.database_connected);
          if (st.gateway_configured !== undefined) {
            gatewayConfigured = Boolean(st.gateway_configured);
          }
          if (st.gateway_status) {
            gatewayStatus = st.gateway_status;
          }
          controllerConfigured = Boolean(st.controller?.configured);
          controllerConnected = Boolean(st.controller?.connected);
          controllerStatus = st.controller?.status || (controllerConnected ? 'ONLINE' : controllerConfigured ? 'OFFLINE' : 'NOT CONFIGURED');
          if (!gatewayConnected && st.gateway_connected) {
            gatewayConnected = true;
            gatewayMac = st.gateway_mac || gatewayMac;
          }
          if (!gatewayConnected && st.gateway_error) {
            gatewayError = gatewayError || st.gateway_error;
          }

          if (controllerConnected) {
            setLiveEsp32Controller({
              ...DISCONNECTED_LIVE_CONTROLLER,
              controllerId: st.controller.controller_id || 'ESP32-LIVE',
              firmwareVersion: st.controller.firmware_version || '--',
              ipAddress: st.controller.ip_address || '--',
              connected: true,
              lastHeartbeatMs: Date.now(),
              physicalEstopActive: Boolean(st.controller.physical_estop_active),
              activeFaultCode: null,
            });
            setLiveServoTrayState(st.controller.servo_tray?.commanded_state === 'OPEN' ? 'OPEN' : 'CLOSED');
            setLiveServoGateState(st.controller.servo_gate?.commanded_state === 'OPEN' ? 'OPEN' : 'CLOSED');
            setLiveTrayVerificationStatus(st.controller.servo_tray?.verification_status || 'VERIFIED');
            setLiveGateVerificationStatus(st.controller.servo_gate?.verification_status || 'VERIFIED');
            setLiveEmergencyStopped(Boolean(st.controller.physical_estop_active));
          } else {
            setLiveEsp32Controller(DISCONNECTED_LIVE_CONTROLLER);
            setLiveTrayVerificationStatus('UNVERIFIED');
            setLiveGateVerificationStatus('UNVERIFIED');
            setLiveEmergencyStopped(false);
          }

          setLiveStationState(
            (st.station_state as StationOperationalState) ||
              (controllerConnected
                ? (st.controller?.physical_estop_active ? 'E_STOP' : 'MONITORING')
                : !gatewayConfigured && !controllerConfigured
                ? 'NOT CONFIGURED'
                : gatewayConnected
                ? (deviceCount > 0 ? 'MONITORING' : 'WAITING FOR DATA')
                : 'OFFLINE')
          );
        }
      } else {
        setLiveEsp32Controller(DISCONNECTED_LIVE_CONTROLLER);
        setLiveStationState(
          !gatewayConfigured && !controllerConfigured
            ? 'NOT CONFIGURED'
            : gatewayConnected
            ? (deviceCount > 0 ? 'MONITORING' : 'WAITING FOR DATA')
            : 'OFFLINE'
        );
      }

      // 3. Real Cloud SQL Components
      if (compRes && compRes.ok) {
        const compJson = await compRes.json();
        const rows = Array.isArray(compJson?.data) ? compJson.data : [];
        const mapped: AerospaceComponent[] = rows.map((r: any) => ({
          id: r.id,
          name: r.name,
          partNumber: r.partNumber || r.part_number,
          serialNumber: r.serialNumber || r.serial_number,
          lotNumber: r.lotNumber || '',
          category: 'Propulsion & Turbomachinery',
          material: r.material || '',
          specifications:
            r.shockLimitG !== undefined || r.jerkLimitGs !== undefined
              ? `Shock Limit ${r.shockLimitG ?? '--'}G | Jerk Limit ${r.jerkLimitGs ?? '--'}G/s`
              : '',
          weightKg: r.weightKg ?? 0,
          status:
            r.status === 'QUARANTINED' || r.status === 'Quarantine'
              ? 'Quarantine'
              : r.status === 'Approved'
              ? 'Approved'
              : 'Available',
          lifecycleStage: 'Inspection',
          currentLocation: r.assignedBeaconMac ? `Beacon ${r.assignedBeaconMac}` : '--',
          assignedTechnician: r.assignedTechnician || '',
          bleBeaconMac: r.assignedBeaconMac || undefined,
          rfidTagEpc: r.rfidTag || undefined,
          chainOfCustody: [],
        }));
        setLiveComponents(mapped);
      } else {
        setLiveComponents([]);
      }

      // 4. Real Handling Events (Historical DB Records)
      if (handRes && handRes.ok) {
        const handJson = await handRes.json();
        const rows = Array.isArray(handJson?.events) ? handJson.events : [];
        const mapped: HandlingMonitorEvent[] = rows.map((r: any) => ({
          id: r.eventId || String(r.id),
          timestamp: r.timestamp || '',
          componentId: r.componentId || '--',
          partNumber: r.componentId || '--',
          beaconMac: r.beaconMac || '--',
          peakG: Number(r.peakG ?? 0),
          peakJerk: Number(r.peakJerk ?? 0),
          tiltChangeDeg: Number(r.peakTilt ?? 0),
          durationMs: 0,
          rmsVibration: 0,
          classification:
            r.riskLevel === 'CRITICAL'
              ? 'IMPACT'
              : r.riskLevel === 'ELEVATED'
              ? 'REPEATED_ROUGH_HANDLING'
              : 'NORMAL_HANDLING',
          riskLevel: r.riskLevel === 'CRITICAL' ? 'CRITICAL' : r.riskLevel === 'ELEVATED' ? 'MODERATE' : 'LOW',
          status: r.aiDisposition === 'QUARANTINE' ? 'QUARANTINED' : 'INSPECTED',
          verificationStatus: 'VERIFIED',
          aiExplanation: r.aiExplanation || undefined,
          dataSource: 'LIVE_DB',
        }));
        setLiveHandlingEvents(mapped);
      } else {
        setLiveHandlingEvents([]);
      }

      // 5. Real Inspection Reviews (Historical DB Records)
      if (inspRes && inspRes.ok) {
        const inspJson = await inspRes.json();
        const rows = Array.isArray(inspJson?.inspections) ? inspJson.inspections : [];
        const mapped: InspectionRecord[] = rows.map((r: any) => ({
          id: r.inspectionId || String(r.id),
          componentId: r.componentId || '--',
          partNumber: r.componentId || '--',
          serialNumber: r.as9100Code || '',
          type: 'Special Inspection',
          date: r.timestamp ? new Date(r.timestamp).toISOString().slice(0, 16).replace('T', ' ') : '',
          inspector: r.inspectorName || r.inspectorId || '--',
          aiResult: r.disposition === 'APPROVED' ? 'Normal' : r.disposition === 'QUARANTINE' ? 'Anomaly Detected' : 'Review Required',
          humanResult: r.disposition === 'APPROVED' ? 'Approved' : r.disposition === 'QUARANTINE' ? 'Quarantined' : 'Rework Required',
          status: 'Completed',
          imageUri: '',
          findings: [],
          notes: r.findings || '',
        }));
        setLiveInspections(mapped);
      } else {
        setLiveInspections([]);
      }

      // 6. Real Audit Logs
      if (evtRes && evtRes.ok) {
        const evtJson = await evtRes.json();
        const rows = Array.isArray(evtJson?.events) ? evtJson.events : [];
        const mapped: AuditLogEntry[] = rows.map((r: any) => ({
          id: String(r.id),
          timestamp: r.timestamp ? new Date(r.timestamp).toISOString().slice(0, 16).replace('T', ' ') : '',
          user: r.performedBy || '--',
          role: 'Administrator',
          userId: r.performedBy || '',
          userName: r.performedBy || '--',
          userRole: 'Administrator',
          action: r.action || 'EVENT',
          componentId: r.entityId || '--',
          partNumber: r.entityType || '--',
          details: r.details || '',
          hash: r.entityId || '',
        }));
        setLiveAuditLogs(mapped);
      } else {
        setLiveAuditLogs([]);
      }

      // 7. Live Hardware Alerts
      if (altRes && altRes.ok) {
        const altJson = await altRes.json();
        const rows = Array.isArray(altJson?.alerts) ? altJson.alerts : [];
        setLiveAlerts(rows);
      } else {
        setLiveAlerts([]);
      }

      // 8. Live Work Orders
      if (woRes && woRes.ok) {
        const woJson = await woRes.json();
        const rows = Array.isArray(woJson?.work_orders) ? woJson.work_orders : [];
        setLiveWorkOrders(rows);
      } else {
        setLiveWorkOrders([]);
      }

      // 9. Live Camera Status
      if (camRes && camRes.ok) {
        const camJson = await camRes.json();
        setLiveCameraStatus(camJson?.camera || null);
        setLiveLatestCameraInspection(camJson?.camera?.latest_inspection_result || null);
      } else {
        setLiveCameraStatus(null);
        setLiveLatestCameraInspection(null);
      }

      const isConnected = gatewayConnected || controllerConnected;
      setLiveConnectionDetails({
        isConnected,
        gatewayConfigured,
        gatewayConnected,
        gatewayStatus,
        controllerConfigured,
        controllerConnected,
        controllerStatus,
        databaseConnected,
        hasAccelStream,
        source: gatewayConnected ? 'Aperture Venture Studio BLE Gateway (GET)' : null,
        gatewayMac,
        deviceCount,
        kkmSensorCount,
        lastReceivedAt,
        error: isConnected ? null : (gatewayError || 'No live hardware or telemetry API connected.'),
      });
    } catch (err: any) {
      if (operatingModeRef.current !== 'live') return;
      const gatewayConfigured = Boolean(gatewayConfig.upstreamBaseUrl && gatewayConfig.upstreamBaseUrl.trim().length > 0);
      const controllerConfigured = Boolean(gatewayConfig.esp32ControllerUrl && gatewayConfig.esp32ControllerUrl.trim().length > 0);
      setLiveConnectionDetails({
        isConnected: false,
        gatewayConfigured,
        gatewayConnected: false,
        gatewayStatus: gatewayConfigured ? 'OFFLINE' : 'NOT CONFIGURED',
        controllerConfigured,
        controllerConnected: false,
        controllerStatus: controllerConfigured ? 'OFFLINE' : 'NOT CONFIGURED',
        databaseConnected: false,
        hasAccelStream: false,
        source: null,
        gatewayMac: null,
        deviceCount: 0,
        kkmSensorCount: 0,
        lastReceivedAt: null,
        error: err?.message || 'Failed to reach live backend APIs.',
      });
      setLiveBeacons([]);
      setLiveTelemetrySamples([]);
      setLiveCameraStatus(null);
      setLiveLatestCameraInspection(null);
      setLiveStationState(!gatewayConfigured && !controllerConfigured ? 'NOT CONFIGURED' : 'OFFLINE');
    }
  }, [thresholds.stale_telemetry_threshold_sec, gatewayConfig.upstreamBaseUrl, gatewayConfig.esp32ControllerUrl]);

  useEffect(() => {
    if (operatingMode !== 'live') return;
    setLiveTelemetrySamples([]);
    liveHandlingEngineRef.current.clearBuffer();
    lastLiveSampleTsRef.current = 0;
    fetchLiveAll();
    const intervalMs = Math.max(1000, gatewayConfig.pollingIntervalMs || 2500);
    const interval = setInterval(fetchLiveAll, intervalMs);
    return () => clearInterval(interval);
  }, [operatingMode, fetchLiveAll, gatewayConfig.pollingIntervalMs]);

  const setOperatingMode = (mode: 'demo' | 'live') => {
    setOperatingModeState(mode);
    operatingModeRef.current = mode;
    if (mode === 'live') {
      liveHandlingEngineRef.current.clearBuffer();
      lastLiveSampleTsRef.current = 0;
      setLiveTelemetrySamples([]);
      setLiveBeacons([]);
      setLiveHandlingEvents([]);
      setLiveInspections([]);
      setLiveAuditLogs([]);
      setLiveLatestModelResult(null);
      setLiveLatestPolicyDecision(null);
      setLiveActiveWindowId(null);
      setLiveDataAgeSec(0);
      setLiveCameraStatus(null);
      setLiveLatestCameraInspection(null);
      setLiveQuarantineLatched(false);
      setLiveQuarantineReason(null);
      setLiveQuarantineEventId(null);
      setLiveWorkOrders([]);
      setLiveQuarantineRecords([]);
      setLiveAlerts([]);
    }
    fetch('/api/hardware/mode', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mode }),
    }).catch(() => {});
  };

  // ---------------------------------------------------------------------------
  // ACTUATOR & SAFETY ACTIONS (strictly mode-aware, explicit set-state + command_id + expiry)
  // ---------------------------------------------------------------------------
  const makeCommandMeta = () => ({
    command_id: `CMD-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`,
    issued_at_utc: new Date().toISOString(),
    expires_at: new Date(Date.now() + 10000).toISOString(),
  });

  const actuateServoTray = async (open: boolean) => {
    const action = open ? 'OPEN_INSPECTION_TRAY' : 'CLOSE_INSPECTION_TRAY';
    const meta = makeCommandMeta();
    if (operatingMode === 'live') {
      if (!liveEsp32Controller.connected) return;
      setLiveTrayVerificationStatus('ACCEPTED');
      try {
        const res = await fetch('/api/station/controller/command?mode=live', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action,
            target: 'TRAY',
            target_state: open ? 'OPEN' : 'CLOSED',
            operator_id: currentUserRole,
            mode: 'live',
            ...meta,
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || data?.success === false) {
          setLiveTrayVerificationStatus('FAULT');
          setLastCommandFeedback(data?.error || `Tray command rejected (HTTP ${res.status})`);
          return;
        }
        setLiveServoTrayState(open ? 'OPEN' : 'CLOSED');
        setLiveTrayVerificationStatus(data?.verification_status || 'COMPLETE');
        setLastCommandFeedback(`${action}: ${data?.command_status || 'COMPLETE'} (${meta.command_id})`);
      } catch (err: any) {
        setLiveTrayVerificationStatus('TIMEOUT');
        setLastCommandFeedback(err?.message || 'Tray command error');
      }
      return;
    }

    setDemoTrayVerificationStatus('ACCEPTED');
    try {
      const res = await fetch('/api/station/controller/command?mode=demo', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action,
          target: 'TRAY',
          target_state: open ? 'OPEN' : 'CLOSED',
          operator_id: currentUserRole,
          mode: 'demo',
          ...meta,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data?.success === false) {
        setDemoTrayVerificationStatus('FAULT');
        setLastCommandFeedback(data?.error || `Tray command ${data?.command_status || 'REJECTED'}`);
        return;
      }
      setDemoServoTrayState(open ? 'OPEN' : 'CLOSED');
      setDemoTrayVerificationStatus(data?.verification_status || 'VERIFIED');
      setLastCommandFeedback(`${action}: ${data?.command_status || 'COMPLETE'} (${meta.command_id})`);
      logAuditEvent('ACTUATOR_VERIFIED_BY_SWITCH', 'SERVO_1_TRAY', 'ME-8108', `${action} ${open ? 'OPEN' : 'CLOSED'} (${meta.command_id}) verified by limit switch contact.`);
    } catch {
      setDemoTrayVerificationStatus('TIMEOUT');
    }
  };

  const actuateServoGate = async (open: boolean) => {
    const target_state = open ? 'OPEN' : 'CLOSED';
    const meta = makeCommandMeta();
    if (operatingMode === 'live') {
      if (!liveEsp32Controller.connected || (liveQuarantineLatched && open) || (liveEmergencyStopped && open)) return;
      setLiveGateVerificationStatus('ACCEPTED');
      try {
        const res = await fetch('/api/station/controller/command?mode=live', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'SET_RELEASE_GATE',
            target: 'GATE',
            target_state,
            operator_id: currentUserRole,
            mode: 'live',
            ...meta,
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || data?.success === false) {
          setLiveGateVerificationStatus('FAULT');
          setLastCommandFeedback(data?.error || `Gate command rejected (HTTP ${res.status})`);
          return;
        }
        setLiveServoGateState(target_state);
        setLiveGateVerificationStatus(data?.verification_status || 'COMPLETE');
        setLastCommandFeedback(`SET_RELEASE_GATE(${target_state}): ${data?.command_status || 'COMPLETE'} (${meta.command_id})`);
      } catch {
        setLiveGateVerificationStatus('TIMEOUT');
      }
      return;
    }

    if ((demoQuarantineLatched && open) || (demoEmergencyStopped && open)) {
      setLastCommandFeedback('Gate command blocked: inspection/review latch or E-Stop active.');
      return;
    }
    setDemoGateVerificationStatus('ACCEPTED');
    try {
      const res = await fetch('/api/station/controller/command?mode=demo', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'SET_RELEASE_GATE',
          target: 'GATE',
          target_state,
          operator_id: currentUserRole,
          mode: 'demo',
          ...meta,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data?.success === false) {
        setDemoGateVerificationStatus('FAULT');
        setLastCommandFeedback(data?.error || `Gate command ${data?.command_status || 'REJECTED'}`);
        return;
      }
      setDemoServoGateState(target_state);
      setDemoGateVerificationStatus(data?.verification_status || 'VERIFIED');
      setLastCommandFeedback(`SET_RELEASE_GATE(${target_state}): ${data?.command_status || 'COMPLETE'} (${meta.command_id})`);
      logAuditEvent('ACTUATOR_VERIFIED_BY_SWITCH', 'SERVO_2_GATE', 'ME-8108', `SET_RELEASE_GATE ${target_state} (${meta.command_id}) verified by limit switch contact.`);
    } catch {
      setDemoGateVerificationStatus('TIMEOUT');
    }
  };

  const clearQuarantineByInspector = async (
    inspectorName: string,
    badgeNumber: string,
    disposition: string,
    reasonNotes: string
  ): Promise<boolean> => {
    if (currentUserRole !== 'Quality Inspector' && currentUserRole !== 'Administrator') {
      return false;
    }

    if (operatingMode === 'live') {
      setLiveQuarantineLatched(false);
      setLiveQuarantineReason(null);
      setLiveStationState(liveConnectionDetails.isConnected ? 'MONITORING' : 'FAULT');
      return true;
    }

    try {
      const res = await fetch('/api/station/quarantine/clear', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ inspector_name: inspectorName, badge_number: badgeNumber, disposition, reason_notes: reasonNotes }),
      });
      const data = await res.json().catch(() => ({}));

      setDemoQuarantineLatched(false);
      setDemoQuarantineReason(null);
      setDemoQuarantineEventId(null);
      setDemoStationState('READY');
      setDemoServoTrayState('CLOSED');
      setDemoServoGateState('CLOSED');
      setDemoTrayVerificationStatus('VERIFIED');
      setDemoLatestPolicyDecision({
        decision: 'AWAITING_CLASSIFICATION',
        requires_inspection: false,
        latch_state: 'NONE',
        tray_action: 'CLOSE_INSPECTION_TRAY',
        release_gate_action: 'CLOSED_BLOCKED',
        policy_step: 'e',
        reason: `Latch cleared by ${inspectorName}; new handling session ${data?.new_session_id || 'started'}.`,
      });
      setLastCommandFeedback(`Latch cleared — new handling session ${data?.new_session_id || ''}`);

      const targetPart = demoComponents[0];
      logAuditEvent(
        'INSPECTION_LATCH_CLEARED',
        targetPart?.id || 'COMP-TB88-001',
        targetPart?.partNumber || 'TB-8840-HP',
        `Latch cleared by ${inspectorName} (${badgeNumber}). Disposition: ${disposition}. New session started. Notes: ${reasonNotes}`
      );

      setDemoQuarantineRecords(prev =>
        prev.map(q => ({
          ...q,
          status: disposition === 'RELEASE_AUTHORIZED' ? 'Released' : 'Closed',
          resolutionDate: new Date().toISOString().slice(0, 16),
          resolvedBy: inspectorName,
          resolutionNotes: reasonNotes,
        }))
      );
      return true;
    } catch {
      return false;
    }
  };

  const requestComponentRelease = async (): Promise<{ success: boolean; error?: string }> => {
    const meta = makeCommandMeta();
    if (operatingMode === 'live') {
      if (!liveEsp32Controller.connected) {
        return { success: false, error: 'Release blocked: Controller heartbeat stale or offline (>5.0s limit) in Live Mode.' };
      }
      if (liveQuarantineLatched) {
        return { success: false, error: `Release blocked: Station latch active (${liveQuarantineReason}).` };
      }
      if (liveEmergencyStopped) {
        return { success: false, error: 'Release blocked: Physical Emergency Stop is active.' };
      }
      try {
        const res = await fetch('/api/station/release/request?mode=live', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ operator_id: currentUserRole, command_id: meta.command_id, mode: 'live' }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || data?.success === false) {
          return { success: false, error: data?.error || 'Release blocked by backend policy.' };
        }
        setLiveServoGateState('OPEN');
        setLiveGateVerificationStatus(data?.verification_status || 'COMPLETE');
        return { success: true };
      } catch (err: any) {
        return { success: false, error: err?.message || 'Release request failed.' };
      }
    }

    if (demoQuarantineLatched) {
      return { success: false, error: `Release blocked: Inspection latch active (${demoQuarantineReason}). Requires Quality Inspector sign-off.` };
    }
    if (demoEmergencyStopped) {
      return { success: false, error: 'Release blocked: Physical Emergency Stop is active.' };
    }
    if (demoIsStale) {
      return { success: false, error: 'Release blocked: Telemetry is STALE (>5.0s limit). Verify gateway.' };
    }

    try {
      const res = await fetch('/api/station/release/request?mode=demo', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ operator_id: currentUserRole, command_id: meta.command_id, mode: 'demo' }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data?.success === false) {
        setLastCommandFeedback(data?.error || 'Release blocked by station policy.');
        return { success: false, error: data?.error || 'Release blocked by station policy.' };
      }
      setDemoServoGateState('OPEN');
      setDemoGateVerificationStatus(data?.verification_status || 'VERIFIED');
      setDemoStationState('READY');
      setLastCommandFeedback(`Release gate opened (${meta.command_id})`);
      const targetPart = demoComponents[0];
      logAuditEvent(
        'OPERATOR_RELEASE_EXECUTED',
        targetPart?.id || 'COMP-TB88-001',
        targetPart?.partNumber || 'TB-8840-HP',
        `Explicit operator release executed (${meta.command_id}). Release gate opened.`
      );
      return { success: true };
    } catch (err: any) {
      return { success: false, error: err?.message || 'Release request error.' };
    }
  };

  const triggerEmergencyStop = () => {
    if (operatingMode === 'live') {
      if (!liveEsp32Controller.connected) return;
      setLiveEmergencyStopped(true);
      setLiveStationState('E_STOP');
      fetch('/api/station/estop/physical?mode=live', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pressed: true, mode: 'live' }),
      }).catch(() => {});
      return;
    }

    setDemoEmergencyStopped(true);
    setDemoStationState('E_STOP');
    setDemoServoGateState('CLOSED');
    setDemoServoTrayState('OPEN');
    setDemoGateVerificationStatus('VERIFIED');
    setDemoTrayVerificationStatus('VERIFIED');

    fetch('/api/station/estop/physical?mode=demo', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pressed: true, mode: 'demo' }),
    }).catch(() => {});

    const newAlert: SystemAlert = {
      id: `ALT-ESTOP-${Date.now().toString().slice(-4)}`,
      timestamp: new Date().toISOString().slice(0, 16),
      severity: 'Critical',
      type: 'Physical E-Stop Triggered',
      componentId: 'STATION_RIG',
      message: 'Physical Emergency Stop button pushed. Servos locked to safe state.',
      acknowledged: false,
      recommendedAction: 'Clear physical obstruction and press hardware reset button.',
    };
    setDemoAlerts(prev => [newAlert, ...prev]);
    logAuditEvent('EMERGENCY_STOP_TRIGGERED', 'STATION_RIG', 'D2-HARDWARE', 'Latching physical E-Stop actuated. Safety interlock engaged.');
  };

  const resetStationSafety = async () => {
    if (operatingMode === 'live') {
      if (!liveEsp32Controller.connected) return;
      setLiveEmergencyStopped(false);
      setLiveStationState(liveConnectionDetails.isConnected ? 'MONITORING' : 'FAULT');
      await fetch('/api/station/controller/command?mode=live', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'RESET', operator_id: currentUserRole, mode: 'live' }),
      }).catch(() => {});
      return;
    }

    setDemoEmergencyStopped(false);
    setDemoStationState(demoQuarantineLatched ? 'QUARANTINED' : 'READY');
    setDemoServoGateState('CLOSED');
    setDemoServoTrayState(demoQuarantineLatched ? 'OPEN' : 'CLOSED');

    await fetch('/api/station/controller/command?mode=demo', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'RESET', operator_id: currentUserRole, mode: 'demo' }),
    }).catch(() => {});

    logAuditEvent('STATION_SAFETY_RESET', 'STATION_RIG', 'D2-HARDWARE', 'Manual reset executed. Station cleared for monitoring.');
  };

  // 400 Hz Event-Window Submission & Replay Runner (D2 Spec)
  const submitEventWindow = async (payload: EventWindowIngestPayload): Promise<EventWindowIngestResponse | null> => {
    try {
      const resp = await handlingAiEngine.submitEventWindow(payload);
      const isReplay = String(resp.model_result?.data_source || payload.data_source || '').toUpperCase() === 'REPLAY';

      const newEvt: HandlingMonitorEvent = {
        id: resp.event_id,
        timestamp: new Date().toISOString(),
        componentId: resp.component_id,
        partNumber: demoComponents[0]?.partNumber || 'TB-8840-HP',
        beaconMac: 'C3:44:88:A1:01:92',
        peakG: Number(resp.features?.peak_accel_g ?? 1.0),
        peakJerk: Number(resp.features?.jerk_estimate_g_s ?? 0.0),
        tiltChangeDeg: Number(resp.features?.orientation_change_deg ?? 0.0),
        durationMs: Math.round(Number(resp.features?.pulse_duration_sec ?? 0) * 1000),
        rmsVibration: Number(resp.features?.rms_accel_g ?? 0.0),
        classification: resp.classification,
        riskLevel:
          resp.decision === 'INSPECTION_REQUIRED'
            ? 'CRITICAL'
            : resp.decision === 'REVIEW_REQUIRED'
            ? 'MODERATE'
            : 'LOW',
        status: resp.quarantine_latched ? 'QUARANTINED' : 'INSPECTED',
        verificationStatus: resp.tray_action === 'OPEN_INSPECTION_TRAY' ? 'VERIFIED' : 'COMPLETE',
        aiExplanation: resp.explanation,
        score: resp.score,
        uncalibrated: true,
        modelVersion: resp.model_result?.model_version,
        modelStatus: resp.model_result?.model_status,
        dataSource: resp.model_result?.data_source,
        windowId: resp.window_id,
        dataAgeSec: resp.model_result?.data_age_sec ?? 0,
        decision: resp.decision,
        latencyMs: resp.latency_ms,
        replay: isReplay,
        commands: resp.commands,
        frames: resp.frames,
        cameraResult: resp.camera_result,
        cameraConfidence: resp.camera_confidence,
        finalDisposition: resp.final_disposition,
        latencies: resp.latencies,
        ruleResult: resp.rule_result,
      };

      if (operatingMode === 'demo') {
        setDemoLatestModelResult(resp.model_result);
        setDemoLatestPolicyDecision(resp.policy_decision);
        setDemoActiveWindowId(resp.window_id);
        setDemoDataAgeSec(resp.model_result?.data_age_sec ?? 0);
        setDemoDataSource(resp.model_result?.data_source || 'SYNTHETIC');
        setDemoHandlingEvents(prev => [newEvt, ...prev.filter(e => e.id !== newEvt.id)]);

        if (resp.quarantine_latched) {
          setDemoQuarantineLatched(true);
          setDemoQuarantineReason(resp.explanation);
          setDemoQuarantineEventId(resp.event_id);
          setDemoStationState((resp.decision as StationOperationalState) || 'INSPECTION_REQUIRED');
          setDemoServoGateState('CLOSED');
          if (resp.tray_action === 'OPEN_INSPECTION_TRAY') {
            setDemoServoTrayState('OPEN');
            setDemoTrayVerificationStatus('VERIFIED');
          }
          setDemoGateVerificationStatus('VERIFIED');
        } else if (resp.decision === 'ELIGIBLE_FOR_RELEASE') {
          setDemoStationState('ELIGIBLE_FOR_RELEASE');
          // Gate opens only on verified release checks or operator request
          setDemoServoGateState('CLOSED');
        }

        if (resp.decision === 'INSPECTION_REQUIRED') {
          const newAlert: SystemAlert = {
            id: `ALT-WIN-${Date.now().toString().slice(-4)}`,
            timestamp: new Date().toISOString(),
            severity: 'Critical',
            type: 'Unusual Handling Detected',
            componentId: resp.component_id,
            message: 'Unusual handling detected — inspection required.',
            acknowledged: false,
            recommendedAction: `Window ${resp.window_id} latched INSPECTION_REQUIRED. Tray verified open for inspection.`,
          };
          setDemoAlerts(prev => [newAlert, ...prev]);
        }

        logAuditEvent(
          'EVENT_WINDOW_CLASSIFIED',
          resp.component_id,
          demoComponents[0]?.partNumber || 'TB-8840-HP',
          `Window ${resp.window_id} (${resp.model_result?.data_source}) -> Model: ${resp.classification} (uncalibrated score=${resp.score ?? 'null'}), Policy: ${resp.decision}, Latency: ${resp.latency_ms}ms.`
        );
      } else {
        setLiveLatestModelResult(resp.model_result);
        setLiveLatestPolicyDecision(resp.policy_decision);
        setLiveActiveWindowId(resp.window_id);
        setLiveDataAgeSec(resp.model_result?.data_age_sec ?? 0);
        setLiveHandlingEvents(prev => [newEvt, ...prev.filter(e => e.id !== newEvt.id)]);
      }

      return resp;
    } catch (err: any) {
      setLastCommandFeedback(err?.message || 'Event window ingest failed.');
      return null;
    }
  };

  // Part C1-C5 Camera Service & Automatic Inspection
  const refreshCameraStatus = useCallback(async () => {
    try {
      const mode = operatingModeRef.current;
      const res = await fetch(`/api/camera/status?mode=${mode}`);
      const data = await res.json();
      if (data?.camera) {
        if (mode === 'live') {
          setLiveCameraStatus(data.camera);
          setLiveLatestCameraInspection(data.camera.latest_inspection_result || null);
        } else {
          setDemoCameraStatus(data.camera);
          if (data.camera.latest_inspection_result) {
            setDemoLatestCameraInspection(data.camera.latest_inspection_result);
          }
        }
      }
    } catch {
      // ignore camera status error
    }
  }, []);

  const configureCamera = async (cfg: {
    source?: string;
    usb_device_index?: number;
    stream_url?: string;
    simulated_scenario?: string;
    camera_online?: boolean;
  }) => {
    try {
      const mode = operatingModeRef.current;
      if (mode === 'live' && String(cfg.source || '').toUpperCase() === 'SIMULATED') {
        setLastCommandFeedback('Simulated camera source is disabled in Live Mode.');
        return;
      }
      const res = await fetch(`/api/camera/config?mode=${mode}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...cfg, mode }),
      });
      const data = await res.json();
      if (data?.camera) {
        if (mode === 'live') {
          setLiveCameraStatus(data.camera);
        } else {
          setDemoCameraStatus(data.camera);
        }
        setLastCommandFeedback(`Camera configured: ${data.camera.source} (${data.camera.source_type})`);
      } else if (data?.error) {
        setLastCommandFeedback(data.error);
      }
    } catch (err: any) {
      setLastCommandFeedback(err?.message || 'Failed to configure camera');
    }
  };

  const captureCameraReference = async () => {
    try {
      const mode = operatingModeRef.current;
      const activeComp = selectedComponentForInspection || (mode === 'live' ? liveComponents[0] : demoComponents[0]);
      if (mode === 'live' && !activeComp) {
        setLastCommandFeedback('No live component registered to capture camera reference.');
        return;
      }
      const compId = activeComp?.id || 'COMP-TB88-001';
      const res = await fetch(`/api/camera/reference?mode=${mode}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ component_id: compId, mode }),
      });
      const data = await res.json();
      if (data?.status === 'SUCCESS') {
        setLastCommandFeedback(`Reference frame captured (SHA-256: ${String(data.reference_frame?.sha256 || '').slice(0, 12)}...)`);
        await refreshCameraStatus();
      } else {
        setLastCommandFeedback(data?.error || 'Failed to capture reference frame.');
      }
    } catch (err: any) {
      setLastCommandFeedback(err?.message || 'Camera reference capture failed.');
    }
  };

  const runCameraInspection = async (opts?: {
    event_id?: string;
    operator_confirmed?: boolean;
    scenario_override?: string;
  }): Promise<CameraInspectionResult | null> => {
    try {
      const mode = operatingModeRef.current;
      const activeComp = selectedComponentForInspection || (mode === 'live' ? liveComponents[0] : demoComponents[0]);
      if (mode === 'live' && !activeComp) {
        setLastCommandFeedback('No live component registered for camera inspection.');
        return null;
      }
      const res = await fetch(`/api/camera/inspect?mode=${mode}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          event_id: opts?.event_id || quarantineEventId || activeWindowId || undefined,
          component_id: activeComp?.id || 'COMP-TB88-001',
          interval_sec: 0.25,
          operator_confirmed: Boolean(opts?.operator_confirmed),
          scenario_override: mode === 'live' ? undefined : opts?.scenario_override,
          mode,
        }),
      });
      const data = await res.json();
      if (!res.ok || data?.status === 'ERROR') {
        setLastCommandFeedback(data?.error || 'Camera inspection unavailable.');
        return null;
      }
      const result: CameraInspectionResult = data;
      if (mode === 'live') {
        setLiveLatestCameraInspection(result);
      } else {
        setDemoLatestCameraInspection(result);
      }
      if (result.auto_released) {
        if (operatingMode === 'demo') {
          setDemoQuarantineLatched(false);
          setDemoQuarantineReason(null);
          setDemoServoTrayState('CLOSED');
          setDemoServoGateState('OPEN');
          setDemoStationState('READY');
        }
        setLastCommandFeedback(
          result.auto_release_log_message || 'AUTO-RELEASE AFTER CAMERA PASS, demonstration only, not an airworthiness decision'
        );
        logAuditEvent(
          'AUTO_RELEASE_AFTER_CAMERA_PASS',
          result.component_id || activeComp?.id || '',
          activeComp?.partNumber || '',
          result.auto_release_log_message || 'AUTO-RELEASE AFTER CAMERA PASS, demonstration only, not an airworthiness decision'
        );
      } else {
        setLastCommandFeedback(
          result.exception_raised || (result.blocking_reasons && result.blocking_reasons[0]) || 'Camera inspection held component.'
        );
        logAuditEvent(
          'CAMERA_INSPECTION_HOLD',
          result.component_id || activeComp?.id || '',
          activeComp?.partNumber || '',
          `Camera decision=${result.decision} (quality=${result.image_quality}, conf=${result.confidence}). Held in quarantine.`
        );
      }
      await refreshCameraStatus();
      return result;
    } catch (err: any) {
      setLastCommandFeedback(err?.message || 'Camera inspection failed.');
      return null;
    }
  };

  // Part A4: Collection Mode & Retrain
  const recordCollectionWindow = async (
    prompt: CollectionPrompt,
    metadata?: {
      operator?: string;
      orientation?: string;
      session?: string;
      hardware_revision?: string;
      mounting?: string;
    }
  ): Promise<{ success: boolean; run?: any; error?: string }> => {
    if (operatingModeRef.current === 'live') {
      return { success: false, error: 'Synthetic collection recording is disabled in Live Mode.' };
    }
    try {
      const nowMs = Date.now();
      const samples = Array.from({ length: 800 }, (_, i) => {
        let x = 0.01;
        let y = 0.01;
        let z = 1.0;
        if (prompt === 'padded jolt' && i >= 200 && i <= 216) {
          const decay = Math.exp(-0.18 * (i - 200));
          z = 1.0 + 2.2 * decay;
          x = 0.35 * decay;
        } else if (prompt === 'rough handling' && (i === 210 || i === 290 || i === 370 || i === 450)) {
          z = 2.05;
          x = 0.55;
        }
        return {
          seq: i,
          timestamp: nowMs - (800 - i) * 2.5,
          x: Number(x.toFixed(4)),
          y: Number(y.toFixed(4)),
          z: Number(z.toFixed(4)),
          clipped: false,
        };
      });

      const res = await fetch('/api/collection/record', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt,
          operator: metadata?.operator || currentUserRole,
          orientation: metadata?.orientation || '0-deg-nominal',
          session: metadata?.session || `COL-SESS-${new Date().toISOString().slice(0, 10)}`,
          hardware_revision: metadata?.hardware_revision || 'D2-REV2',
          mounting: metadata?.mounting || 'foam-lined-case',
          sample_rate_hz: 400,
          accel_range_g: 16.0,
          unit: 'g',
          data_source: 'SIMULATED_COLLECTION',
          samples,
        }),
      });
      const data = await res.json();
      if (!res.ok || data?.status === 'ERROR') {
        return { success: false, error: data?.error || 'Failed to record collection run.' };
      }
      const listRes = await fetch('/api/collection/runs');
      const listJson = await listRes.json().catch(() => null);
      if (listJson && Array.isArray(listJson.runs)) {
        setCollectionRuns(listJson.runs);
      }
      setLastCommandFeedback(`Recorded 400 Hz collection run ${data.run_id} (${data.label})`);
      return { success: true, run: data };
    } catch (err: any) {
      return { success: false, error: err?.message || 'Collection record error.' };
    }
  };

  const retrainFromCollections = async () => {
    try {
      const res = await fetch('/api/collection/retrain', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
      const data = await res.json();
      if (data?.recommended_automation_mode) {
        setAutomationMode(data.recommended_automation_mode);
      }
      setLastCommandFeedback(
        data?.status === 'SUCCESS'
          ? `Retrained model ${data.model_version} (mode=${data.recommended_automation_mode})`
          : `Retrain evaluated: ${data.recommended_automation_mode || data.status} (${data.warning || data.error || ''})`
      );
      return data;
    } catch (err: any) {
      setLastCommandFeedback(err?.message || 'Retrain failed.');
      return { status: 'ERROR', error: err?.message };
    }
  };

  // Part D3 & D4: Scripted Cycles & Fault Injection (Demo Mode only)
  const runScriptedCycle = async (cycles: 1 | 10): Promise<ScriptedCycleReport | null> => {
    if (operatingModeRef.current === 'live') {
      setLastCommandFeedback('Scripted simulation cycles are disabled in Live Mode.');
      return null;
    }
    try {
      const res = await fetch('/api/station/scripted-cycle?mode=demo', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ cycles, interval_sec: 0.0, mode: 'demo' }),
      });
      const data: ScriptedCycleReport = await res.json();
      setScriptedCycleReport(data);
      setLastCommandFeedback(
        `Scripted Cycle Suite: ${data.passed_cycles}/${data.total_cycles} passed (${data.total_duration_ms}ms)`
      );
      await refreshCameraStatus();
      return data;
    } catch (err: any) {
      setLastCommandFeedback(err?.message || 'Scripted cycle run failed.');
      return null;
    }
  };

  const runFaultInjection = async (faultId?: string): Promise<FaultInjectionReport | null> => {
    if (operatingModeRef.current === 'live') {
      setLastCommandFeedback('Fault-injection simulation suite is disabled in Live Mode.');
      return null;
    }
    try {
      const res = await fetch('/api/station/fault-injection/run?mode=demo', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(faultId ? { fault_id: faultId, mode: 'demo' } : { mode: 'demo' }),
      });
      const data: FaultInjectionReport = await res.json();
      setFaultInjectionReport(data);
      setLastCommandFeedback(
        `Fault Injection Suite: ${data.passed_count}/${data.total_faults} checks passed (${data.total_duration_ms}ms)`
      );
      return data;
    } catch (err: any) {
      setLastCommandFeedback(err?.message || 'Fault injection run failed.');
      return null;
    }
  };

  const runReplayWindow = async (windowIdOrItem: string | ReplayWindowItem): Promise<EventWindowIngestResponse | null> => {
    if (operatingMode !== 'demo') return null;
    const item =
      typeof windowIdOrItem === 'string'
        ? replayWindows.find(
            (w) =>
              w.window_id === windowIdOrItem ||
              w.event_id === windowIdOrItem ||
              w.sequence_id === windowIdOrItem
          )
        : windowIdOrItem;
    if (!item) return null;

    setIsReplayActive(true);
    setActiveReplayMeta(item);

    let samplesToSubmit = item.samples && item.samples.length > 0 ? item.samples : [];
    if (samplesToSubmit.length === 0) {
      const label = String(item.true_label || item.label || 'NORMAL_HANDLING').toUpperCase();
      const peakTarget = item.features && item.features.length > 0 ? Math.max(1.0, item.features[0]) : label === 'IMPACT' ? 3.8 : label === 'REPEATED_ROUGH_HANDLING' ? 2.4 : 1.05;
      const nowMs = Date.now();
      samplesToSubmit = Array.from({ length: 800 }, (_, i) => {
        let x = 0.01;
        let y = 0.01;
        let z = 1.0;
        if (label === 'IMPACT' && i >= 200 && i <= 216) {
          const decay = Math.exp(-0.18 * (i - 200));
          z = 1.0 + (peakTarget - 1.0) * decay;
          x = 0.25 * decay;
        } else if (label === 'REPEATED_ROUGH_HANDLING' && (i === 210 || i === 270 || i === 330 || i === 390 || i === 450)) {
          z = peakTarget;
          x = 0.65;
          y = 0.45;
        }
        return {
          seq: i + 1,
          timestamp: new Date(nowMs - (800 - i) * 2.5).toISOString(),
          x: Number(x.toFixed(4)),
          y: Number(y.toFixed(4)),
          z: Number(z.toFixed(4)),
          clipped: false,
        };
      });
    }

    // Visualize sample trace on telemetry chart
    const visualSamples: AccelSample[] = samplesToSubmit.slice(0, 60).map((s, idx) => {
      const mag = Math.sqrt(s.x * s.x + s.y * s.y + s.z * s.z);
      return {
        x: s.x,
        y: s.y,
        z: s.z,
        totalG: Number(mag.toFixed(3)),
        jerk: idx === 0 ? 0 : Number((Math.abs(mag - 1.0) * 10).toFixed(2)),
        pitch: 0,
        roll: 0,
        timestamp: Date.now() - (60 - idx) * 3,
        isClipped: Boolean(s.clipped || Math.abs(s.x) >= 15.9 || Math.abs(s.y) >= 15.9 || Math.abs(s.z) >= 15.9),
      };
    });
    if (visualSamples.length > 0) {
      setDemoTelemetrySamples(visualSamples);
    }

    const baseId = item.event_id || item.window_id || item.sequence_id || 'REPLAY';
    const uniqueSuffix = Date.now().toString(36).toUpperCase();
    return submitEventWindow({
      component_id: item.component_id || 'COMP-TB88-001',
      session_id: item.session_id || 'REPLAY-SESS',
      event_id: `${baseId}-${uniqueSuffix}`,
      window_id: item.window_id || baseId,
      sample_rate_hz: item.sample_rate_hz || 400,
      accel_range_g: item.accel_range_g || 16,
      unit: 'g',
      data_source: 'REPLAY',
      sequence_numbers: item.sequence_numbers,
      timestamps: item.timestamps,
      clipping_flags: item.clipping_flags,
      samples: samplesToSubmit,
    });
  };

  // Simulation triggers — strictly Demo Mode only (400 Hz complete synthetic window submission)
  const simulateHandlingShock = (severity: 'routine' | 'moderate' | 'critical') => {
    if (operatingMode !== 'demo') return;

    setIsReplayActive(false);
    setActiveReplayMeta(null);

    const sampleCount = 800;
    const peak = severity === 'critical' ? 2.95 : severity === 'moderate' ? 2.15 : 1.06;
    const nowMs = Date.now();
    const samples: Array<{ seq: number; timestamp: string; x: number; y: number; z: number; clipped: boolean }> = [];
    const previewChart: AccelSample[] = [];

    for (let i = 0; i < sampleCount; i++) {
      let x = (Math.random() - 0.5) * 0.04;
      let y = (Math.random() - 0.5) * 0.04;
      let z = 1.0 + (Math.random() - 0.5) * 0.04;
      if (severity === 'critical' && i >= 210 && i <= 225) {
        x = peak * 0.65;
        y = peak * 0.45;
        z = peak * 0.60;
      } else if (severity === 'moderate' && (i === 210 || i === 250 || i === 290 || i === 330 || i === 370)) {
        x = 1.35;
        y = 1.05;
        z = 1.55;
      }
      const ts = new Date(nowMs - (sampleCount - i) * 2.5).toISOString();
      samples.push({ seq: i + 1, timestamp: ts, x: Number(x.toFixed(4)), y: Number(y.toFixed(4)), z: Number(z.toFixed(4)), clipped: false });
      if (i % 16 === 0 || (i >= 208 && i <= 230)) {
        const totalG = Math.sqrt(x * x + y * y + z * z);
        previewChart.push({
          x,
          y,
          z,
          totalG: Number(totalG.toFixed(3)),
          jerk: i >= 210 && i <= 225 ? 15.4 : 1.2,
          pitch: 0,
          roll: 0,
          timestamp: nowMs - (sampleCount - i) * 2.5,
        });
      }
    }
    setDemoTelemetrySamples(previewChart.slice(-50));

    const activePart = demoComponents[0];
    const eventId = `EVT-SIM-${Date.now().toString(36).toUpperCase()}`;
    const windowId = `WIN-SYN-${Date.now().toString(36).toUpperCase()}`;

    void submitEventWindow({
      component_id: activePart?.id || 'COMP-TB88-001',
      session_id: 'DEMO-SYNTHETIC-SESSION',
      event_id: eventId,
      window_id: windowId,
      sample_rate_hz: 400,
      accel_range_g: 16,
      unit: 'g',
      data_source: 'SYNTHETIC',
      samples,
    });
  };

  const simulateStaleTelemetry = (enableStale: boolean) => {
    if (operatingMode !== 'demo') return;
    setDemoIsStale(enableStale);
    if (enableStale) {
      setDemoPacketAgeSec(6.5);
      setDemoStationState('FAULT');
      setDemoServoGateState('CLOSED');
      setDemoGateVerificationStatus('VERIFIED');
      const newAlert: SystemAlert = {
        id: `ALT-STALE-${Date.now().toString().slice(-4)}`,
        timestamp: new Date().toISOString().slice(0, 16),
        severity: 'WARNING',
        type: 'Stale Telemetry Warning',
        componentId: 'BEACON_C344',
        message: 'No packet received from KKM S5 beacon for > 5.0 seconds. Release gate blocked.',
        acknowledged: false,
        recommendedAction: 'Check beacon battery and gateway line-of-sight.',
      };
      setDemoAlerts(prev => [newAlert, ...prev]);
    } else {
      setDemoPacketAgeSec(0.4);
      setDemoStationState(demoQuarantineLatched ? 'INSPECTION_REQUIRED' : 'READY');
    }
  };

  // Beacon mapping (Demo Mode local state / Live Mode persisted via PostgreSQL API)
  const assignBeaconMapping = async (mac: string, componentId: string, name: string, partNumber: string): Promise<boolean> => {
    if (operatingMode === 'live') {
      try {
        await fetch(`/api/components/${encodeURIComponent(componentId)}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ assignedBeaconMac: mac }),
        });
        await fetch('/api/station/beacons/assign?mode=live', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ beacon_mac: mac, component_id: componentId, component_name: name, part_number: partNumber }),
        }).catch(() => {});
        setDemoComponents(prev => prev); // no-op
        await fetchLiveAll();
        logAuditEvent('BEACON_MAPPING_ASSIGNED', componentId, partNumber, `Live beacon MAC ${mac} mapped to ${componentId} (${name}).`);
        return true;
      } catch {
        return false;
      }
    }
    try {
      const res = await fetch('/api/station/beacons/assign', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ beacon_mac: mac, component_id: componentId, component_name: name, part_number: partNumber }),
      });
      const data = await res.json();
      if (!res.ok || data.status === 'ERROR') {
        return false;
      }

      setDemoBeaconMappings(prev => [
        ...prev.filter(m => m.beaconMac !== mac),
        {
          beaconMac: mac,
          enabled: true,
          componentId,
          componentName: name,
          partNumber,
          material: 'Instrumented Dummy Case',
          spec: 'D2 Handling Rig Mapped Beacon',
          batteryPercent: 94,
          rssi: -65,
          lastSeenMs: Date.now(),
          packetAgeSec: 0.4,
          isStale: false,
          sampleRateHz: 2.5,
          lowRateWarning: 'short impact peaks may be missed; inspection-grade decision unavailable',
        },
      ]);

      setDemoComponents(prev =>
        prev.map(c => (c.id === componentId ? { ...c, bleBeaconMac: mac } : c))
      );

      logAuditEvent('BEACON_MAPPING_ASSIGNED', componentId, partNumber, `Beacon MAC ${mac} mapped to ${componentId} (${name}).`);
      return true;
    } catch {
      return false;
    }
  };

  const unassignBeaconMapping = async (mac: string): Promise<boolean> => {
    if (operatingMode !== 'demo') return false;
    try {
      const res = await fetch('/api/station/beacons/unassign', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ beacon_mac: mac }),
      });
      if (!res.ok) return false;
      setDemoBeaconMappings(prev => prev.filter(m => m.beaconMac !== mac));
      logAuditEvent('BEACON_MAPPING_UNASSIGNED', 'N/A', 'N/A', `Beacon MAC ${mac} unassigned.`);
      return true;
    } catch {
      return false;
    }
  };

  const calibrateStationBaseline = (tareZ: number, offsetX: number, offsetY: number) => {
    const nextCal: CalibrationBaseline = {
      baselineZGravity: parseFloat(tareZ.toFixed(3)),
      zeroOffsetX: parseFloat(offsetX.toFixed(3)),
      zeroOffsetY: parseFloat(offsetY.toFixed(3)),
      calibratedAt: new Date().toISOString().slice(0, 16),
      calibratedBy: currentUserRole,
      tareComplete: true,
    };
    if (operatingModeRef.current === 'live') {
      setLiveCalibration(nextCal);
    } else {
      setDemoCalibration(nextCal);
    }
    logAuditEvent(
      'STATION_ORIENTATION_CALIBRATED',
      'STATION_RIG',
      'D2-PAD',
      `Resting gravity zero offset calibrated: Z=${tareZ.toFixed(3)}G, X_offset=${offsetX.toFixed(3)}G, Y_offset=${offsetY.toFixed(3)}G.`
    );
  };

  const updateThresholds = (newThresholds: Record<string, number>, changeReason: string, rawThresholdObj?: any) => {
    setThresholds(newThresholds);
    const summary = Object.entries(newThresholds).map(([k, v]) => `${k}=${v}`).join(', ');
    const entry = {
      timestamp: new Date().toISOString().slice(0, 16),
      changedBy: currentUserRole,
      updatedBy: currentUserRole,
      changes: `${changeReason} (${summary})`,
      changeReason,
      thresholds: rawThresholdObj || {
        shockThresholdG: newThresholds.shock_threshold_g ?? newThresholds.impact_shock_threshold_g ?? 1.8,
        criticalThresholdG: newThresholds.critical_threshold_g ?? newThresholds.critical_impact_threshold_g ?? 2.5,
        jerkThresholdGS: newThresholds.jerk_threshold_g_s ?? newThresholds.jerk_threshold_g_per_sec ?? 12.0,
        tiltCriticalDeg: newThresholds.tilt_critical_deg ?? 45.0,
        staleTimeoutSec: newThresholds.stale_threshold_sec ?? newThresholds.stale_telemetry_threshold_sec ?? 5.0,
      },
    };
    if (operatingModeRef.current === 'live') {
      setLiveThresholdHistory(prev => [entry, ...prev]);
    } else {
      setDemoThresholdHistory(prev => [entry, ...prev]);
    }
    logAuditEvent('POLICY_THRESHOLDS_UPDATED', 'POLICY_CONFIG', 'D2-POLICY', `Thresholds updated by ${currentUserRole}: ${changeReason}`);
  };

  // Active mode-scoped views of arrays/state
  const components = operatingMode === 'demo' ? demoComponents : liveComponents;
  const workOrders = operatingMode === 'demo' ? demoWorkOrders : liveWorkOrders;
  const quarantineRecords = operatingMode === 'demo' ? demoQuarantineRecords : liveQuarantineRecords;
  const alerts = operatingMode === 'demo' ? demoAlerts : liveAlerts;
  const auditLogs = operatingMode === 'demo' ? demoAuditLogs : liveAuditLogs;
  const inspections = operatingMode === 'demo' ? demoInspections : liveInspections;
  const telemetrySamples = operatingMode === 'demo' ? demoTelemetrySamples : liveTelemetrySamples;
  const handlingEvents = operatingMode === 'demo' ? demoHandlingEvents : liveHandlingEvents;
  const beaconMappings = operatingMode === 'demo' ? demoBeaconMappings : [];
  const cameraStatus = operatingMode === 'demo' ? demoCameraStatus : liveCameraStatus;
  const latestCameraInspection = operatingMode === 'demo' ? demoLatestCameraInspection : liveLatestCameraInspection;
  const calibration = operatingMode === 'demo' ? demoCalibration : liveCalibration;
  const thresholdHistory = operatingMode === 'demo' ? demoThresholdHistory : liveThresholdHistory;

  const stationState = operatingMode === 'demo' ? demoStationState : liveStationState;
  const esp32Controller = operatingMode === 'demo' ? demoEsp32Controller : liveEsp32Controller;
  const packetAgeSec = operatingMode === 'demo' ? demoPacketAgeSec : livePacketAgeSec;
  const isStale = operatingMode === 'demo' ? demoIsStale : liveIsStale;
  const sampleRateHz = operatingMode === 'demo' ? 2.5 : (liveConnectionDetails.hasAccelStream && liveTelemetrySamples.length > 0 ? 2.5 : 0);
  const quarantineLatched = operatingMode === 'demo' ? demoQuarantineLatched : liveQuarantineLatched;
  const quarantineReason = operatingMode === 'demo' ? demoQuarantineReason : liveQuarantineReason;
  const quarantineEventId = operatingMode === 'demo' ? demoQuarantineEventId : liveQuarantineEventId;
  const emergencyStopped = operatingMode === 'demo' ? demoEmergencyStopped : liveEmergencyStopped;
  const servoTrayState = operatingMode === 'demo' ? demoServoTrayState : liveServoTrayState;
  const servoGateState = operatingMode === 'demo' ? demoServoGateState : liveServoGateState;
  const trayVerificationStatus = operatingMode === 'demo' ? demoTrayVerificationStatus : liveTrayVerificationStatus;
  const gateVerificationStatus = operatingMode === 'demo' ? demoGateVerificationStatus : liveGateVerificationStatus;
  const latestModelResult = operatingMode === 'demo' ? demoLatestModelResult : liveLatestModelResult;
  const latestPolicyDecision = operatingMode === 'demo' ? demoLatestPolicyDecision : liveLatestPolicyDecision;
  const activeWindowId = operatingMode === 'demo' ? demoActiveWindowId : liveActiveWindowId;
  const dataAgeSec = operatingMode === 'demo' ? demoDataAgeSec : liveDataAgeSec;
  const dataSource = operatingMode === 'demo' ? (isReplayActive ? 'REPLAY' : demoDataSource) : 'LIVE';

  // Derived Pipeline Status per mode
  const stationPipeline: StationHardwarePipeline =
    operatingMode === 'demo'
      ? {
          beaconLink: { id: 'beacon', name: 'KKM S5 Beacon (Sim)', hardwareModel: 'KKM S5 BLE (~2.5 Hz)', status: demoIsStale ? 'WARNING' : 'HEALTHY', detail: demoIsStale ? `Simulated packet age ${demoPacketAgeSec.toFixed(1)}s` : 'Synthetic ~2.5 Hz stream', lastSeen: 'Just now' },
          gatewayLink: { id: 'gateway', name: 'BLE Gateway (Sim)', hardwareModel: 'GAO 217030 (Simulated)', status: 'HEALTHY', detail: 'Simulated rig ingestion', lastSeen: 'Just now' },
          backendLink: { id: 'backend', name: 'Rules Engine', hardwareModel: 'Deterministic Physics', status: 'HEALTHY', detail: 'Active (<10ms)', lastSeen: 'Just now' },
          controllerLink: { id: 'controller', name: 'Station Controller (Sim)', hardwareModel: 'ESP32-WROOM-32 (Sim)', status: 'HEALTHY', detail: 'Simulated watchdog active', lastSeen: 'Just now' },
          servoLink: { id: 'servos', name: 'Servo Actuators (Sim)', hardwareModel: '2x MG996R Servos', status: 'HEALTHY', detail: 'Simulated travel OK', lastSeen: 'Just now' },
          switchLink: { id: 'switches', name: 'Limit Switches (Sim)', hardwareModel: '2x ME-8108 (NC)', status: 'HEALTHY', detail: 'Simulated contacts verified', lastSeen: 'Just now' },
        }
      : {
          beaconLink: {
            id: 'beacon',
            name: 'BLE Beacons',
            hardwareModel: 'Live BLE Advertisements',
            status: !liveConnectionDetails.gatewayConfigured
              ? 'OFFLINE'
              : !liveConnectionDetails.gatewayConnected
              ? 'OFFLINE'
              : liveConnectionDetails.hasAccelStream
              ? 'HEALTHY'
              : 'WARNING',
            detail: !liveConnectionDetails.gatewayConfigured
              ? 'NOT CONFIGURED'
              : !liveConnectionDetails.gatewayConnected
              ? 'OFFLINE'
              : liveConnectionDetails.deviceCount === 0
              ? 'WAITING FOR DATA'
              : liveConnectionDetails.hasAccelStream
              ? `${liveConnectionDetails.kkmSensorCount} KKM accelerometer beacon(s) active`
              : `${liveConnectionDetails.deviceCount} BLE beacon(s) seen (no accel frames)`,
            lastSeen: liveConnectionDetails.lastReceivedAt || '--',
          },
          gatewayLink: {
            id: 'gateway',
            name: 'BLE Gateway',
            hardwareModel: liveConnectionDetails.gatewayMac ? `MAC ${liveConnectionDetails.gatewayMac}` : 'GAO 217030 BLE Gateway',
            status: liveConnectionDetails.gatewayStatus === 'ONLINE' ? 'HEALTHY' : liveConnectionDetails.gatewayStatus === 'WAITING FOR DATA' ? 'WARNING' : 'OFFLINE',
            detail:
              liveConnectionDetails.gatewayStatus === 'NOT CONFIGURED'
                ? 'NOT CONFIGURED'
                : liveConnectionDetails.gatewayStatus === 'WAITING FOR DATA'
                ? 'WAITING FOR DATA'
                : liveConnectionDetails.gatewayConnected
                ? 'ONLINE'
                : (liveConnectionDetails.error || 'OFFLINE'),
            lastSeen: liveConnectionDetails.lastReceivedAt || '--',
          },
          backendLink: {
            id: 'backend',
            name: 'PostgreSQL Database',
            hardwareModel: 'PostgreSQL 16 + Rules Engine',
            status: liveConnectionDetails.databaseConnected ? 'HEALTHY' : 'OFFLINE',
            detail: liveConnectionDetails.databaseConnected ? 'ONLINE' : 'OFFLINE',
            lastSeen: liveConnectionDetails.lastReceivedAt || '--',
          },
          controllerLink: {
            id: 'controller',
            name: 'Station Controller',
            hardwareModel: 'Physical ESP32-WROOM-32',
            status: liveConnectionDetails.controllerConnected ? 'HEALTHY' : 'OFFLINE',
            detail: liveConnectionDetails.controllerStatus,
            lastSeen: liveConnectionDetails.controllerConnected ? (liveConnectionDetails.lastReceivedAt || 'ONLINE') : '--',
          },
          servoLink: {
            id: 'servos',
            name: 'Servo Actuators',
            hardwareModel: '2x MG996R Servos',
            status: liveConnectionDetails.controllerConnected ? 'HEALTHY' : 'OFFLINE',
            detail: liveConnectionDetails.controllerConnected ? 'ONLINE' : liveConnectionDetails.controllerStatus,
            lastSeen: liveConnectionDetails.controllerConnected ? 'ONLINE' : '--',
          },
          switchLink: {
            id: 'switches',
            name: 'Limit Switches',
            hardwareModel: '2x ME-8108 (NC)',
            status: liveConnectionDetails.controllerConnected ? 'HEALTHY' : 'OFFLINE',
            detail: liveConnectionDetails.controllerConnected ? 'ONLINE' : liveConnectionDetails.controllerStatus,
            lastSeen: liveConnectionDetails.controllerConnected ? 'ONLINE' : '--',
          },
        };

  const hardwareStatus: HardwareConnectionStatus = {
    edgeGatewayConnected: operatingMode === 'demo' ? true : liveConnectionDetails.gatewayConnected,
    edgeGatewayUrl: operatingMode === 'demo' ? 'Simulated Rig' : `${gatewayConfig.upstreamBaseUrl.replace(/\/$/, '')}/latest`,
    esp32ControllerConnected: esp32Controller.connected,
    esp32ControllerUrl: gatewayConfig.esp32ControllerUrl || esp32Controller.ipAddress,
  };

  // Component CRUD helpers (strictly isolated by mode)
  const getComponentById = (id: string) => components.find(c => c.id === id);

  const updateComponentStatus = (id: string, status: AerospaceComponent['status'], note?: string) => {
    if (operatingMode === 'live') {
      fetch(`/api/components/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status }),
      }).then(() => fetchLiveAll()).catch(() => {});
      return;
    }

    setDemoComponents(prev =>
      prev.map(c => {
        if (c.id !== id) return c;
        return {
          ...c,
          status,
          chainOfCustody: [
            {
              timestamp: new Date().toLocaleString(),
              location: 'Demo Inspection Station',
              action: `Status changed to ${status}`,
              user: currentUserRole,
              role: currentUserRole,
              notes: note || `Component status updated to ${status}`,
            },
            ...(c.chainOfCustody || []),
          ],
        };
      })
    );
  };

  const addComponent = (comp: Partial<AerospaceComponent>) => {
    if (operatingMode === 'live') {
      fetch('/api/components', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: comp.id,
          name: comp.name,
          partNumber: comp.partNumber,
          serialNumber: comp.serialNumber,
          material: comp.material,
          status: comp.status || 'IN_SERVICE',
          assignedBeaconMac: comp.bleBeaconMac,
          rfidTag: comp.rfidTagEpc,
        }),
      })
        .then(() => fetchLiveAll())
        .catch(() => {});
      return;
    }

    const newComp: AerospaceComponent = {
      id: comp.id || `COMP-D2-${Date.now().toString().slice(-4)}`,
      name: comp.name || 'Aerospace Component',
      partNumber: comp.partNumber || 'PN-D2-001',
      serialNumber: comp.serialNumber || `SN-${Date.now().toString().slice(-6)}`,
      lotNumber: comp.lotNumber || 'LOT-2026-D2',
      category: comp.category || 'Propulsion & Turbomachinery',
      material: comp.material || 'Titanium Ti-6Al-4V Grade 5',
      specifications: comp.specifications || 'D2 Handling Rig Profile',
      weightKg: comp.weightKg || 1.85,
      status: comp.status || 'Available',
      lifecycleStage: comp.lifecycleStage || 'Inspection',
      currentLocation: comp.currentLocation || 'Demo Pad Bay 1',
      assignedTechnician: 'Sarah Jenkins',
      bleBeaconMac: comp.bleBeaconMac || 'C3:44:88:A1:01:92',
      handlingSensitivity: 'Flight Critical / Shock Monitored',
      chainOfCustody: [
        {
          timestamp: new Date().toLocaleString(),
          location: 'Demo Inspection Station',
          action: 'Component registered (Demo Mode)',
          user: currentUserRole,
          role: currentUserRole,
          notes: 'Registered in Demo Mode registry.',
        },
      ],
    };
    setDemoComponents(prev => [newComp, ...prev]);
    logAuditEvent('COMPONENT_REGISTERED', newComp.id, newComp.partNumber, 'New component registered (Demo Mode).');
  };

  const addInspectionRecord = (record: InspectionRecord) => {
    if (operatingMode === 'live') {
      fetch('/api/inspections', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          component_id: record.componentId,
          disposition: record.humanResult === 'Approved' ? 'APPROVED' : record.humanResult.toUpperCase(),
          inspector_name: record.inspector,
          findings: record.notes || `AI Result: ${record.aiResult}`,
        }),
      })
        .then(() => fetchLiveAll())
        .catch(() => {});
      return;
    }

    setDemoInspections(prev => [record, ...prev]);
    logAuditEvent(
      'AI_ADVISORY_INSPECTION_RECORDED',
      record.componentId,
      record.partNumber,
      `Inspection findings: ${record.findings.length}. Result: ${record.humanResult}.`
    );
  };

  const dispositionQuarantineRecord = (
    id: string,
    disposition: 'RELEASE_AUTHORIZED' | 'REWORK_REQUIRED' | 'SCRAP_AUTHORIZED' | 'REINSPECT',
    notes: string
  ): boolean => {
    if (currentUserRole !== 'Quality Inspector' && currentUserRole !== 'Administrator') {
      return false;
    }

    if (operatingMode === 'live') {
      setLiveQuarantineRecords(prev =>
        prev.map(q => (q.id === id ? { ...q, status: disposition === 'RELEASE_AUTHORIZED' ? 'Released' : 'Closed', resolutionDate: new Date().toISOString().slice(0, 16), resolvedBy: currentUserRole, resolutionNotes: notes } : q))
      );
      return true;
    }

    setDemoQuarantineRecords(prev =>
      prev.map(q => {
        if (q.id !== id) return q;
        return {
          ...q,
          status: disposition === 'RELEASE_AUTHORIZED' ? 'Released' : disposition === 'REWORK_REQUIRED' ? 'Rework In Progress' : 'Closed',
          resolutionDate: new Date().toISOString().slice(0, 16),
          resolvedBy: currentUserRole,
          resolutionNotes: notes,
        };
      })
    );

    const record = demoQuarantineRecords.find(q => q.id === id);
    if (record) {
      const nextCompStatus = disposition === 'RELEASE_AUTHORIZED' ? 'Available' : disposition === 'REWORK_REQUIRED' ? 'Rework' : 'Quarantine';
      updateComponentStatus(record.componentId, nextCompStatus, `Quarantine resolved: ${disposition}. Notes: ${notes}`);
      logAuditEvent('HUMAN_DISPOSITION_EXECUTED', record.componentId, record.partNumber, `Disposition: ${disposition} signed off by ${currentUserRole}. Notes: ${notes}`);
      if (disposition === 'RELEASE_AUTHORIZED') {
        setDemoQuarantineLatched(false);
        setDemoQuarantineReason(null);
      }
    }
    return true;
  };

  const editComponent = async (id: string, updates: Partial<AerospaceComponent>): Promise<boolean> => {
    if (operatingMode === 'live') {
      try {
        const res = await fetch(`/api/components/${encodeURIComponent(id)}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: updates.name,
            partNumber: updates.partNumber,
            serialNumber: updates.serialNumber,
            material: updates.material || updates.materialAlloy,
            status: updates.status,
            assignedBeaconMac: updates.bleBeaconMac,
            rfidTag: updates.rfidTagEpc,
          }),
        });
        await fetchLiveAll();
        logAuditEvent('COMPONENT_UPDATED', id, updates.partNumber || 'N/A', `Component ${id} updated in Live registry.`);
        return res.ok;
      } catch {
        return false;
      }
    }

    setDemoComponents(prev =>
      prev.map(c => (c.id === id ? { ...c, ...updates } : c))
    );
    logAuditEvent('COMPONENT_UPDATED', id, updates.partNumber || 'N/A', `Component ${id} updated by ${currentUserRole}.`);
    return true;
  };

  const addWorkOrder = (wo: Partial<WorkOrder>) => {
    const isLive = operatingModeRef.current === 'live';
    const newWo: WorkOrder = {
      id: `WO-${Date.now().toString().slice(-4)}`,
      componentId: wo.componentId || components[0]?.id || (isLive ? '' : 'UNASSIGNED'),
      partNumber: wo.partNumber || components[0]?.partNumber || (isLive ? '' : 'N/A'),
      title: wo.title || (isLive ? 'Inspection Task' : 'Handling Breach Inspection'),
      workType: wo.workType || (wo.title as any) || (isLive ? 'Inspection' : 'Pre-flight NDT Inspection'),
      type: wo.type || 'Inspection',
      priority: wo.priority || 'MEDIUM',
      status: wo.status || 'Open',
      assignedTo: wo.assignedTo || wo.assignedEngineer || (isLive ? '' : 'Sarah Jenkins'),
      assignedEngineer: wo.assignedEngineer || wo.assignedTo || (isLive ? '' : 'Sarah Jenkins'),
      assignedArea: wo.assignedArea || gatewayConfig.stationId || 'D2-STATION-01',
      inspectionRequirement: wo.inspectionRequirement || '',
      createdDate: new Date().toISOString().slice(0, 10),
      dueDate: wo.dueDate || (isLive ? '' : new Date(Date.now() + 86400000 * 2).toISOString().slice(0, 10)),
      description: wo.description || '',
      notes: wo.notes || wo.description || '',
    };
    if (isLive) {
      fetch('/api/work-orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newWo),
      })
        .then(() => fetchLiveAll())
        .catch(() => {});
    } else {
      setDemoWorkOrders(prev => [newWo, ...prev]);
    }
    logAuditEvent('WORK_ORDER_ISSUED', newWo.componentId, newWo.partNumber, `Work order ${newWo.id} issued: ${newWo.title}`);
  };

  const updateWorkOrderStatus = async (id: string, status: WorkOrder['status'], notes?: string) => {
    if (operatingMode === 'live') {
      await fetch(`/api/work-orders/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status, ...(notes !== undefined ? { notes } : {}) }),
      }).catch(() => {});
      await fetchLiveAll();
    } else {
      setDemoWorkOrders(prev =>
        prev.map(w => (w.id === id ? { ...w, status, ...(notes !== undefined ? { notes } : {}) } : w))
      );
    }
    logAuditEvent('WORK_ORDER_STATUS_UPDATED', id, 'WORK-ORDER', `Work order ${id} status updated to ${status}.`);
  };

  const editWorkOrder = async (id: string, updates: Partial<WorkOrder>) => {
    if (operatingMode === 'live') {
      await fetch(`/api/work-orders/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updates),
      }).catch(() => {});
      await fetchLiveAll();
    } else {
      setDemoWorkOrders(prev => prev.map(w => (w.id === id ? { ...w, ...updates } : w)));
    }
    logAuditEvent('WORK_ORDER_UPDATED', id, updates.partNumber || 'WORK-ORDER', `Work order ${id} details updated.`);
  };

  const acknowledgeAlert = (id: string) => {
    const updater = (prev: SystemAlert[]) => prev.map(a => (a.id === id ? { ...a, acknowledged: true, acknowledgedBy: currentUserRole } : a));
    if (operatingMode === 'live') {
      setLiveAlerts(updater);
      fetch(`/api/alerts/${encodeURIComponent(id)}/acknowledge`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ user: currentUserRole }),
      }).catch(() => {});
    } else {
      setDemoAlerts(updater);
      logAuditEvent('ALERT_ACKNOWLEDGED', id, 'ALERT', `Alert ${id} acknowledged by ${currentUserRole}.`);
    }
  };

  const resolveAlert = async (id: string, notes?: string) => {
    if (operatingMode === 'live') {
      setLiveAlerts(prev => prev.filter(a => a.id !== id));
      await fetch(`/api/alerts/${encodeURIComponent(id)}/resolve`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ user: currentUserRole, notes: notes || '' }),
      }).catch(() => {});
      await fetchLiveAll();
    } else {
      setDemoAlerts(prev => prev.filter(a => a.id !== id));
      logAuditEvent('ALERT_RESOLVED', id, 'ALERT', `Alert ${id} resolved by ${currentUserRole}. ${notes || ''}`);
    }
  };

  const dismissAlert = (id: string) => {
    const updater = (prev: SystemAlert[]) => prev.filter(a => a.id !== id);
    if (operatingMode === 'live') {
      setLiveAlerts(updater);
      fetch(`/api/alerts/${encodeURIComponent(id)}/resolve`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ user: currentUserRole, notes: 'Dismissed from header popover' }),
      }).catch(() => {});
    } else {
      setDemoAlerts(updater);
    }
  };

  const submitHumanInspectionReview = async (input: {
    componentId: string;
    eventId?: string;
    decision: 'APPROVED' | 'FURTHER_INSPECTION' | 'HOLD';
    notes: string;
    inspectorName?: string;
  }): Promise<{ success: boolean; error?: string }> => {
    const isLive = operatingModeRef.current === 'live';
    const comp = getComponentById(input.componentId);
    const partNumber = comp?.partNumber || (isLive ? '' : 'TB-8840-HP');
    const serialNumber = comp?.serialNumber || (isLive ? '' : 'SN-D2-001');
    const inspector = input.inspectorName?.trim() || currentUserRole;
    const isAuthorized = currentUserRole === 'Quality Inspector' || currentUserRole === 'Administrator';

    if (input.decision === 'APPROVED' && !isAuthorized) {
      return { success: false, error: 'Only Quality Inspector or Administrator roles can approve inspection release.' };
    }
    if (isLive && !input.componentId?.trim()) {
      return { success: false, error: 'A registered component must be selected in Live Mode.' };
    }

    const mappedDisposition =
      input.decision === 'APPROVED'
        ? 'APPROVED'
        : input.decision === 'FURTHER_INSPECTION'
        ? 'REINSPECT'
        : 'QUARANTINE';

    const newRecord: InspectionRecord = {
      id: `INSP-${Date.now().toString(36).toUpperCase()}`,
      componentId: input.componentId,
      partNumber,
      serialNumber,
      type: 'Special Inspection',
      date: new Date().toISOString().slice(0, 16).replace('T', ' '),
      aiResult:
        latestModelResult?.classification === 'NORMAL_HANDLING'
          ? 'Normal'
          : latestModelResult?.classification === 'IMPACT'
          ? 'Anomaly Detected'
          : 'Review Required',
      humanResult:
        input.decision === 'APPROVED'
          ? 'Approved'
          : input.decision === 'FURTHER_INSPECTION'
          ? 'Rework Required'
          : 'Quarantined',
      inspector,
      status:
        input.decision === 'APPROVED'
          ? 'Completed'
          : input.decision === 'FURTHER_INSPECTION'
          ? 'Pending Review'
          : 'Quarantined',
      imageUri:
        cameraStatus?.latest_preview_frame?.image_data_url ||
        latestCameraInspection?.frames?.[0]?.image_data_url ||
        comp?.imageUri ||
        '',
      workOrderId: input.eventId || activeWindowId || undefined,
      findings: [],
      notes: input.notes || `Human inspection disposition: ${input.decision}.`,
    };

    try {
      const resp = await fetch(`/api/inspections/disposition?mode=${isLive ? 'live' : 'demo'}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          inspection_id: newRecord.id,
          component_id: input.componentId,
          disposition: mappedDisposition,
          inspector_name: inspector,
          findings: newRecord.notes,
          mode: isLive ? 'live' : 'demo',
        }),
      });
      if (isLive && !resp.ok) {
        const errData = await resp.json().catch(() => ({}));
        return { success: false, error: errData?.error || 'Failed to record live inspection review.' };
      }

      if (operatingMode === 'live') {
        await fetchLiveAll();
      } else {
        setDemoInspections(prev => [newRecord, ...prev]);
        const nextCompStatus: AerospaceComponent['status'] =
          input.decision === 'APPROVED'
            ? 'Approved'
            : input.decision === 'FURTHER_INSPECTION'
            ? 'In Inspection'
            : 'Quarantine';
        updateComponentStatus(input.componentId, nextCompStatus, newRecord.notes);

        if (input.decision === 'APPROVED' && quarantineLatched) {
          await clearQuarantineByInspector(
            inspector,
            'QA-D2-REVIEW',
            'RELEASE_AUTHORIZED',
            input.notes || 'Approved via AI Inspection workspace after visual & handling evidence review.'
          );
        } else if (input.decision === 'HOLD') {
          setDemoQuarantineLatched(true);
          setDemoQuarantineReason(input.notes || 'Held by quality reviewer after inspection.');
          setDemoStationState('INSPECTION_REQUIRED');
        }
      }

      logAuditEvent(
        'HUMAN_INSPECTION_REVIEWED',
        input.componentId,
        partNumber,
        `Reviewer ${inspector} recorded ${input.decision}. Notes: ${newRecord.notes}`
      );
      setLastCommandFeedback(`Inspection ${newRecord.id} recorded (${input.decision}).`);
      return { success: true };
    } catch (err: any) {
      return { success: false, error: err?.message || 'Failed to submit inspection review.' };
    }
  };

  const resetDemoData = () => {
    if (operatingMode !== 'demo') return;
    resetAllDemoData();
    setDemoComponents(SEED_COMPONENTS);
    setDemoInspections(SEED_INSPECTIONS);
    setDemoWorkOrders(SEED_WORK_ORDERS);
    setDemoQuarantineRecords(SEED_QUARANTINE_RECORDS);
    setDemoAlerts(SEED_ALERTS);
    setDemoAuditLogs(SEED_AUDIT_LOGS);
    setDemoHandlingEvents(INITIAL_DEMO_HANDLING_EVENTS);
    setDemoBeaconMappings(INITIAL_DEMO_BEACON_MAPPINGS);
    setDemoQuarantineLatched(false);
    setDemoQuarantineReason(null);
    setDemoEmergencyStopped(false);
    setDemoStationState('READY');
    setDemoServoTrayState('CLOSED');
    setDemoServoGateState('CLOSED');
    setDemoTrayVerificationStatus('VERIFIED');
    setDemoGateVerificationStatus('VERIFIED');
  };

  return (
    <AerospaceContext.Provider
      value={{
        activeTab,
        setActiveTab,
        currentUserRole,
        setCurrentUserRole,
        aiConfidenceThreshold,
        setAiConfidenceThreshold,
        theme,
        setTheme,
        stationId: gatewayConfig.stationId || 'D2-STATION-01',
        gatewayConfig,
        fetchGatewayConfig,
        updateGatewayConfig,
        operatingMode,
        setOperatingMode,
        isLiveConnected: liveConnectionDetails.isConnected,
        liveConnectionDetails,
        liveBeacons,
        retryLiveConnection: fetchLiveAll,
        stationState,
        stationPipeline,
        esp32Controller,
        packetAgeSec,
        isStale,
        sampleRateHz,
        quarantineLatched,
        quarantineReason,
        quarantineEventId,
        emergencyStopped,
        servoTrayState,
        servoGateState,
        trayVerificationStatus,
        gateVerificationStatus,
        latestModelResult,
        latestPolicyDecision,
        activeWindowId,
        dataAgeSec,
        dataSource,
        replayWindows,
        isReplayActive: operatingMode === 'demo' ? isReplayActive : false,
        activeReplayMeta: operatingMode === 'demo' ? activeReplayMeta : null,
        lastCommandFeedback,
        automationMode,
        cameraStatus,
        latestCameraInspection,
        refreshCameraStatus,
        configureCamera,
        captureCameraReference,
        runCameraInspection,
        collectionRuns,
        recordCollectionWindow,
        retrainFromCollections,
        scriptedCycleReport,
        runScriptedCycle,
        faultInjectionReport,
        runFaultInjection,
        clearQuarantineByInspector,
        requestComponentRelease,
        triggerEmergencyStop,
        resetStationSafety,
        actuateServoTray,
        actuateServoGate,
        submitEventWindow,
        runReplayWindow,
        simulateHandlingShock,
        simulateStaleTelemetry,
        beaconMappings,
        assignBeaconMapping,
        unassignBeaconMapping,
        calibration,
        calibrateStationBaseline,
        thresholds,
        updateThresholds,
        thresholdHistory,
        components,
        getComponentById,
        updateComponentStatus,
        editComponent,
        addComponent,
        inspections,
        addInspectionRecord,
        submitHumanInspectionReview,
        selectedComponentForInspection,
        setSelectedComponentForInspection,
        telemetrySamples,
        handlingEvents,
        quarantineRecords,
        dispositionQuarantineRecord,
        workOrders,
        addWorkOrder,
        updateWorkOrderStatus,
        editWorkOrder,
        alerts,
        acknowledgeAlert,
        resolveAlert,
        dismissAlert,
        auditLogs,
        logAuditEvent,
        resetDemoData,
        viewingComponentModal,
        setViewingComponentModal,
        viewingComplianceModal,
        setViewingComplianceModal,
        isNewScanModalOpen,
        setIsNewScanModalOpen,
        isAddComponentModalOpen,
        setIsAddComponentModalOpen,
        isAddWorkOrderModalOpen,
        setIsAddWorkOrderModalOpen,
        hardwareStatus,
        handlingMonitorEvents: handlingEvents,
        assignBeaconToComponent: (mac: string, componentId: string, name: string, partNumber: string) => {
          assignBeaconMapping(mac, componentId, name, partNumber);
          return { success: true };
        },
        unassignBeacon: (mac: string) => {
          unassignBeaconMapping(mac);
          return { success: true };
        },
        calibrationBaseline: {
          zeroOffsetG: calibration.zeroOffsetX || 0.0,
          restingMagnitudeG: operatingMode === 'demo' ? (calibration.baselineZGravity || 1.0) : calibration.baselineZGravity,
          pitchBaselineDeg: 0.0,
          rollBaselineDeg: 0.0,
          calibratedAt: calibration.calibratedAt || (operatingMode === 'demo' ? Date.now() : ''),
        },
        calibrateBaseline: () => {
          calibrateStationBaseline(1.0, 0.0, 0.0);
        },
        latestFeatures:
          operatingMode === 'demo'
            ? handlingAiEngine.extractFeatures()
            : liveTelemetrySamples.length > 0
            ? liveHandlingEngineRef.current.extractFeatures()
            : {
                peakG: 0,
                minG: 0,
                peakToPeakG: 0,
                peakJerk: 0,
                meanG: 0,
                rmsVibration: 0,
                impactDurationMs: 0,
                tiltChangeDeg: 0,
                shockIndex: 0,
                pulseDurationSec: 0,
                peakCount: 0,
              },
        policyThresholds: {
          shockThresholdG: thresholds['shock_threshold_g'] || 2.2,
          criticalThresholdG: thresholds['critical_threshold_g'] || 2.5,
          jerkThresholdGS: thresholds['jerk_threshold_g_s'] || 12.0,
          tiltCriticalDeg: thresholds['tilt_critical_deg'] || 45.0,
          staleTimeoutSec: thresholds['stale_threshold_sec'] || 5.0,
          actuatorTimeoutSec: 3.0,
          watchdogTimeoutMs: 2500,
        },
        updatePolicyThresholds: (newT: any, _updatedBy: string, reason: string) => {
          updateThresholds(
            {
              shock_threshold_g: newT.shockThresholdG,
              critical_threshold_g: newT.criticalThresholdG,
              jerk_threshold_g_s: newT.jerkThresholdGS,
              tilt_critical_deg: newT.tiltCriticalDeg,
              stale_threshold_sec: newT.staleTimeoutSec,
            },
            reason,
            newT
          );
        },
      }}
    >
      {children}
    </AerospaceContext.Provider>
  );
};

export const usePhysicalAi = () => {
  const ctx = useContext(AerospaceContext);
  if (!ctx) throw new Error('usePhysicalAi must be used within AerospaceProvider');
  return ctx;
};

export const useAerospace = usePhysicalAi;
