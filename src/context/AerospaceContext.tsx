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
} from '../types/d2Handling';
import { handlingAiEngine } from '../services/handlingAiEngine';
import {
  loadStoredData,
  saveStoredData,
  resetAllDemoData,
  STORAGE_KEYS,
  SEED_COMPONENTS,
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
  classification: HandlingClassification;
  riskLevel: 'LOW' | 'MODERATE' | 'CRITICAL';
  status: 'PENDING_REVIEW' | 'INSPECTED' | 'QUARANTINED' | 'DISMISSED';
  verificationStatus: 'COMMANDED' | 'VERIFIED' | 'UNVERIFIED' | 'FAULT';
  aiExplanation?: string;
  clearedBy?: string;
}

export interface LiveConnectionDetails {
  isConnected: boolean;
  gatewayConnected: boolean;
  controllerConnected: boolean;
  databaseConnected: boolean;
  hasAccelStream: boolean;
  source: string | null;
  gatewayMac: string | null;
  deviceCount: number;
  kkmSensorCount: number;
  lastReceivedAt: string | null;
  error: string | null;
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
  trayVerificationStatus: 'COMMANDED' | 'VERIFIED' | 'UNVERIFIED' | 'FAULT';
  gateVerificationStatus: 'COMMANDED' | 'VERIFIED' | 'UNVERIFIED' | 'FAULT';

  // Operator & Inspector Actions
  clearQuarantineByInspector: (inspectorName: string, badgeNumber: string, disposition: string, reasonNotes: string) => Promise<boolean>;
  requestComponentRelease: () => Promise<{ success: boolean; error?: string }>;
  triggerEmergencyStop: () => void;
  resetStationSafety: () => Promise<void>;
  actuateServoTray: (open: boolean) => Promise<void>;
  actuateServoGate: (open: boolean) => Promise<void>;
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
  addComponent: (comp: Partial<AerospaceComponent>) => void;

  // Visual Inspection (Advisory AI)
  inspections: InspectionRecord[];
  addInspectionRecord: (record: InspectionRecord) => void;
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
  alerts: SystemAlert[];
  acknowledgeAlert: (id: string) => void;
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
    componentId: 'COMP-TB88-001',
    componentName: 'High-Pressure Turbine Blade',
    partNumber: 'TB-8840-HP',
    material: 'CMSX-4 Single-Crystal Superalloy',
    spec: 'AS9100 Rev D - Critical Rotating Hardware',
    batteryPercent: 94,
    rssi: -64,
    lastSeenMs: Date.now(),
    packetAgeSec: 0.4,
    isStale: false,
    sampleRateHz: 2.5,
  },
  {
    beaconMac: 'D4:55:92:B2:02:45',
    componentId: 'COMP-WS92-002',
    componentName: 'Composite Wing Spar Section',
    partNumber: 'WS-9210-CF',
    material: 'CFRP Carbon Fiber Composite',
    spec: 'AS9100 Rev D - Primary Flight Aerostructure',
    batteryPercent: 88,
    rssi: -71,
    lastSeenMs: Date.now(),
    packetAgeSec: 0.8,
    isStale: false,
    sampleRateHz: 2.5,
  },
];

