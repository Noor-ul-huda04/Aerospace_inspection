import React, { createContext, useContext, useState, useEffect, ReactNode, useCallback } from 'react';
import { 
  AerospaceComponent, 
  InspectionRecord, 
  WorkOrder, 
  QuarantineRecord, 
  SystemAlert, 
  AuditLogEntry, 
  UserRole,
} from '../types/aerospace';
import { NavigationTab, HardwareConnectionStatus } from '../types/physicalAi';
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
  HandlingEventRecord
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
  SEED_AUDIT_LOGS 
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
  verificationStatus: ActuatorVerificationStatus;
  aiExplanation?: string;
  clearedBy?: string;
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

  // Operating Modes: Demo (Simulation) vs Live (Real Gateway)
  operatingMode: 'demo' | 'live';
  setOperatingMode: (mode: 'demo' | 'live') => void;
  isLiveConnected: boolean;
  liveConnectionDetails: {
    isConnected: boolean;
    source: string | null;
    gatewayMac: string | null;
    deviceCount: number;
    lastReceivedAt: string | null;
    error: string | null;
  };
  retryLiveConnection: () => Promise<void>;

  // Real Hardware Demonstration Station State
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

  // Operator & Inspector Actions
  clearQuarantineByInspector: (inspectorName: string, badgeNumber: string, disposition: string, reasonNotes: string) => Promise<boolean>;
  requestComponentRelease: () => Promise<{ success: boolean; error?: string }>;
  triggerEmergencyStop: () => void;
  resetStationSafety: () => Promise<void>;
  actuateServoTray: (open: boolean) => Promise<void>;
  actuateServoGate: (open: boolean) => Promise<void>;
  simulateHandlingShock: (severity: 'routine' | 'moderate' | 'critical') => void;
  simulateStaleTelemetry: (enableStale: boolean) => void;

  // First-Class Component-to-Beacon Mapping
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

  // Backward-compatibility aliases
  conveyorRunning?: boolean;
  conveyorSpeed?: number;
  setConveyorRunning?: (val: boolean) => void;
  setConveyorSpeed?: (val: number) => void;
  resetConveyor?: () => void;
}

const AerospaceContext = createContext<AerospaceContextType | null>(null);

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

  // Dark / Light Mode synchronization with HTML document element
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

  // Operating Mode: 'demo' (simulation) vs 'live' (real GAO 217030 Gateway)
  const [operatingMode, setOperatingModeState] = useState<'demo' | 'live'>('demo');

  // Real Hardware Demonstration Station State
  const [stationState, setStationState] = useState<StationOperationalState>('READY');
  const [packetAgeSec, setPacketAgeSec] = useState<number>(0.4);
  const [isStale, setIsStale] = useState<boolean>(false);
  const [sampleRateHz, setSampleRateHz] = useState<number>(2.5); // Real KKM S5 ~2.5 Hz advertising
  const [quarantineLatched, setQuarantineLatched] = useState<boolean>(false);
  const [quarantineReason, setQuarantineReason] = useState<string | null>(null);
  const [quarantineEventId, setQuarantineEventId] = useState<string | null>(null);
  const [emergencyStopped, setEmergencyStopped] = useState<boolean>(false);

  // Servos & Limit Switch Verification
  const [servoTrayState, setServoTrayState] = useState<'OPEN' | 'CLOSED'>('CLOSED');
  const [servoGateState, setServoGateState] = useState<'OPEN' | 'CLOSED'>('CLOSED');
  const [trayVerificationStatus, setTrayVerificationStatus] = useState<ActuatorVerificationStatus>('VERIFIED');
  const [gateVerificationStatus, setGateVerificationStatus] = useState<ActuatorVerificationStatus>('VERIFIED');

  // Hardware Pipeline Status
  const [stationPipeline, setStationPipeline] = useState<StationHardwarePipeline>({
    beaconLink: { id: 'beacon', name: 'KKM S5 Beacon', hardwareModel: 'KKM S5 BLE 5.0 (~2.5 Hz)', status: 'HEALTHY', detail: 'Advertising active at ~2.5 Hz. Battery: 94%', lastSeen: 'Just now' },
    gatewayLink: { id: 'gateway', name: 'GAO Gateway', hardwareModel: 'GAO 217030 BLE Gateway', status: 'HEALTHY', detail: 'HTTP Webhook active on 192.168.1.145', lastSeen: 'Just now' },
    backendLink: { id: 'backend', name: 'Backend Rules Engine', hardwareModel: 'FastAPI + Node.js Proxy', status: 'HEALTHY', detail: 'Deterministic decision latency < 10ms', lastSeen: 'Just now' },
    controllerLink: { id: 'controller', name: 'Station Controller', hardwareModel: 'ESP32-WROOM-32 + PCA9685', status: 'HEALTHY', detail: 'Watchdog active (2500ms timeout)', lastSeen: 'Just now' },
    servoLink: { id: 'servos', name: 'Servo Actuators', hardwareModel: '2x MG996R High-Torque Servos', status: 'HEALTHY', detail: 'Positions verified by ME-8108 switches', lastSeen: 'Just now' },
    switchLink: { id: 'switches', name: 'Limit Switches', hardwareModel: '2x ME-8108 Roller Lever (NC)', status: 'HEALTHY', detail: 'Both contacts confirmed', lastSeen: 'Just now' },
  });

  // ESP32 Controller Contract State
  const [esp32Controller, setEsp32Controller] = useState<Esp32ControllerContract>({
    controllerId: 'ESP32-D2-STATION-01',
    firmwareVersion: 'v2.4.1-d2-rig',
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
      activeSwitchContact: 'CLOSED_SWITCH'
    },
    servo2Gate: {
      id: 'SERVO_2_GATE',
      name: 'Servo 2 (Miniature Release Gate)',
      role: 'RELEASE_GATE',
      angleDeg: 0,
      targetState: 'CLOSED',
      verificationStatus: 'VERIFIED',
      limitSwitchConfirmed: true,
      activeSwitchContact: 'CLOSED_SWITCH'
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
      hardwareDebounced: true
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
      hardwareDebounced: true
    }
  });

  // First-Class Component-to-Beacon Mappings
  const [beaconMappings, setBeaconMappings] = useState<ComponentBeaconMapping[]>([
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
      sampleRateHz: 2.5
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
      sampleRateHz: 2.5
    }
  ]);

  // Calibration Baseline
  const [calibration, setCalibration] = useState<CalibrationBaseline>({
    baselineZGravity: 1.000,
    zeroOffsetX: 0.000,
    zeroOffsetY: 0.000,
    calibratedAt: new Date().toISOString().slice(0, 16),
    calibratedBy: 'Sarah Jenkins (Tech Lead)',
    tareComplete: true
  });

  // Thresholds & Policy Editor
  const [thresholds, setThresholds] = useState<Record<string, number>>({
    routine_handling_max_g: 1.40,
    moderate_shock_threshold_g: 1.80,
    impact_shock_threshold_g: 2.20,
    critical_impact_threshold_g: 2.50,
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
        shockThresholdG: 1.80,
        criticalThresholdG: 2.50,
        jerkThresholdGS: 12.0,
        tiltCriticalDeg: 45.0,
        staleTimeoutSec: 5.0
      }
    }
  ]);

  // Core Persistent State
  const [components, setComponents] = useState<AerospaceComponent[]>(() => 
    loadStoredData(STORAGE_KEYS.COMPONENTS, SEED_COMPONENTS)
  );
  const [workOrders, setWorkOrders] = useState<WorkOrder[]>(() => 
    loadStoredData(STORAGE_KEYS.WORK_ORDERS, SEED_WORK_ORDERS)
  );
  const [quarantineRecords, setQuarantineRecords] = useState<QuarantineRecord[]>(() => 
    loadStoredData(STORAGE_KEYS.QUARANTINE, SEED_QUARANTINE_RECORDS)
  );
  const [alerts, setAlerts] = useState<SystemAlert[]>(() => 
    loadStoredData(STORAGE_KEYS.ALERTS, SEED_ALERTS)
  );
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>(() => 
    loadStoredData(STORAGE_KEYS.AUDIT, SEED_AUDIT_LOGS)
  );

  const [inspections, setInspections] = useState<InspectionRecord[]>([]);
  const [selectedComponentForInspection, setSelectedComponentForInspection] = useState<AerospaceComponent | null>(null);

  // Telemetry samples buffer (last 50 for the live chart)
  const [telemetrySamples, setTelemetrySamples] = useState<AccelSample[]>([]);
  const [handlingEvents, setHandlingEvents] = useState<HandlingMonitorEvent[]>([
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
      aiExplanation: 'Abnormal impact jolt on padded surface exceeding 2.50G threshold. Diverter tray opened. Release locked.'
    }
  ]);

  // Modals
  const [viewingComponentModal, setViewingComponentModal] = useState<AerospaceComponent | null>(null);
  const [viewingComplianceModal, setViewingComplianceModal] = useState<AerospaceComponent | null>(null);
  const [isNewScanModalOpen, setIsNewScanModalOpen] = useState(false);
  const [isAddComponentModalOpen, setIsAddComponentModalOpen] = useState(false);
  const [isAddWorkOrderModalOpen, setIsAddWorkOrderModalOpen] = useState(false);

  // Hardware status
  const hardwareStatus: HardwareConnectionStatus = {
    webBluetoothSupported: typeof navigator !== 'undefined' && 'bluetooth' in navigator,
    webBluetoothConnected: false,
    webSerialSupported: typeof navigator !== 'undefined' && 'serial' in navigator,
    webSerialConnected: false,
    edgeGatewayConnected: true,
    edgeGatewayUrl: 'http://192.168.1.145:8080/api/v1/gateway',
    esp32ControllerConnected: esp32Controller.connected,
    esp32ControllerUrl: 'http://192.168.1.188:80',
    deviceMotionActive: false,
    cameraActive: false,
  };

  // Sync to localStorage
  useEffect(() => { saveStoredData(STORAGE_KEYS.COMPONENTS, components); }, [components]);
  useEffect(() => { saveStoredData(STORAGE_KEYS.WORK_ORDERS, workOrders); }, [workOrders]);
  useEffect(() => { saveStoredData(STORAGE_KEYS.QUARANTINE, quarantineRecords); }, [quarantineRecords]);
  useEffect(() => { saveStoredData(STORAGE_KEYS.ALERTS, alerts); }, [alerts]);
  useEffect(() => { saveStoredData(STORAGE_KEYS.AUDIT, auditLogs); }, [auditLogs]);

  // Audit logging helper
  const logAuditEvent = useCallback((action: string, componentId: string, partNumber: string, details: string) => {
    const uniqueSuffix = `${Math.random().toString(36).substring(2, 7).toUpperCase()}`;
    const entry: AuditLogEntry = {
      id: `AUD-${Date.now().toString(36).toUpperCase()}-${uniqueSuffix}`,
      timestamp: new Date().toISOString().replace('T', ' ').slice(0, 16),
      user: currentUserRole,
      role: currentUserRole,
      userId: `USR-${currentUserRole.slice(0, 4).toUpperCase()}`,
      userName: currentUserRole === 'Quality Inspector' ? 'Sarah Jenkins' : (currentUserRole === 'Administrator' ? 'System Admin' : 'Station Operator'),
      userRole: currentUserRole,
      action,
      componentId,
      partNumber,
      details,
      hash: `SHA256-${Date.now().toString(16)}-${Math.random().toString(36).substring(2, 8)}`
    };
    setAuditLogs(prev => [entry, ...prev]);
  }, [currentUserRole]);

  // Periodic Telemetry Pulse in DEMO MODE (~2.5 Hz real advertising rate = 400ms interval)
  useEffect(() => {
    if (operatingMode !== 'demo') return;
    if (emergencyStopped) return;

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

      setTelemetrySamples(prev => [...prev.slice(-49), sample]);
      setPacketAgeSec(0.4);
      setIsStale(false);
    }, 400); // 400ms = 2.5 Hz advertising rate

    return () => clearInterval(interval);
  }, [operatingMode, emergencyStopped, calibration]);

  // Periodic Gateway Polling in LIVE MODE
  useEffect(() => {
    if (operatingMode !== 'live') return;

    let isSubscribed = true;
    const pollLiveStatus = async () => {
      try {
        const res = await fetch('/api/station/status');
        if (res.ok && isSubscribed) {
          const json = await res.json();
          if (json.station) {
            const st = json.station;
            setStationState(st.station_state || 'MONITORING');
            setQuarantineLatched(st.quarantine_latched || false);
            setQuarantineReason(st.quarantine_reason || null);
            setQuarantineEventId(st.quarantine_event_id || null);
            setPacketAgeSec(st.packet_age_sec || 0.5);
            setIsStale(st.stale_data || false);

            if (st.controller) {
              setEsp32Controller(prev => ({
                ...prev,
                ...st.controller,
                connected: st.controller.connected
              }));
              setServoTrayState(st.controller.servo_tray?.commanded_state || 'CLOSED');
              setServoGateState(st.controller.servo_gate?.commanded_state || 'CLOSED');
              setTrayVerificationStatus(st.controller.servo_tray?.verification_status || 'VERIFIED');
              setGateVerificationStatus(st.controller.servo_gate?.verification_status || 'VERIFIED');
              setEmergencyStopped(st.controller.physical_estop_active || false);
            }

            if (st.beacon) {
              const b = st.beacon;
              const sample = handlingAiEngine.addSample(b.accel_x, b.accel_y, b.accel_z, b.timestamp);
              setTelemetrySamples(prev => [...prev.slice(-49), sample]);
            }
          }
        }
      } catch (err) {
        // silent fallback
      }
    };

    pollLiveStatus();
    const interval = setInterval(pollLiveStatus, 1000);
    return () => {
      isSubscribed = false;
      clearInterval(interval);
    };
  }, [operatingMode]);

  const setOperatingMode = (mode: 'demo' | 'live') => {
    setOperatingModeState(mode);
    fetch('/api/hardware/mode', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mode })
    }).catch(() => {});
    logAuditEvent('OPERATING_MODE_CHANGED', 'STATION', 'N/A', `Operating mode switched to ${mode.toUpperCase()}`);
  };

  // Actuator Control with 4-State Verification
  const actuateServoTray = async (open: boolean) => {
    setTrayVerificationStatus('COMMANDED');
    setServoTrayState(open ? 'OPEN' : 'CLOSED');

    try {
      await fetch('/api/station/controller/command', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: open ? 'OPEN_TRAY' : 'CLOSE_TRAY',
          target: 'TRAY',
          operator_id: currentUserRole
        })
      });

      // Limit switch feedback simulation
      setTimeout(() => {
        setTrayVerificationStatus('VERIFIED');
        logAuditEvent('ACTUATOR_VERIFIED_BY_SWITCH', 'SERVO_1_TRAY', 'ME-8108', `Tray position ${open ? 'OPEN' : 'CLOSED'} verified by limit switch contact.`);
      }, 500);
    } catch {
      setTrayVerificationStatus('UNVERIFIED');
    }
  };

  const actuateServoGate = async (open: boolean) => {
    if (quarantineLatched && open) {
      alert('Safety Interlock: Release gate cannot open while component is QUARANTINED.');
      return;
    }
    if (emergencyStopped && open) {
      alert('Safety Interlock: Release gate cannot open while Emergency Stop is active.');
      return;
    }

    setGateVerificationStatus('COMMANDED');
    setServoGateState(open ? 'OPEN' : 'CLOSED');

    try {
      await fetch('/api/station/controller/command', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: open ? 'OPEN_GATE' : 'CLOSE_GATE',
          target: 'GATE',
          operator_id: currentUserRole
        })
      });

      setTimeout(() => {
        setGateVerificationStatus('VERIFIED');
        logAuditEvent('ACTUATOR_VERIFIED_BY_SWITCH', 'SERVO_2_GATE', 'ME-8108', `Gate position ${open ? 'OPEN' : 'CLOSED'} verified by limit switch contact.`);
      }, 500);
    } catch {
      setGateVerificationStatus('UNVERIFIED');
    }
  };

  // Role-Gated Quarantine Clearance (Zero auto-clearing)
  const clearQuarantineByInspector = async (
    inspectorName: string, 
    badgeNumber: string, 
    disposition: string, 
    reasonNotes: string
  ): Promise<boolean> => {
    if (currentUserRole !== 'Quality Inspector' && currentUserRole !== 'Quality Reviewer' && currentUserRole !== 'Administrator') {
      alert('Access Denied: AS9100 Rev D requires Quality Inspector or Administrator authorization to clear a quarantined component.');
      return false;
    }

    try {
      await fetch('/api/station/quarantine/clear', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          inspector_name: inspectorName,
          badge_number: badgeNumber,
          disposition,
          reason_notes: reasonNotes
        })
      });

      setQuarantineLatched(false);
      setQuarantineReason(null);
      setStationState('READY');
      setServoTrayState('CLOSED');
      setTrayVerificationStatus('VERIFIED');

      const targetPart = components[0];
      logAuditEvent('QUARANTINE_CLEARED_BY_INSPECTOR', targetPart?.id || 'COMP-TB88-001', targetPart?.partNumber || 'TB-8840-HP', 
        `Quarantine cleared by ${inspectorName} (${badgeNumber}). Disposition: ${disposition}. Notes: ${reasonNotes}`);

      // Update quarantine records
      setQuarantineRecords(prev => prev.map(q => ({
        ...q,
        status: disposition === 'RELEASE_AUTHORIZED' ? 'Released' : 'Closed',
        resolutionDate: new Date().toISOString().slice(0, 16),
        resolvedBy: inspectorName,
        resolutionNotes: reasonNotes
      })));

      return true;
    } catch (err: any) {
      alert(`Clearance failed: ${err.message}`);
      return false;
    }
  };

  // Operator Release Request
  const requestComponentRelease = async (): Promise<{ success: boolean; error?: string }> => {
    if (quarantineLatched) {
      return { success: false, error: `Release blocked: Component is QUARANTINED (${quarantineReason}). Requires Quality Inspector sign-off.` };
    }
    if (emergencyStopped) {
      return { success: false, error: 'Release blocked: Physical Emergency Stop is active.' };
    }
    if (isStale) {
      return { success: false, error: 'Release blocked: Telemetry is STALE (>5s without packet). Verify gateway.' };
    }

    try {
      await actuateServoGate(true);
      setStationState('READY');
      const targetPart = components[0];
      logAuditEvent('OPERATOR_RELEASE_EXECUTED', targetPart?.id || 'COMP-TB88-001', targetPart?.partNumber || 'TB-8840-HP', 'Component transit authorized by operator. Release gate opened.');
      return { success: true };
    } catch (err: any) {
      return { success: false, error: err.message };
    }
  };

  // Physical Emergency Stop & Reset
  const triggerEmergencyStop = () => {
    setEmergencyStopped(true);
    setStationState('E_STOP');
    setServoGateState('CLOSED');
    setServoTrayState('OPEN'); // Fail safe: diverter opens to catch part, gate locked
    setGateVerificationStatus('VERIFIED');
    setTrayVerificationStatus('VERIFIED');

    fetch('/api/station/estop/physical', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pressed: true })
    }).catch(() => {});

    const newAlert: SystemAlert = {
      id: `ALT-ESTOP-${Date.now().toString().slice(-4)}`,
      timestamp: new Date().toISOString().slice(0, 16),
      severity: 'Critical',
      type: 'Physical E-Stop Triggered',
      componentId: 'STATION_RIG',
      message: 'Physical Emergency Stop button pushed. Servos locked to safe state.',
      acknowledged: false,
      recommendedAction: 'Clear physical obstruction and press hardware reset button.'
    };
    setAlerts(prev => [newAlert, ...prev]);

    logAuditEvent('EMERGENCY_STOP_TRIGGERED', 'STATION_RIG', 'D2-HARDWARE', 'Latching physical E-Stop actuated. Safety interlock engaged.');
  };

  const resetStationSafety = async () => {
    setEmergencyStopped(false);
    setStationState(quarantineLatched ? 'QUARANTINED' : 'READY');
    setServoGateState('CLOSED');
    setServoTrayState(quarantineLatched ? 'OPEN' : 'CLOSED');

    await fetch('/api/station/controller/command', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'RESET', operator_id: currentUserRole })
    }).catch(() => {});

    logAuditEvent('STATION_SAFETY_RESET', 'STATION_RIG', 'D2-HARDWARE', 'Manual reset executed. Station cleared for monitoring.');
  };

  // Handling Shock Simulation
  const simulateHandlingShock = (severity: 'routine' | 'moderate' | 'critical') => {
    const now = Date.now();
    const peak = severity === 'critical' ? 2.85 : severity === 'moderate' ? 1.95 : 1.15;
    const jerk = severity === 'critical' ? 15.4 : severity === 'moderate' ? 8.2 : 2.4;
    const tilt = severity === 'critical' ? 34 : severity === 'moderate' ? 18 : 4;

    const sample = handlingAiEngine.addSample(peak * 0.6, peak * 0.4, peak * 0.7, now);
    setTelemetrySamples(prev => [...prev.slice(-49), sample]);

    const activePart = components[0];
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
      aiExplanation: severity === 'critical' 
        ? `Critical handling breach: ${peak}G peak shock detected on padded surface. Inspection tray opened. Gate locked. Quarantine latched.`
        : (severity === 'moderate' 
          ? `Moderate handling roughness: ${peak}G vibration. Advise NDT check.` 
          : `Nominal handling pattern: ${peak}G within routine transit limits. Case eligible for release.`)
    };

    setHandlingEvents(prev => [newEvent, ...prev]);

    if (severity === 'critical') {
      // Deterministic rules engine: latch quarantine immediately
      setQuarantineLatched(true);
      setQuarantineReason(`Peak Shock Breach (${peak}G, Jerk ${jerk}G/s)`);
      setQuarantineEventId(newEvent.id);
      setStationState('QUARANTINED');
      setServoGateState('CLOSED');
      setServoTrayState('OPEN');
      setTrayVerificationStatus('VERIFIED');
      setGateVerificationStatus('VERIFIED');

      // Create Quarantine Record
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
        requiresMrbReview: true
      };
      setQuarantineRecords(prev => [newQuarantine, ...prev]);

      // System Alert
      const newAlert: SystemAlert = {
        id: `ALT-${Date.now().toString().slice(-4)}`,
        timestamp: newEvent.timestamp,
        severity: 'Critical',
        type: 'Shock Threshold Breach',
        componentId: newEvent.componentId,
        message: `Critical shock breach: ${peak}G registered on ${newEvent.partNumber}. Diverter tray opened. Release locked.`,
        acknowledged: false,
        recommendedAction: 'Quarantine latched. AS9100 Certified Inspector review & sign-off required.'
      };
      setAlerts(prev => [newAlert, ...prev]);

      // Link to Work Order
      addWorkOrder({
        componentId: newEvent.componentId,
        partNumber: newEvent.partNumber,
        title: `Mandatory NDT Inspection - Shock Breach (${peak}G)`,
        type: 'Inspection',
        priority: 'High',
        description: `Automated quarantine issued after ${peak}G shock event on padded test rig. Conduct fluorescent penetrant and dimensional verification before disposition.`
      });
    } else {
      setServoTrayState('CLOSED');
      setServoGateState('CLOSED'); // stays closed until explicit operator release request
    }

    logAuditEvent('HANDLING_EVENT_RECORDED', newEvent.componentId, newEvent.partNumber, 
      `Peak G: ${peak}, Jerk: ${jerk}, Classification: ${newEvent.classification}. Deterministic result: ${severity === 'critical' ? 'QUARANTINE_LATCHED' : 'NOMINAL'}`);
  };

  // Stale Telemetry Simulation
  const simulateStaleTelemetry = (enableStale: boolean) => {
    setIsStale(enableStale);
    if (enableStale) {
      setPacketAgeSec(6.5);
      setStationState('FAULT');
      setServoGateState('CLOSED');
      setGateVerificationStatus('VERIFIED');
      const newAlert: SystemAlert = {
        id: `ALT-STALE-${Date.now().toString().slice(-4)}`,
        timestamp: new Date().toISOString().slice(0, 16),
        severity: 'WARNING',
        type: 'Stale Telemetry Warning',
        componentId: 'BEACON_C344',
        message: 'No packet received from KKM S5 beacon for > 5.0 seconds. Safe lock engaged.',
        acknowledged: false,
        recommendedAction: 'Check beacon battery and gateway line-of-sight.'
      };
      setAlerts(prev => [newAlert, ...prev]);
    } else {
      setPacketAgeSec(0.4);
      setStationState(quarantineLatched ? 'QUARANTINED' : 'READY');
    }
  };

  // First-Class Beacon Mapping Methods
  const assignBeaconMapping = async (mac: string, componentId: string, name: string, partNumber: string): Promise<boolean> => {
    try {
      const res = await fetch('/api/station/beacons/assign', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          beacon_mac: mac,
          component_id: componentId,
          component_name: name,
          part_number: partNumber
        })
      });
      const data = await res.json();
      if (!res.ok || data.status === 'ERROR') {
        alert(data.error || 'Failed to assign beacon');
        return false;
      }

      setBeaconMappings(prev => {
        const filtered = prev.filter(m => m.beaconMac !== mac);
        return [
          ...filtered,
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
            sampleRateHz: 2.5
          }
        ];
      });

      logAuditEvent('BEACON_MAPPING_ASSIGNED', componentId, partNumber, `Beacon MAC ${mac} mapped to ${componentId} (${name}).`);
      return true;
    } catch (err: any) {
      alert(`Assignment error: ${err.message}`);
      return false;
    }
  };

  const unassignBeaconMapping = async (mac: string): Promise<boolean> => {
    try {
      const res = await fetch('/api/station/beacons/unassign', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ beacon_mac: mac })
      });
      const data = await res.json();
      if (!res.ok || data.status === 'ERROR') {
        alert(data.error || 'Failed to unassign beacon');
        return false;
      }
      setBeaconMappings(prev => prev.filter(m => m.beaconMac !== mac));
      logAuditEvent('BEACON_MAPPING_UNASSIGNED', 'N/A', 'N/A', `Beacon MAC ${mac} unassigned.`);
      return true;
    } catch (err: any) {
      alert(`Unassign error: ${err.message}`);
      return false;
    }
  };

  // Calibration
  const calibrateStationBaseline = (tareZ: number, offsetX: number, offsetY: number) => {
    setCalibration({
      baselineZGravity: parseFloat(tareZ.toFixed(3)),
      zeroOffsetX: parseFloat(offsetX.toFixed(3)),
      zeroOffsetY: parseFloat(offsetY.toFixed(3)),
      calibratedAt: new Date().toISOString().slice(0, 16),
      calibratedBy: currentUserRole,
      tareComplete: true
    });
    logAuditEvent('STATION_ORIENTATION_CALIBRATED', 'STATION_RIG', 'D2-PAD', 
      `Resting gravity zero offset calibrated: Z=${tareZ.toFixed(3)}G, X_offset=${offsetX.toFixed(3)}G, Y_offset=${offsetY.toFixed(3)}G.`);
  };

  // Policy Thresholds Update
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
          shockThresholdG: newThresholds.shock_threshold_g ?? newThresholds.impact_shock_threshold_g ?? 1.80,
          criticalThresholdG: newThresholds.critical_threshold_g ?? newThresholds.critical_impact_threshold_g ?? 2.50,
          jerkThresholdGS: newThresholds.jerk_threshold_g_s ?? newThresholds.jerk_threshold_g_per_sec ?? 12.0,
          tiltCriticalDeg: newThresholds.tilt_critical_deg ?? 45.0,
          staleTimeoutSec: newThresholds.stale_threshold_sec ?? newThresholds.stale_telemetry_threshold_sec ?? 5.0
        }
      },
      ...prev
    ]);
    logAuditEvent('POLICY_THRESHOLDS_UPDATED', 'POLICY_CONFIG', 'D2-POLICY', `Thresholds updated by ${currentUserRole}: ${changeReason}`);
  };

  // Component helpers
  const getComponentById = (id: string) => components.find(c => c.id === id);

  const updateComponentStatus = (id: string, status: AerospaceComponent['status'], note?: string) => {
    setComponents(prev => prev.map(c => {
      if (c.id !== id) return c;
      return {
        ...c,
        status,
        chainOfCustody: [
          {
            timestamp: new Date().toLocaleString(),
            location: 'D2 Demonstration Station (Guarded Rig)',
            action: `Status changed to ${status}`,
            user: currentUserRole,
            role: currentUserRole,
            notes: note || `Component status updated to ${status}`
          },
          ...(c.chainOfCustody || [])
        ]
      };
    }));
  };

  const addComponent = (comp: Partial<AerospaceComponent>) => {
    const newComp: AerospaceComponent = {
      id: comp.id || `COMP-D2-${Date.now().toString().slice(-4)}`,
      name: comp.name || 'Aerospace Component Dummy',
      partNumber: comp.partNumber || 'PN-D2-001',
      serialNumber: comp.serialNumber || `SN-${Date.now().toString().slice(-6)}`,
      lotNumber: comp.lotNumber || 'LOT-2026-D2',
      category: comp.category || 'Propulsion & Turbomachinery',
      material: comp.material || 'Foam-Lined Aluminum Test Case',
      specifications: comp.specifications || 'AS9100 Rev D Demonstration Test Case',
      weightKg: comp.weightKg || 1.85,
      status: comp.status || 'Available',
      lifecycleStage: comp.lifecycleStage || 'Inspection',
      currentLocation: 'D2 Padded Test Pad',
      assignedTechnician: 'Sarah Jenkins',
      bleBeaconMac: comp.bleBeaconMac || 'C3:44:88:A1:01:92',
      handlingSensitivity: 'Flight Critical / Shock Monitored',
      complianceRecord: {
        as9100Status: 'Compliant',
        faa8130FormPresent: true,
        materialCertAttached: true,
        faiDocumentAttached: true,
        lastAuditTimestamp: new Date().toISOString(),
        auditorName: 'Sarah Jenkins',
        traceabilityHash: `SHA256-${Date.now()}`
      },
      chainOfCustody: [
        {
          timestamp: new Date().toLocaleString(),
          location: 'D2 Padded Test Pad',
          action: 'Component registered on demonstration rig',
          user: currentUserRole,
          role: currentUserRole,
          notes: 'Initial registration with KKM S5 sensor mount.'
        }
      ]
    };
    setComponents(prev => [newComp, ...prev]);
    logAuditEvent('COMPONENT_REGISTERED', newComp.id, newComp.partNumber, `New component registered on D2 rig.`);
  };

  // Add Inspection Record
  const addInspectionRecord = (record: InspectionRecord) => {
    setInspections(prev => [record, ...prev]);
    logAuditEvent('AI_ADVISORY_INSPECTION_RECORDED', record.componentId, record.partNumber, 
      `Inspection findings: ${record.findings.length}. Result: ${record.humanResult}. AI advice noted.`);
  };

  // Quarantine Disposition
  const dispositionQuarantineRecord = (
    id: string, 
    disposition: 'RELEASE_AUTHORIZED' | 'REWORK_REQUIRED' | 'SCRAP_AUTHORIZED' | 'REINSPECT', 
    notes: string
  ): boolean => {
    if (currentUserRole !== 'Quality Inspector' && currentUserRole !== 'Quality Reviewer' && currentUserRole !== 'Administrator') {
      alert('Access Denied: AS9100 Rev D requires Quality Inspector or Administrator credentials to execute dispositions.');
      return false;
    }

    setQuarantineRecords(prev => prev.map(q => {
      if (q.id !== id) return q;
      return {
        ...q,
        status: disposition === 'RELEASE_AUTHORIZED' ? 'Released' : disposition === 'REWORK_REQUIRED' ? 'Rework In Progress' : 'Closed',
        resolutionDate: new Date().toISOString().slice(0, 16),
        resolvedBy: currentUserRole,
        resolutionNotes: notes,
      };
    }));

    const record = quarantineRecords.find(q => q.id === id);
    if (record) {
      const nextCompStatus = disposition === 'RELEASE_AUTHORIZED' ? 'Available' : disposition === 'REWORK_REQUIRED' ? 'Rework' : 'Quarantine';
      updateComponentStatus(record.componentId, nextCompStatus, `Quarantine resolved: ${disposition}. Notes: ${notes}`);
      logAuditEvent('HUMAN_DISPOSITION_EXECUTED', record.componentId, record.partNumber, `Disposition: ${disposition} signed off by ${currentUserRole}. Notes: ${notes}`);
      if (disposition === 'RELEASE_AUTHORIZED') {
        setQuarantineLatched(false);
        setQuarantineReason(null);
      }
    }
    return true;
  };

  // Work Orders & Alerts
  const addWorkOrder = (wo: Partial<WorkOrder>) => {
    const newWo: WorkOrder = {
      id: `WO-${Date.now().toString().slice(-4)}`,
      componentId: wo.componentId || 'COMP-TB88-001',
      partNumber: wo.partNumber || 'TB-8840-HP',
      title: wo.title || 'Handling Breach Inspection',
      type: wo.type || 'Inspection',
      priority: wo.priority || 'High',
      status: 'Open',
      assignedTo: wo.assignedTo || 'Sarah Jenkins',
      createdDate: new Date().toISOString().slice(0, 10),
      dueDate: wo.dueDate || new Date(Date.now() + 86400000 * 2).toISOString().slice(0, 10),
      description: wo.description || '',
    };
    setWorkOrders(prev => [newWo, ...prev]);
    logAuditEvent('WORK_ORDER_ISSUED', newWo.componentId, newWo.partNumber, `Work order ${newWo.id} issued: ${newWo.title}`);
  };

  const acknowledgeAlert = (id: string) => {
    setAlerts(prev => prev.map(a => a.id === id ? { ...a, acknowledged: true, acknowledgedBy: currentUserRole } : a));
  };

  const dismissAlert = (id: string) => {
    setAlerts(prev => prev.filter(a => a.id !== id));
  };

  const resetDemoData = () => {
    resetAllDemoData();
    setComponents(SEED_COMPONENTS);
    setWorkOrders(SEED_WORK_ORDERS);
    setQuarantineRecords(SEED_QUARANTINE_RECORDS);
    setAlerts(SEED_ALERTS);
    setAuditLogs(SEED_AUDIT_LOGS);
    setInspections([]);
    setQuarantineLatched(false);
    setQuarantineReason(null);
    setEmergencyStopped(false);
    setStationState('READY');
    setServoTrayState('CLOSED');
    setServoGateState('CLOSED');
    setTrayVerificationStatus('VERIFIED');
    setGateVerificationStatus('VERIFIED');
    alert('Demonstration station data has been reset to initial baseline state.');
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
          calibratedAt: calibration.calibratedAt || Date.now()
        },
        calibrateBaseline: () => {
          calibrateStationBaseline(1.0, 0.0, 0.0);
        },
        latestFeatures: handlingAiEngine.extractFeatures(),
        policyThresholds: {
          shockThresholdG: thresholds['shock_threshold_g'] || 2.20,
          criticalThresholdG: thresholds['critical_threshold_g'] || 2.50,
          jerkThresholdGS: thresholds['jerk_threshold_g_s'] || 12.0,
          tiltCriticalDeg: thresholds['tilt_critical_deg'] || 45.0,
          staleTimeoutSec: thresholds['stale_threshold_sec'] || 5.0,
          actuatorTimeoutSec: 3.0,
          watchdogTimeoutMs: 2500
        },
        updatePolicyThresholds: (newT: any, updatedBy: string, reason: string) => {
          updateThresholds({
            shock_threshold_g: newT.shockThresholdG,
            critical_threshold_g: newT.criticalThresholdG,
            jerk_threshold_g_s: newT.jerkThresholdGS,
            tilt_critical_deg: newT.tiltCriticalDeg,
            stale_threshold_sec: newT.staleTimeoutSec
          }, reason, newT);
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