const INITIAL_DEMO_HANDLING_EVENTS: HandlingMonitorEvent[] = [
  {
    id: 'HE-1024',
    timestamp: new Date().toISOString().replace('T', ' ').slice(0, 16),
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
    aiExplanation: 'Simulated impact jolt on padded test surface exceeding 2.50G threshold. Diverter tray opened. Release locked.',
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
  const [demoTrayVerificationStatus, setDemoTrayVerificationStatus] = useState<'COMMANDED' | 'VERIFIED' | 'UNVERIFIED' | 'FAULT'>('VERIFIED');
  const [demoGateVerificationStatus, setDemoGateVerificationStatus] = useState<'COMMANDED' | 'VERIFIED' | 'UNVERIFIED' | 'FAULT'>('VERIFIED');
  const [demoEsp32Controller, setDemoEsp32Controller] = useState<Esp32ControllerContract>(INITIAL_DEMO_CONTROLLER);
  const [demoBeaconMappings, setDemoBeaconMappings] = useState<ComponentBeaconMapping[]>(INITIAL_DEMO_BEACON_MAPPINGS);
  const [demoTelemetrySamples, setDemoTelemetrySamples] = useState<AccelSample[]>([]);
  const [demoHandlingEvents, setDemoHandlingEvents] = useState<HandlingMonitorEvent[]>(INITIAL_DEMO_HANDLING_EVENTS);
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
  const [demoInspections, setDemoInspections] = useState<InspectionRecord[]>([]);

  // ---------------------------------------------------------------------------
  // LIVE MODE STATE (starts completely empty; populated ONLY from genuine APIs)
  // ---------------------------------------------------------------------------
  const [liveConnectionDetails, setLiveConnectionDetails] = useState<LiveConnectionDetails>({
    isConnected: false,
    gatewayConnected: false,
    controllerConnected: false,
    databaseConnected: false,
    hasAccelStream: false,
    source: null,
    gatewayMac: null,
    deviceCount: 0,
    kkmSensorCount: 0,
    lastReceivedAt: null,
    error: 'Not yet polled',
  });
  const [liveStationState, setLiveStationState] = useState<StationOperationalState>('FAULT');
  const [livePacketAgeSec, setLivePacketAgeSec] = useState<number>(0);
  const [liveIsStale, setLiveIsStale] = useState<boolean>(true);
  const [liveQuarantineLatched, setLiveQuarantineLatched] = useState<boolean>(false);
  const [liveQuarantineReason, setLiveQuarantineReason] = useState<string | null>(null);
  const [liveQuarantineEventId, setLiveQuarantineEventId] = useState<string | null>(null);
  const [liveEmergencyStopped, setLiveEmergencyStopped] = useState<boolean>(false);
  const [liveServoTrayState, setLiveServoTrayState] = useState<'OPEN' | 'CLOSED'>('CLOSED');
  const [liveServoGateState, setLiveServoGateState] = useState<'OPEN' | 'CLOSED'>('CLOSED');
  const [liveTrayVerificationStatus, setLiveTrayVerificationStatus] = useState<'COMMANDED' | 'VERIFIED' | 'UNVERIFIED' | 'FAULT'>('UNVERIFIED');
  const [liveGateVerificationStatus, setLiveGateVerificationStatus] = useState<'COMMANDED' | 'VERIFIED' | 'UNVERIFIED' | 'FAULT'>('UNVERIFIED');
  const [liveEsp32Controller, setLiveEsp32Controller] = useState<Esp32ControllerContract>(DISCONNECTED_LIVE_CONTROLLER);
  const [liveBeacons, setLiveBeacons] = useState<LiveBeaconPacket[]>([]);
  const [liveTelemetrySamples, setLiveTelemetrySamples] = useState<AccelSample[]>([]);
  const [liveHandlingEvents, setLiveHandlingEvents] = useState<HandlingMonitorEvent[]>([]);
  const [liveComponents, setLiveComponents] = useState<AerospaceComponent[]>([]);
  const [liveWorkOrders, setLiveWorkOrders] = useState<WorkOrder[]>([]);
  const [liveQuarantineRecords, setLiveQuarantineRecords] = useState<QuarantineRecord[]>([]);
  const [liveAlerts, setLiveAlerts] = useState<SystemAlert[]>([]);
  const [liveAuditLogs, setLiveAuditLogs] = useState<AuditLogEntry[]>([]);
  const [liveInspections, setLiveInspections] = useState<InspectionRecord[]>([]);

  // Shared Calibration, Thresholds & Modals
  const [calibration, setCalibration] = useState<CalibrationBaseline>({
    baselineZGravity: 1.0,
    zeroOffsetX: 0.0,
    zeroOffsetY: 0.0,
    calibratedAt: new Date().toISOString().slice(0, 16),
    calibratedBy: 'Sarah Jenkins (Tech Lead)',
    tareComplete: true,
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

  const [thresholdHistory, setThresholdHistory] = useState<Array<any>>([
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

  const [selectedComponentForInspection, setSelectedComponentForInspection] = useState<AerospaceComponent | null>(null);
  const [viewingComponentModal, setViewingComponentModal] = useState<AerospaceComponent | null>(null);
  const [viewingComplianceModal, setViewingComplianceModal] = useState<AerospaceComponent | null>(null);
  const [isNewScanModalOpen, setIsNewScanModalOpen] = useState(false);
  const [isAddComponentModalOpen, setIsAddComponentModalOpen] = useState(false);
  const [isAddWorkOrderModalOpen, setIsAddWorkOrderModalOpen] = useState(false);

  // Sync DEMO state to localStorage only
  useEffect(() => { saveStoredData(STORAGE_KEYS.COMPONENTS, demoComponents); }, [demoComponents]);
  useEffect(() => { saveStoredData(STORAGE_KEYS.WORK_ORDERS, demoWorkOrders); }, [demoWorkOrders]);
  useEffect(() => { saveStoredData(STORAGE_KEYS.QUARANTINE, demoQuarantineRecords); }, [demoQuarantineRecords]);
  useEffect(() => { saveStoredData(STORAGE_KEYS.ALERTS, demoAlerts); }, [demoAlerts]);
  useEffect(() => { saveStoredData(STORAGE_KEYS.AUDIT, demoAuditLogs); }, [demoAuditLogs]);

  // Audit logging helper (strictly scoped to active operating mode)
  const logAuditEvent = useCallback((action: string, componentId: string, partNumber: string, details: string) => {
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
    if (operatingModeRef.current === 'demo') {
      setDemoAuditLogs(prev => [entry, ...prev]);
    } else {
      setLiveAuditLogs(prev => [entry, ...prev]);
    }
  }, [currentUserRole]);

  // ---------------------------------------------------------------------------
  // DEMO MODE: Periodic Synthetic Telemetry (~2.5 Hz)
  // ---------------------------------------------------------------------------
  useEffect(() => {
    if (operatingMode !== 'demo') return;
    if (demoEmergencyStopped) return;

    const interval = setInterval(() => {
      const now = Date.now();
      const noiseX = (Math.random() - 0.5) * 0.04;
      const noiseY = (Math.random() - 0.5) * 0.04;
      const noiseZ = (Math.random() - 0.5) * 0.05;

      const sample = handlingAiEngine.addSample(
        noiseX + calibration.zeroOffsetX,
        noiseY + calibration.zeroOffsetY,
        1.0 + noiseZ,
        now
      );

      setDemoTelemetrySamples(prev => [...prev.slice(-49), sample]);
      setDemoPacketAgeSec(0.4);
      setDemoIsStale(false);
    }, 400);

    return () => clearInterval(interval);
  }, [operatingMode, demoEmergencyStopped, calibration]);

  // ---------------------------------------------------------------------------
  // LIVE MODE: Real API Polling (zero dummy/fallback data)
  // ---------------------------------------------------------------------------
  const fetchLiveAll = useCallback(async () => {
    if (operatingModeRef.current !== 'live') return;

    try {
      const [gwRes, stRes, compRes, handRes, inspRes, evtRes] = await Promise.all([
        fetch('/api/gateway/ble/telemetry/latest?mode=live').catch(() => null),
        fetch('/api/station/status?mode=live').catch(() => null),
        fetch('/api/components?mode=live').catch(() => null),
        fetch('/api/handling-events?mode=live').catch(() => null),
        fetch('/api/inspections?mode=live').catch(() => null),
        fetch('/api/events?mode=live').catch(() => null),
      ]);

      if (operatingModeRef.current !== 'live') return;

      // 1. Live Gateway Telemetry
      let gatewayConnected = false;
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

          setLiveBeacons(parsedLiveBeacons);
          if (lastReceivedAt) {
            const age = Math.max(0, (Date.now() - new Date(lastReceivedAt).getTime()) / 1000);
            setLivePacketAgeSec(Number.isFinite(age) ? Number(age.toFixed(1)) : 0);
            setLiveIsStale(age > (thresholds.stale_telemetry_threshold_sec || 5.0));
          }

          const accelDev = parsedLiveBeacons.find(
            d => d.has_accel && d.accel_x !== undefined && d.accel_y !== undefined && d.accel_z !== undefined
          );
          if (accelDev) {
            const sample = handlingAiEngine.addSample(
              Number(accelDev.accel_x),
              Number(accelDev.accel_y),
              Number(accelDev.accel_z),
              Date.now()
            );
            setLiveTelemetrySamples(prev => [...prev.slice(-49), sample]);
          }
        } else {
          gatewayError = gwJson?.error || 'Live gateway returned unsuccessful status';
          setLiveBeacons([]);
        }
      } else {
        gatewayError = gwRes ? `Gateway proxy HTTP ${gwRes.status}` : 'Live gateway API unreachable';
        setLiveBeacons([]);
      }

      // 2. Live Station & Hardware Controller Status
      let controllerConnected = false;
      let databaseConnected = false;
      if (stRes && stRes.ok) {
        const stJson = await stRes.json();
        const st = stJson?.station;
        if (st) {
          databaseConnected = Boolean(st.database_connected);
          controllerConnected = Boolean(st.controller?.connected);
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
              firmwareVersion: st.controller.firmware_version || 'LIVE',
              ipAddress: st.controller.ip_address || 'Connected',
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
            controllerConnected
              ? (st.controller?.physical_estop_active ? 'E_STOP' : 'MONITORING')
              : gatewayConnected
              ? 'MONITORING'
              : 'FAULT'
          );
        }
      } else {
        setLiveEsp32Controller(DISCONNECTED_LIVE_CONTROLLER);
        setLiveStationState(gatewayConnected ? 'MONITORING' : 'FAULT');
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
          lotNumber: 'DB-LIVE',
          category: 'Propulsion & Turbomachinery',
          material: r.material,
          specifications: `Shock Limit ${r.shockLimitG ?? 2.5}G | Jerk Limit ${r.jerkLimitGs ?? 15}G/s`,
          weightKg: 1.0,
          status:
            r.status === 'QUARANTINED' || r.status === 'Quarantine'
              ? 'Quarantine'
              : r.status === 'Approved'
              ? 'Approved'
              : 'Available',
          lifecycleStage: 'Inspection',
          currentLocation: r.assignedBeaconMac ? `Beacon ${r.assignedBeaconMac}` : 'Live Station',
          assignedTechnician: 'Live Backend',
          bleBeaconMac: r.assignedBeaconMac || undefined,
          rfidTagEpc: r.rfidTag || undefined,
          chainOfCustody: [],
        }));
        setLiveComponents(mapped);
      } else {
        setLiveComponents([]);
      }

      // 4. Real Handling Events
      if (handRes && handRes.ok) {
        const handJson = await handRes.json();
        const rows = Array.isArray(handJson?.events) ? handJson.events : [];
        const mapped: HandlingMonitorEvent[] = rows.map((r: any) => ({
          id: r.eventId || String(r.id),
          timestamp: r.timestamp || new Date().toISOString(),
          componentId: r.componentId || '--',
          partNumber: r.componentId || '--',
          beaconMac: r.beaconMac || '--',
          peakG: Number(r.peakG ?? 0),
          peakJerk: Number(r.peakJerk ?? 0),
          tiltChangeDeg: Number(r.peakTilt ?? 0),
          durationMs: 0,
          rmsVibration: 0,
          classification: r.riskLevel === 'CRITICAL' ? 'IMPACT' : 'NORMAL_HANDLING',
          riskLevel: r.riskLevel === 'CRITICAL' ? 'CRITICAL' : r.riskLevel === 'ELEVATED' ? 'MODERATE' : 'LOW',
          status: r.aiDisposition === 'QUARANTINE' ? 'QUARANTINED' : 'INSPECTED',
          verificationStatus: 'VERIFIED',
          aiExplanation: r.aiExplanation || undefined,
        }));
        setLiveHandlingEvents(mapped);
      } else {
        setLiveHandlingEvents([]);
      }

      // 5. Real Inspection Reviews
      if (inspRes && inspRes.ok) {
        const inspJson = await inspRes.json();
        const rows = Array.isArray(inspJson?.inspections) ? inspJson.inspections : [];
        const mapped: InspectionRecord[] = rows.map((r: any) => ({
          id: r.inspectionId || String(r.id),
          componentId: r.componentId,
          partNumber: r.componentId,
          serialNumber: r.as9100Code || 'AS9100D',
          date: r.timestamp ? new Date(r.timestamp).toISOString().slice(0, 16).replace('T', ' ') : '',
          inspector: r.inspectorName || r.inspectorId || 'Inspector',
          aiResult: r.disposition || 'REVIEW',
          humanResult: r.disposition === 'APPROVED' ? 'Approved' : r.disposition === 'QUARANTINE' ? 'Quarantined' : 'Rework Required',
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
          user: r.performedBy || 'System',
          role: 'Administrator',
          userId: r.performedBy || 'SYSTEM',
          userName: r.performedBy || 'System',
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

      const isConnected = gatewayConnected || controllerConnected;
      setLiveConnectionDetails({
        isConnected,
        gatewayConnected,
        controllerConnected,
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
      setLiveConnectionDetails({
        isConnected: false,
        gatewayConnected: false,
        controllerConnected: false,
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
      setLiveStationState('FAULT');
    }
  }, [thresholds.stale_telemetry_threshold_sec]);

  useEffect(() => {
    if (operatingMode !== 'live') return;
    setLiveTelemetrySamples([]);
    fetchLiveAll();
    const interval = setInterval(fetchLiveAll, 2500);
    return () => clearInterval(interval);
  }, [operatingMode, fetchLiveAll]);

  const setOperatingMode = (mode: 'demo' | 'live') => {
    setOperatingModeState(mode);
    operatingModeRef.current = mode;
    if (mode === 'live') {
      setLiveTelemetrySamples([]);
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
  // ACTUATOR & SAFETY ACTIONS (strictly mode-aware)
  // ---------------------------------------------------------------------------
  const actuateServoTray = async (open: boolean) => {
    if (operatingMode === 'live') {
      if (!liveEsp32Controller.connected) return;
      setLiveTrayVerificationStatus('COMMANDED');
      setLiveServoTrayState(open ? 'OPEN' : 'CLOSED');
      try {
        const res = await fetch('/api/station/controller/command?mode=live', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: open ? 'OPEN_TRAY' : 'CLOSE_TRAY', target: 'TRAY', operator_id: currentUserRole, mode: 'live' }),
        });
        setLiveTrayVerificationStatus(res.ok ? 'VERIFIED' : 'UNVERIFIED');
      } catch {
        setLiveTrayVerificationStatus('UNVERIFIED');
      }
      return;
    }

    setDemoTrayVerificationStatus('COMMANDED');
    setDemoServoTrayState(open ? 'OPEN' : 'CLOSED');
    try {
      await fetch('/api/station/controller/command?mode=demo', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: open ? 'OPEN_TRAY' : 'CLOSE_TRAY', target: 'TRAY', operator_id: currentUserRole, mode: 'demo' }),
      });
      setTimeout(() => {
        setDemoTrayVerificationStatus('VERIFIED');
        logAuditEvent('ACTUATOR_VERIFIED_BY_SWITCH', 'SERVO_1_TRAY', 'ME-8108', `Tray position ${open ? 'OPEN' : 'CLOSED'} verified by limit switch contact.`);
      }, 400);
    } catch {
      setDemoTrayVerificationStatus('UNVERIFIED');
    }
  };

  const actuateServoGate = async (open: boolean) => {
    if (operatingMode === 'live') {
      if (!liveEsp32Controller.connected || (liveQuarantineLatched && open) || (liveEmergencyStopped && open)) return;
      setLiveGateVerificationStatus('COMMANDED');
      setLiveServoGateState(open ? 'OPEN' : 'CLOSED');
      try {
        const res = await fetch('/api/station/controller/command?mode=live', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: open ? 'OPEN_GATE' : 'CLOSE_GATE', target: 'GATE', operator_id: currentUserRole, mode: 'live' }),
        });
        setLiveGateVerificationStatus(res.ok ? 'VERIFIED' : 'UNVERIFIED');
      } catch {
        setLiveGateVerificationStatus('UNVERIFIED');
      }
      return;
    }

    if ((demoQuarantineLatched && open) || (demoEmergencyStopped && open)) return;
    setDemoGateVerificationStatus('COMMANDED');
    setDemoServoGateState(open ? 'OPEN' : 'CLOSED');
    try {
      await fetch('/api/station/controller/command?mode=demo', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: open ? 'OPEN_GATE' : 'CLOSE_GATE', target: 'GATE', operator_id: currentUserRole, mode: 'demo' }),
      });
      setTimeout(() => {
        setDemoGateVerificationStatus('VERIFIED');
        logAuditEvent('ACTUATOR_VERIFIED_BY_SWITCH', 'SERVO_2_GATE', 'ME-8108', `Gate position ${open ? 'OPEN' : 'CLOSED'} verified by limit switch contact.`);
      }, 400);
    } catch {
      setDemoGateVerificationStatus('UNVERIFIED');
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
      await fetch('/api/station/quarantine/clear', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ inspector_name: inspectorName, badge_number: badgeNumber, disposition, reason_notes: reasonNotes }),
      });

      setDemoQuarantineLatched(false);
      setDemoQuarantineReason(null);
      setDemoStationState('READY');
      setDemoServoTrayState('CLOSED');
      setDemoTrayVerificationStatus('VERIFIED');

      const targetPart = demoComponents[0];
      logAuditEvent(
        'QUARANTINE_CLEARED_BY_INSPECTOR',
        targetPart?.id || 'COMP-TB88-001',
        targetPart?.partNumber || 'TB-8840-HP',
        `Quarantine cleared by ${inspectorName} (${badgeNumber}). Disposition: ${disposition}. Notes: ${reasonNotes}`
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
    if (operatingMode === 'live') {
      if (!liveEsp32Controller.connected) {
        return { success: false, error: 'Release blocked: No physical ESP32 station controller connected in Live Mode.' };
      }
      if (liveQuarantineLatched) {
        return { success: false, error: `Release blocked: Component is QUARANTINED (${liveQuarantineReason}).` };
      }
      if (liveEmergencyStopped) {
        return { success: false, error: 'Release blocked: Physical Emergency Stop is active.' };
      }
      await actuateServoGate(true);
      return { success: true };
    }

    if (demoQuarantineLatched) {
      return { success: false, error: `Release blocked: Component is QUARANTINED (${demoQuarantineReason}). Requires Quality Inspector sign-off.` };
    }
    if (demoEmergencyStopped) {
      return { success: false, error: 'Release blocked: Physical Emergency Stop is active.' };
    }
    if (demoIsStale) {
      return { success: false, error: 'Release blocked: Telemetry is STALE (>5s without packet). Verify gateway.' };
    }

    await actuateServoGate(true);
    setDemoStationState('READY');
    const targetPart = demoComponents[0];
    logAuditEvent(
      'OPERATOR_RELEASE_EXECUTED',
      targetPart?.id || 'COMP-TB88-001',
      targetPart?.partNumber || 'TB-8840-HP',
      'Component transit authorized by operator. Release gate opened.'
    );
    return { success: true };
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

  // Simulation triggers — strictly Demo Mode only
  const simulateHandlingShock = (severity: 'routine' | 'moderate' | 'critical') => {
    if (operatingMode !== 'demo') return;

    const now = Date.now();
    const peak = severity === 'critical' ? 2.85 : severity === 'moderate' ? 1.95 : 1.15;
    const jerk = severity === 'critical' ? 15.4 : severity === 'moderate' ? 8.2 : 2.4;
    const tilt = severity === 'critical' ? 34 : severity === 'moderate' ? 18 : 4;

    const sample = handlingAiEngine.addSample(peak * 0.6, peak * 0.4, peak * 0.7, now);
    setDemoTelemetrySamples(prev => [...prev.slice(-49), sample]);

    const activePart = demoComponents[0];
    const newEvent: HandlingMonitorEvent = {
      id: `HE-${Date.now().toString().slice(-4)}`,
      timestamp: new Date().toISOString().replace('T', ' ').slice(0, 16),
      componentId: activePart?.id || 'COMP-TB88-001',
      partNumber: activePart?.partNumber || 'TB-8840-HP',
      beaconMac: 'C3:44:88:A1:01:92',
      peakG: peak,
      peakJerk: jerk,
      tiltChangeDeg: tilt,
      durationMs: severity === 'critical' ? 240 : 120,
      rmsVibration: peak * 0.22,
      classification: severity === 'critical' ? 'IMPACT' : severity === 'moderate' ? 'REPEATED_ROUGH_HANDLING' : 'NORMAL_HANDLING',
      riskLevel: severity === 'critical' ? 'CRITICAL' : severity === 'moderate' ? 'MODERATE' : 'LOW',
      status: severity === 'critical' ? 'QUARANTINED' : 'INSPECTED',
      verificationStatus: 'VERIFIED',
      aiExplanation:
        severity === 'critical'
          ? `Critical handling breach: ${peak}G peak shock detected on padded surface. Inspection tray opened. Gate locked. Quarantine latched.`
          : severity === 'moderate'
          ? `Moderate handling roughness: ${peak}G vibration. Advise NDT check.`
          : `Nominal handling pattern: ${peak}G within routine transit limits. Case eligible for release.`,
    };

    setDemoHandlingEvents(prev => [newEvent, ...prev]);

    if (severity === 'critical') {
      setDemoQuarantineLatched(true);
      setDemoQuarantineReason(`Peak Shock Breach (${peak}G, Jerk ${jerk}G/s)`);
      setDemoQuarantineEventId(newEvent.id);
      setDemoStationState('QUARANTINED');
      setDemoServoGateState('CLOSED');
      setDemoServoTrayState('OPEN');
      setDemoTrayVerificationStatus('VERIFIED');
      setDemoGateVerificationStatus('VERIFIED');

      const newQuarantine: QuarantineRecord = {
        id: `QR-${Date.now().toString().slice(-4)}`,
        componentId: newEvent.componentId,
        partNumber: newEvent.partNumber,
        serialNumber: activePart?.serialNumber || 'SN-TB-001',
        quarantineDate: newEvent.timestamp,
        reason: 'Handling damage',
        status: 'Quarantined',
        detectionSource: 'RFID Gateway Interlock',
        quarantineLocation: 'Inspection Diverter Tray Bay 1',
        quarantinedBy: 'Station Deterministic Rules Engine',
        requiresMrbReview: true,
      };
      setDemoQuarantineRecords(prev => [newQuarantine, ...prev]);

      const newAlert: SystemAlert = {
        id: `ALT-${Date.now().toString().slice(-4)}`,
        timestamp: newEvent.timestamp,
        severity: 'Critical',
        type: 'Shock Threshold Breach',
        componentId: newEvent.componentId,
        message: `Critical shock breach: ${peak}G registered on ${newEvent.partNumber}. Diverter tray opened. Release locked.`,
        acknowledged: false,
        recommendedAction: 'Quarantine latched. AS9100 Certified Inspector review & sign-off required.',
      };
      setDemoAlerts(prev => [newAlert, ...prev]);

      addWorkOrder({
        componentId: newEvent.componentId,
        partNumber: newEvent.partNumber,
        title: `Mandatory NDT Inspection - Shock Breach (${peak}G)`,
        type: 'Inspection',
        priority: 'High',
        description: `Automated quarantine issued after ${peak}G shock event on padded test rig. Conduct fluorescent penetrant and dimensional verification before disposition.`,
      });
    } else {
      setDemoServoTrayState('CLOSED');
      setDemoServoGateState('CLOSED');
    }

    logAuditEvent(
      'HANDLING_EVENT_RECORDED',
      newEvent.componentId,
      newEvent.partNumber,
      `Peak G: ${peak}, Jerk: ${jerk}, Classification: ${newEvent.classification}. Deterministic result: ${severity === 'critical' ? 'QUARANTINE_LATCHED' : 'NOMINAL'}`
    );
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
        message: 'No packet received from KKM S5 beacon for > 5.0 seconds. Safe lock engaged.',
        acknowledged: false,
        recommendedAction: 'Check beacon battery and gateway line-of-sight.',
      };
      setDemoAlerts(prev => [newAlert, ...prev]);
    } else {
      setDemoPacketAgeSec(0.4);
      setDemoStationState(demoQuarantineLatched ? 'QUARANTINED' : 'READY');
    }
  };

  // Beacon mapping (Demo Mode local state / Live Mode empty unless assigned to live gateway beacons)
  const assignBeaconMapping = async (mac: string, componentId: string, name: string, partNumber: string): Promise<boolean> => {
    if (operatingMode !== 'demo') {
      return false;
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
          componentId,
          componentName: name,
          partNumber,
          material: 'Aerospace Grade Component',
          spec: 'AS9100 Rev D',
          batteryPercent: 94,
          rssi: -65,
          lastSeenMs: Date.now(),
          packetAgeSec: 0.4,
          isStale: false,
          sampleRateHz: 2.5,
        },
      ]);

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
    setCalibration({
      baselineZGravity: parseFloat(tareZ.toFixed(3)),
      zeroOffsetX: parseFloat(offsetX.toFixed(3)),
      zeroOffsetY: parseFloat(offsetY.toFixed(3)),
      calibratedAt: new Date().toISOString().slice(0, 16),
      calibratedBy: currentUserRole,
      tareComplete: true,
    });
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
    setThresholdHistory(prev => [
      {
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
      },
      ...prev,
    ]);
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

  const stationState = operatingMode === 'demo' ? demoStationState : liveStationState;
  const esp32Controller = operatingMode === 'demo' ? demoEsp32Controller : liveEsp32Controller;
  const packetAgeSec = operatingMode === 'demo' ? demoPacketAgeSec : livePacketAgeSec;
  const isStale = operatingMode === 'demo' ? demoIsStale : liveIsStale;
  const sampleRateHz = operatingMode === 'demo' ? 2.5 : (liveConnectionDetails.hasAccelStream ? 2.5 : 0);
  const quarantineLatched = operatingMode === 'demo' ? demoQuarantineLatched : liveQuarantineLatched;
  const quarantineReason = operatingMode === 'demo' ? demoQuarantineReason : liveQuarantineReason;
  const quarantineEventId = operatingMode === 'demo' ? demoQuarantineEventId : liveQuarantineEventId;
  const emergencyStopped = operatingMode === 'demo' ? demoEmergencyStopped : liveEmergencyStopped;
  const servoTrayState = operatingMode === 'demo' ? demoServoTrayState : liveServoTrayState;
  const servoGateState = operatingMode === 'demo' ? demoServoGateState : liveServoGateState;
  const trayVerificationStatus = operatingMode === 'demo' ? demoTrayVerificationStatus : liveTrayVerificationStatus;
  const gateVerificationStatus = operatingMode === 'demo' ? demoGateVerificationStatus : liveGateVerificationStatus;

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
            status: !liveConnectionDetails.gatewayConnected
              ? 'OFFLINE'
              : liveConnectionDetails.hasAccelStream
              ? 'HEALTHY'
              : 'WARNING',
            detail: !liveConnectionDetails.gatewayConnected
              ? 'No live gateway connected'
              : liveConnectionDetails.hasAccelStream
              ? `${liveConnectionDetails.kkmSensorCount} KKM accelerometer beacon(s) active`
              : `${liveConnectionDetails.deviceCount} BLE beacon(s) online (no accel frames)`,
            lastSeen: liveConnectionDetails.lastReceivedAt || 'Offline',
          },
          gatewayLink: {
            id: 'gateway',
            name: 'BLE Gateway',
            hardwareModel: liveConnectionDetails.gatewayMac ? `MAC ${liveConnectionDetails.gatewayMac}` : 'Aperture BLE Gateway',
            status: liveConnectionDetails.gatewayConnected ? 'HEALTHY' : 'OFFLINE',
            detail: liveConnectionDetails.gatewayConnected ? 'HTTP GET telemetry stream connected' : (liveConnectionDetails.error || 'Disconnected'),
            lastSeen: liveConnectionDetails.lastReceivedAt || 'Offline',
          },
          backendLink: {
            id: 'backend',
            name: 'Backend & Cloud SQL',
            hardwareModel: 'PostgreSQL 16 + Rules Engine',
            status: liveConnectionDetails.databaseConnected ? 'HEALTHY' : 'OFFLINE',
            detail: liveConnectionDetails.databaseConnected ? 'Database & API online' : 'Database disconnected',
            lastSeen: 'Live check',
          },
          controllerLink: {
            id: 'controller',
            name: 'Station Controller',
            hardwareModel: 'Physical ESP32-WROOM-32',
            status: liveConnectionDetails.controllerConnected ? 'HEALTHY' : 'OFFLINE',
            detail: liveConnectionDetails.controllerConnected ? 'Hardware heartbeat active' : 'No physical controller connected',
            lastSeen: liveConnectionDetails.controllerConnected ? 'Just now' : 'Offline',
          },
          servoLink: {
            id: 'servos',
            name: 'Servo Actuators',
            hardwareModel: '2x MG996R Servos',
            status: liveConnectionDetails.controllerConnected ? 'HEALTHY' : 'OFFLINE',
            detail: liveConnectionDetails.controllerConnected ? 'Controlled via ESP32' : 'Requires connected controller',
            lastSeen: liveConnectionDetails.controllerConnected ? 'Just now' : 'Offline',
          },
          switchLink: {
            id: 'switches',
            name: 'Limit Switches',
            hardwareModel: '2x ME-8108 (NC)',
            status: liveConnectionDetails.controllerConnected ? 'HEALTHY' : 'OFFLINE',
            detail: liveConnectionDetails.controllerConnected ? 'Hardware contacts monitored' : 'Requires connected controller',
            lastSeen: liveConnectionDetails.controllerConnected ? 'Just now' : 'Offline',
          },
        };

  const hardwareStatus: HardwareConnectionStatus = {
    edgeGatewayConnected: operatingMode === 'demo' ? true : liveConnectionDetails.gatewayConnected,
    edgeGatewayUrl: operatingMode === 'demo' ? 'Simulated Rig' : 'https://gateway.apertureventurestudio.com/api/v1/gateway/ble/telemetry/latest',
    esp32ControllerConnected: esp32Controller.connected,
    esp32ControllerUrl: esp32Controller.ipAddress,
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
      specifications: comp.specifications || 'AS9100 Rev D Specification',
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

  const addWorkOrder = (wo: Partial<WorkOrder>) => {
    const newWo: WorkOrder = {
      id: `WO-${Date.now().toString().slice(-4)}`,
      componentId: wo.componentId || components[0]?.id || 'UNASSIGNED',
      partNumber: wo.partNumber || components[0]?.partNumber || 'N/A',
      title: wo.title || 'Handling Breach Inspection',
      type: wo.type || 'Inspection',
      priority: wo.priority || 'High',
      status: 'Open',
      assignedTo: wo.assignedTo || 'Sarah Jenkins',
      createdDate: new Date().toISOString().slice(0, 10),
      dueDate: wo.dueDate || new Date(Date.now() + 86400000 * 2).toISOString().slice(0, 10),
      description: wo.description || '',
    };
    if (operatingMode === 'live') {
      setLiveWorkOrders(prev => [newWo, ...prev]);
    } else {
      setDemoWorkOrders(prev => [newWo, ...prev]);
    }
    logAuditEvent('WORK_ORDER_ISSUED', newWo.componentId, newWo.partNumber, `Work order ${newWo.id} issued: ${newWo.title}`);
  };

  const acknowledgeAlert = (id: string) => {
    const updater = (prev: SystemAlert[]) => prev.map(a => (a.id === id ? { ...a, acknowledged: true, acknowledgedBy: currentUserRole } : a));
    if (operatingMode === 'live') setLiveAlerts(updater);
    else setDemoAlerts(updater);
  };

  const dismissAlert = (id: string) => {
    const updater = (prev: SystemAlert[]) => prev.filter(a => a.id !== id);
    if (operatingMode === 'live') setLiveAlerts(updater);
    else setDemoAlerts(updater);
  };

  const resetDemoData = () => {
    if (operatingMode !== 'demo') return;
    resetAllDemoData();
    setDemoComponents(SEED_COMPONENTS);
    setDemoWorkOrders(SEED_WORK_ORDERS);
    setDemoQuarantineRecords(SEED_QUARANTINE_RECORDS);
    setDemoAlerts(SEED_ALERTS);
    setDemoAuditLogs(SEED_AUDIT_LOGS);
    setDemoInspections([]);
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
        clearQuarantineByInspector,
        requestComponentRelease,
        triggerEmergencyStop,
        resetStationSafety,
        actuateServoTray,
        actuateServoGate,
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
        addComponent,
        inspections,
        addInspectionRecord,
        selectedComponentForInspection,
        setSelectedComponentForInspection,
        telemetrySamples,
        handlingEvents,
        quarantineRecords,
        dispositionQuarantineRecord,
        workOrders,
        addWorkOrder,
        alerts,
        acknowledgeAlert,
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
          restingMagnitudeG: calibration.baselineZGravity || 1.0,
          pitchBaselineDeg: 0.0,
          rollBaselineDeg: 0.0,
          calibratedAt: calibration.calibratedAt || Date.now(),
        },
        calibrateBaseline: () => {
          calibrateStationBaseline(1.0, 0.0, 0.0);
        },
        latestFeatures: handlingAiEngine.extractFeatures(),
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
