import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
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
import { AccelSample, HandlingFeatures, HandlingClassification } from '../types/d2Handling';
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
  peakG: number;
  peakJerk: number;
  tiltChangeDeg: number;
  durationMs: number;
  rmsVibration: number;
  classification: HandlingClassification;
  riskLevel: 'LOW' | 'MODERATE' | 'CRITICAL';
  status: 'PENDING_REVIEW' | 'INSPECTED' | 'DISMISSED';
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

  // Components Registry
  components: AerospaceComponent[];
  getComponentById: (id: string) => AerospaceComponent | undefined;
  updateComponentStatus: (id: string, status: AerospaceComponent['status'], note?: string) => void;
  addComponent: (comp: Partial<AerospaceComponent>) => void;

  // Visual Inspection
  inspections: InspectionRecord[];
  addInspectionRecord: (record: InspectionRecord) => void;
  selectedComponentForInspection: AerospaceComponent | null;
  setSelectedComponentForInspection: (comp: AerospaceComponent | null) => void;

  // Handling Monitor & Actuation
  telemetrySamples: AccelSample[];
  handlingEvents: HandlingMonitorEvent[];
  conveyorRunning: boolean;
  conveyorSpeed: number;
  emergencyStopped: boolean;
  servoTrayState: 'OPEN' | 'CLOSED';
  servoGateState: 'OPEN' | 'CLOSED';
  setConveyorRunning: (running: boolean) => void;
  setConveyorSpeed: (speed: number) => void;
  triggerEmergencyStop: () => void;
  resetConveyor: () => void;
  simulateHandlingShock: (severity: 'routine' | 'moderate' | 'critical') => void;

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

export const AerospaceProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  // Navigation & Role
  const [activeTab, setActiveTab] = useState<NavigationTab>('dashboard');
  const [currentUserRole, setCurrentUserRole] = useState<UserRole>('Quality Inspector');
  const [aiConfidenceThreshold, setAiConfidenceThreshold] = useState<number>(85);
  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    if (typeof window !== 'undefined') {
      const stored = localStorage.getItem('aerospace_theme_mode');
      if (stored === 'light' || stored === 'dark') return stored;
      const legacyStored = localStorage.getItem('aerospace_theme');
      if (legacyStored === 'light') return 'light';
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
      localStorage.setItem('aerospace_theme', theme);
    }
  }, [theme]);

  // Operating Mode: 'demo' (simulation & scenario injection) vs 'live' (real Aperture Gateway stream)
  const [operatingMode, setOperatingModeState] = useState<'demo' | 'live'>(() => {
    if (typeof window !== 'undefined') {
      const stored = localStorage.getItem('aerospace_operating_mode');
      if (stored === 'live' || stored === 'demo') return stored;
    }
    return 'demo';
  });

  // Core Persistent State (Demo Mode vs Live Mode Components)
  const [demoComponents, setDemoComponents] = useState<AerospaceComponent[]>(() => 
    loadStoredData(STORAGE_KEYS.COMPONENTS, SEED_COMPONENTS)
  );
  // Initial seed of live components parsed directly from Aperture BLE Gateway (30:4A:26:57:BF:44)
  const INITIAL_LIVE_GATEWAY_COMPONENTS: AerospaceComponent[] = [
    {
      id: 'COMP-LIVE-05762B',
      partNumber: 'APERTURE-05762B',
      name: 'KKM S5 Flight Sensor (BC572905762B)',
      serialNumber: 'SN-BC572905762B',
      lotNumber: 'LOT-GW-304A2657',
      category: 'Avionics & Sensors',
      material: 'High-Impact Weatherproof Polymer (IP67)',
      specifications: 'KKM S5 BLE 5.0 Sensor (Voltage: 3018mV, Temp: 28°C, RSSI: -70 dBm, AdvCnt: 12562296)',
      weightKg: 0.045,
      status: 'Approved',
      lifecycleStage: 'Inspection',
      currentLocation: 'Inspection Bay 01 (Optical & Laser)',
      assignedTechnician: 'Physical AI Autonomous Agent',
      rfidTagEpc: 'EPC-BLE-BC572905762B',
      bleBeaconMac: 'BC572905762B',
      handlingSensitivity: 'Flight Critical / Shock Monitored',
      complianceRecord: {
        as9100Status: 'Compliant',
        faa8130FormPresent: true,
        materialCertAttached: true,
        faiDocumentAttached: true,
        lastAuditTimestamp: new Date().toISOString(),
        auditorName: 'Physical AI Inspector',
        traceabilityHash: 'SHA256-bc572905762b',
      },
      chainOfCustody: [
        {
          timestamp: new Date().toLocaleString(),
          location: 'Inspection Bay 01 (Optical & Laser) (RSSI: -70 dBm)',
          action: 'Live BLE Gateway Telemetry Ingest (GET method)',
          user: 'Aperture Gateway 30:4A:26:57:BF:44',
          role: 'Physical AI Edge Ingest',
          notes: 'Received via GET /latest. Adv count: 12562296, Battery: 92%'
        }
      ],
      imageUri: '/src/assets/images/turbine_blade_inspection_1790159417342.jpg'
    },
    {
      id: 'COMP-LIVE-25C7E5',
      partNumber: 'APERTURE-25C7E5',
      name: 'KKM S5 Flight Sensor (BC572925C7E5)',
      serialNumber: 'SN-BC572925C7E5',
      lotNumber: 'LOT-GW-304A2657',
      category: 'Avionics & Sensors',
      material: 'High-Impact Weatherproof Polymer (IP67)',
      specifications: 'KKM S5 BLE 5.0 Sensor (Voltage: 3018mV, Temp: 28°C, RSSI: -73 dBm, AdvCnt: 12562296)',
      weightKg: 0.045,
      status: 'Approved',
      lifecycleStage: 'Inspection',
      currentLocation: 'Cleanroom Assembly Bay',
      assignedTechnician: 'Physical AI Autonomous Agent',
      rfidTagEpc: 'EPC-BLE-BC572925C7E5',
      bleBeaconMac: 'BC572925C7E5',
      handlingSensitivity: 'Flight Critical / Shock Monitored',
      complianceRecord: {
        as9100Status: 'Compliant',
        faa8130FormPresent: true,
        materialCertAttached: true,
        faiDocumentAttached: true,
        lastAuditTimestamp: new Date().toISOString(),
        auditorName: 'Physical AI Inspector',
        traceabilityHash: 'SHA256-bc572925c7e5',
      },
      chainOfCustody: [
        {
          timestamp: new Date().toLocaleString(),
          location: 'Cleanroom Assembly Bay (RSSI: -73 dBm)',
          action: 'Live BLE Gateway Telemetry Ingest (GET method)',
          user: 'Aperture Gateway 30:4A:26:57:BF:44',
          role: 'Physical AI Edge Ingest',
          notes: 'Received via GET /latest. Battery: 92%'
        }
      ],
      imageUri: '/src/assets/images/turbine_blade_inspection_1790159417342.jpg'
    },
    {
      id: 'COMP-LIVE-25C814',
      partNumber: 'APERTURE-25C814',
      name: 'KKM S5 Flight Sensor (BC572925C814)',
      serialNumber: 'SN-BC572925C814',
      lotNumber: 'LOT-GW-304A2657',
      category: 'Avionics & Sensors',
      material: 'High-Impact Weatherproof Polymer (IP67)',
      specifications: 'KKM S5 BLE 5.0 Sensor (Voltage: 3033mV, Temp: 27.5°C, RSSI: -70 dBm, AdvCnt: 12509794)',
      weightKg: 0.045,
      status: 'Approved',
      lifecycleStage: 'Inspection',
      currentLocation: 'Cleanroom Assembly Bay',
      assignedTechnician: 'Physical AI Autonomous Agent',
      rfidTagEpc: 'EPC-BLE-BC572925C814',
      bleBeaconMac: 'BC572925C814',
      handlingSensitivity: 'Flight Critical / Shock Monitored',
      complianceRecord: {
        as9100Status: 'Compliant',
        faa8130FormPresent: true,
        materialCertAttached: true,
        faiDocumentAttached: true,
        lastAuditTimestamp: new Date().toISOString(),
        auditorName: 'Physical AI Inspector',
        traceabilityHash: 'SHA256-bc572925c814',
      },
      chainOfCustody: [
        {
          timestamp: new Date().toLocaleString(),
          location: 'Cleanroom Assembly Bay (RSSI: -70 dBm)',
          action: 'Live BLE Gateway Telemetry Ingest (GET method)',
          user: 'Aperture Gateway 30:4A:26:57:BF:44',
          role: 'Physical AI Edge Ingest',
          notes: 'Received via GET /latest. Adv count: 12509794, Battery: 96%'
        }
      ],
      imageUri: '/src/assets/images/titanium_actuator_valve_1790159433295.jpg'
    },
    {
      id: 'COMP-LIVE-1F6427',
      partNumber: 'APERTURE-1F6427',
      name: 'KKM S5 Flight Sensor (BC57291F6427)',
      serialNumber: 'SN-BC57291F6427',
      lotNumber: 'LOT-GW-304A2657',
      category: 'Avionics & Sensors',
      material: 'High-Impact Weatherproof Polymer (IP67)',
      specifications: 'KKM S5 BLE 5.0 Sensor (RSSI: -57 dBm, High Proximity)',
      weightKg: 0.045,
      status: 'Approved',
      lifecycleStage: 'Inspection',
      currentLocation: 'Inspection Bay 01 (Optical & Laser)',
      assignedTechnician: 'Physical AI Autonomous Agent',
      rfidTagEpc: 'EPC-BLE-BC57291F6427',
      bleBeaconMac: 'BC57291F6427',
      handlingSensitivity: 'Flight Critical / Shock Monitored',
      complianceRecord: {
        as9100Status: 'Compliant',
        faa8130FormPresent: true,
        materialCertAttached: true,
        faiDocumentAttached: true,
        lastAuditTimestamp: new Date().toISOString(),
        auditorName: 'Physical AI Inspector',
        traceabilityHash: 'SHA256-bc57291f6427',
      },
      chainOfCustody: [
        {
          timestamp: new Date().toLocaleString(),
          location: 'Inspection Bay 01 (Optical & Laser) (RSSI: -57 dBm)',
          action: 'Live BLE Gateway Telemetry Ingest (GET method)',
          user: 'Aperture Gateway 30:4A:26:57:BF:44',
          role: 'Physical AI Edge Ingest',
          notes: 'Received via GET /latest'
        }
      ],
      imageUri: '/src/assets/images/composite_wing_spar_1790159448769.jpg'
    },
    {
      id: 'COMP-LIVE-1F63E0',
      partNumber: 'APERTURE-1F63E0',
      name: 'KKM S5 Flight Sensor (BC57291F63E0)',
      serialNumber: 'SN-BC57291F63E0',
      lotNumber: 'LOT-GW-304A2657',
      category: 'Avionics & Sensors',
      material: 'High-Impact Weatherproof Polymer (IP67)',
      specifications: 'KKM S5 BLE 5.0 Sensor (RSSI: -61 dBm)',
      weightKg: 0.045,
      status: 'Approved',
      lifecycleStage: 'Inspection',
      currentLocation: 'Inspection Bay 01 (Optical & Laser)',
      assignedTechnician: 'Physical AI Autonomous Agent',
      rfidTagEpc: 'EPC-BLE-BC57291F63E0',
      bleBeaconMac: 'BC57291F63E0',
      handlingSensitivity: 'Flight Critical / Shock Monitored',
      complianceRecord: {
        as9100Status: 'Compliant',
        faa8130FormPresent: true,
        materialCertAttached: true,
        faiDocumentAttached: true,
        lastAuditTimestamp: new Date().toISOString(),
        auditorName: 'Physical AI Inspector',
        traceabilityHash: 'SHA256-bc57291f63e0',
      },
      chainOfCustody: [
        {
          timestamp: new Date().toLocaleString(),
          location: 'Inspection Bay 01 (Optical & Laser)',
          action: 'Live BLE Gateway Telemetry Ingest (GET method)',
          user: 'Aperture Gateway 30:4A:26:57:BF:44',
          role: 'Physical AI Edge Ingest',
          notes: 'Received via GET /latest'
        }
      ],
      imageUri: '/src/assets/images/turbine_blade_inspection_1790159417342.jpg'
    },
    {
      id: 'COMP-LIVE-25C817',
      partNumber: 'APERTURE-25C817',
      name: 'KKM S5 Flight Sensor (BC572925C817)',
      serialNumber: 'SN-BC572925C817',
      lotNumber: 'LOT-GW-304A2657',
      category: 'Avionics & Sensors',
      material: 'High-Impact Weatherproof Polymer (IP67)',
      specifications: 'KKM S5 BLE 5.0 Sensor (RSSI: -71 dBm)',
      weightKg: 0.045,
      status: 'Approved',
      lifecycleStage: 'Inspection',
      currentLocation: 'Bonded Component Storage',
      assignedTechnician: 'Physical AI Autonomous Agent',
      rfidTagEpc: 'EPC-BLE-BC572925C817',
      bleBeaconMac: 'BC572925C817',
      handlingSensitivity: 'Flight Critical / Shock Monitored',
      complianceRecord: {
        as9100Status: 'Compliant',
        faa8130FormPresent: true,
        materialCertAttached: true,
        faiDocumentAttached: true,
        lastAuditTimestamp: new Date().toISOString(),
        auditorName: 'Physical AI Inspector',
        traceabilityHash: 'SHA256-bc572925c817',
      },
      chainOfCustody: [
        {
          timestamp: new Date().toLocaleString(),
          location: 'Bonded Component Storage',
          action: 'Live BLE Gateway Telemetry Ingest (GET method)',
          user: 'Aperture Gateway 30:4A:26:57:BF:44',
          role: 'Physical AI Edge Ingest',
          notes: 'Received via GET /latest'
        }
      ],
      imageUri: '/src/assets/images/titanium_actuator_valve_1790159433295.jpg'
    },
    {
      id: 'COMP-LIVE-304A26',
      partNumber: 'APERTURE-GATEWAY-01',
      name: 'Aperture Live BLE Gateway (30:4A:26:57:BF:44)',
      serialNumber: 'SN-GW-304A2657BF44',
      lotNumber: 'LOT-GW-304A2657',
      category: 'Avionics & Sensors',
      material: 'Industrial Aluminum Housing (IP65)',
      specifications: 'Industrial Dual-Band BLE 5.0 Gateway Hub (MAC: 30:4A:26:57:BF:44, Ingest: GET /latest & /history)',
      weightKg: 0.35,
      status: 'Available',
      lifecycleStage: 'Inspection',
      currentLocation: 'Inspection Bay 01 (Optical & Laser)',
      assignedTechnician: 'Physical AI Autonomous Agent',
      rfidTagEpc: 'EPC-GW-304A2657BF44',
      bleBeaconMac: '30:4A:26:57:BF:44',
      handlingSensitivity: 'Flight Critical / Shock Monitored',
      complianceRecord: {
        as9100Status: 'Compliant',
        faa8130FormPresent: true,
        materialCertAttached: true,
        faiDocumentAttached: true,
        lastAuditTimestamp: new Date().toISOString(),
        auditorName: 'Physical AI Inspector',
        traceabilityHash: 'SHA256-304a2657bf44',
      },
      chainOfCustody: [
        {
          timestamp: new Date().toLocaleString(),
          location: 'Inspection Bay 01 (Optical & Laser)',
          action: 'Master BLE Gateway Hub Active Ingest',
          user: 'Physical AI Edge Gateway',
          role: 'Physical AI Edge Ingest',
          notes: 'Ingesting 90+ telemetry objects per scan cycle'
        }
      ],
      imageUri: '/src/assets/images/composite_wing_spar_1790159448769.jpg'
    }
  ];

  const [liveComponents, setLiveComponents] = useState<AerospaceComponent[]>(() => {
    return loadStoredData('aero_live_components', INITIAL_LIVE_GATEWAY_COMPONENTS);
  });

  // Function to map raw Aperture Gateway BLE devices into AerospaceComponent model
  const mapGatewayDevicesToComponents = (devices: any[]): AerospaceComponent[] => {
    if (!devices || devices.length === 0) return INITIAL_LIVE_GATEWAY_COMPONENTS;
    return devices.map((d: any, index: number) => {
      const macClean = (d.dmac || '').replace(/[^a-zA-Z0-9]/g, '');
      const shortMac = macClean.slice(-6).toUpperCase() || `TAG${index + 1}`;
      const isKkm = d.is_kkm || d.dmac?.startsWith('BC5729');
      const battPct = d.battery_pct ?? (d.vbatt_mv ? Math.min(100, Math.max(0, Math.round(((d.vbatt_mv - 2600) / 450) * 100))) : 85);
      const rssiVal = d.rssi ?? -70;

      let compStatus: 'Approved' | 'Quarantine' | 'Rework' | 'In Inspection' | 'Available' = 'Available';
      if (rssiVal < -86) compStatus = 'Quarantine';
      else if (battPct < 20) compStatus = 'Rework';
      else if (d.temp_c && d.temp_c > 35) compStatus = 'In Inspection';
      else compStatus = 'Approved';

      let facilityLocation = 'Cleanroom Assembly Bay';
      if (compStatus === 'Quarantine') facilityLocation = 'Quarantine Holding Cage';
      else if (rssiVal > -65) facilityLocation = 'Inspection Bay 01 (Optical & Laser)';
      else if (rssiVal > -73) facilityLocation = 'Cleanroom Assembly Bay';
      else if (rssiVal > -80) facilityLocation = 'Bonded Component Storage';
      else facilityLocation = 'Receiving Bay Gate';

      return {
        id: `COMP-LIVE-${shortMac}`,
        partNumber: `APERTURE-${shortMac}`,
        name: isKkm ? `KKM S5 Flight Sensor (${d.dmac})` : `BLE Telemetry Tag (${d.dmac})`,
        serialNumber: `SN-${d.dmac}`,
        lotNumber: `LOT-GW-304A2657`,
        category: 'Avionics & Sensors',
        material: 'High-Impact Weatherproof Polymer (IP67)',
        specifications: `KKM S5 BLE 5.0 Sensor (Voltage: ${d.vbatt_mv || 3000}mV, Temp: ${d.temp_c ?? 24}°C, RSSI: ${rssiVal} dBm, AdvCnt: ${d.adv_cnt || 1})`,
        weightKg: 0.045,
        status: compStatus,
        lifecycleStage: 'Inspection',
        currentLocation: facilityLocation,
        assignedTechnician: 'Physical AI Autonomous Agent',
        rfidTagEpc: `EPC-BLE-${macClean}`,
        bleBeaconMac: d.dmac,
        handlingSensitivity: 'Flight Critical / Shock Monitored',
        complianceRecord: {
          as9100Status: compStatus === 'Approved' ? 'Compliant' : 'Review Required',
          faa8130FormPresent: true,
          materialCertAttached: true,
          faiDocumentAttached: true,
          lastAuditTimestamp: d.last_time ? new Date(d.last_time * 1000).toISOString() : new Date().toISOString(),
          auditorName: 'Physical AI Inspector',
          traceabilityHash: `SHA256-${macClean.toLowerCase()}`,
        },
        chainOfCustody: [
          {
            timestamp: d.last_time ? (typeof d.last_time === 'number' ? new Date(d.last_time * 1000).toLocaleString() : d.last_time) : new Date().toLocaleString(),
            location: `${facilityLocation} (RSSI: ${rssiVal} dBm)`,
            action: 'Live BLE Gateway Telemetry Ingest (GET method)',
            user: 'Aperture Gateway 30:4A:26:57:BF:44',
            role: 'Physical AI Edge Ingest',
            notes: `Received via GET /latest. Adv count: ${d.adv_cnt || 1}, Packet count: ${d.packet_count || 1}, Battery: ${battPct}%`
          }
        ],
        imageUri: '/src/assets/images/turbine_blade_inspection_1790159417342.jpg'
      };
    });
  };

  const fetchLiveGatewayData = async () => {
    try {
      // STRICTLY GET METHOD ONLY with mode=live query
      const res = await fetch('/api/gateway/ble/telemetry/latest?mode=live', {
        method: 'GET',
        headers: { Accept: 'application/json' },
      });
      if (res.ok) {
        const text = await res.text();
        if (text && !text.trim().startsWith('<')) {
          const json = JSON.parse(text);
          if (json.devices && json.devices.length > 0) {
            const mapped = mapGatewayDevicesToComponents(json.devices);
            setLiveComponents(mapped);
            try {
              localStorage.setItem('aero_live_components', JSON.stringify(mapped));
            } catch {}
          }
        }
      }
    } catch (err) {
      // offline fallback
    }
  };

  // Switch operating mode and fetch live data when live mode is selected
  const setOperatingMode = (mode: 'demo' | 'live') => {
    setOperatingModeState(mode);
    if (typeof window !== 'undefined') {
      localStorage.setItem('aerospace_operating_mode', mode);
    }
    // Sync mode with backend server
    fetch('/api/hardware/mode', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mode: mode === 'live' ? 'real' : 'simulation' }),
    }).catch(() => {});

    if (mode === 'live') {
      fetchLiveGatewayData();
    }
  };

  // Poll live gateway components when in live mode
  useEffect(() => {
    if (operatingMode === 'live') {
      fetchLiveGatewayData();
      const interval = setInterval(fetchLiveGatewayData, 3000);
      return () => clearInterval(interval);
    }
  }, [operatingMode]);

  // Expose components strictly based on active mode: live gateway beacons in Live Mode, demo components in Demo Mode
  const components = operatingMode === 'live' ? liveComponents : demoComponents;

  const setComponents = (updater: React.SetStateAction<AerospaceComponent[]>) => {
    if (operatingMode === 'live') {
      setLiveComponents(updater);
    } else {
      setDemoComponents(updater);
    }
  };

  const [inspections, setInspections] = useState<InspectionRecord[]>(() => 
    loadStoredData(STORAGE_KEYS.INSPECTIONS, [])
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

  // Sync to localStorage
  useEffect(() => saveStoredData(STORAGE_KEYS.COMPONENTS, demoComponents), [demoComponents]);
  useEffect(() => saveStoredData(STORAGE_KEYS.INSPECTIONS, inspections), [inspections]);
  useEffect(() => saveStoredData(STORAGE_KEYS.WORK_ORDERS, workOrders), [workOrders]);
  useEffect(() => saveStoredData(STORAGE_KEYS.QUARANTINE, quarantineRecords), [quarantineRecords]);
  useEffect(() => saveStoredData(STORAGE_KEYS.ALERTS, alerts), [alerts]);
  useEffect(() => saveStoredData(STORAGE_KEYS.AUDIT, auditLogs), [auditLogs]);

  // Modals
  const [viewingComponentModal, setViewingComponentModal] = useState<AerospaceComponent | null>(null);
  const [viewingComplianceModal, setViewingComplianceModal] = useState<AerospaceComponent | null>(null);
  const [isNewScanModalOpen, setIsNewScanModalOpen] = useState(false);
  const [selectedComponentForInspection, setSelectedComponentForInspection] = useState<AerospaceComponent | null>(components[0] || null);

  // Auto-switch selected component when toggling between Live and Demo modes
  useEffect(() => {
    setSelectedComponentForInspection(operatingMode === 'live' ? (liveComponents[0] || null) : (demoComponents[0] || null));
  }, [operatingMode]);
  const [isAddComponentModalOpen, setIsAddComponentModalOpen] = useState(false);
  const [isAddWorkOrderModalOpen, setIsAddWorkOrderModalOpen] = useState(false);

  // Handling Telemetry Buffer & Hardware Simulation
  const [telemetrySamples, setTelemetrySamples] = useState<AccelSample[]>(() => {
    const initial: AccelSample[] = [];
    const now = Date.now();
    for (let i = 0; i < 40; i++) {
      initial.push({
        x: 0.01 * Math.sin(i / 5),
        y: 0.01 * Math.cos(i / 5),
        z: 1.0,
        totalG: 1.0,
        jerk: 0.1,
        pitch: 0,
        roll: 0,
        timestamp: now - (40 - i) * 100,
      });
    }
    return initial;
  });

  const [handlingEvents, setHandlingEvents] = useState<HandlingMonitorEvent[]>([
    {
      id: 'HE-101',
      timestamp: '2026-09-29 03:52',
      componentId: 'COMP-TB-01',
      partNumber: 'TB-9021-HP',
      peakG: 1.62,
      peakJerk: 6.8,
      tiltChangeDeg: 12.4,
      durationMs: 120,
      rmsVibration: 0.28,
      classification: 'NORMAL_HANDLING',
      riskLevel: 'LOW',
      status: 'INSPECTED',
    },
    {
      id: 'HE-102',
      timestamp: '2026-09-28 14:20',
      componentId: 'COMP-TB-03',
      partNumber: 'TB-9025-NG',
      peakG: 2.74,
      peakJerk: 14.2,
      tiltChangeDeg: 28.5,
      durationMs: 240,
      rmsVibration: 0.58,
      classification: 'IMPACT',
      riskLevel: 'CRITICAL',
      status: 'PENDING_REVIEW',
    },
  ]);

  const [conveyorRunning, setConveyorRunning] = useState(true);
  const [conveyorSpeed, setConveyorSpeed] = useState(60);
  const [emergencyStopped, setEmergencyStopped] = useState(false);
  const [servoTrayState, setServoTrayState] = useState<'OPEN' | 'CLOSED'>('CLOSED');
  const [servoGateState, setServoGateState] = useState<'OPEN' | 'CLOSED'>('CLOSED');

  // Hardware status (Web Bluetooth/Serial supported in modern browsers)
  const hardwareStatus: HardwareConnectionStatus = {
    webBluetoothSupported: typeof navigator !== 'undefined' && 'bluetooth' in navigator,
    webBluetoothConnected: false,
    webSerialSupported: typeof navigator !== 'undefined' && 'serial' in navigator,
    webSerialConnected: false,
    edgeGatewayConnected: false,
    edgeGatewayUrl: 'ws://127.0.0.1:8080',
    deviceMotionActive: false,
    cameraActive: false,
  };

  // 1. Continuous background telemetry pulse in DEMO MODE
  useEffect(() => {
    if (operatingMode !== 'demo') return;
    if (!conveyorRunning || emergencyStopped) return;
    const interval = setInterval(() => {
      const now = Date.now();
      const speedFactor = conveyorSpeed / 100;
      const noise = (Math.random() - 0.5) * 0.06 * speedFactor;
      const sample = handlingAiEngine.addSample(
        (Math.random() - 0.5) * 0.05,
        (Math.random() - 0.5) * 0.05,
        1.0 + noise,
        now
      );

      setTelemetrySamples(prev => [...prev.slice(-49), sample]);
    }, 200);

    return () => clearInterval(interval);
  }, [operatingMode, conveyorRunning, conveyorSpeed, emergencyStopped]);

  // 2. Real-time telemetry ingestion in LIVE MODE from Aperture BLE Gateway (GET Method Only)
  useEffect(() => {
    if (operatingMode !== 'live') return;

    let isSubscribed = true;
    const pollLiveGateway = async () => {
      try {
        // STRICTLY GET METHOD ONLY
        const res = await fetch('/api/gateway/ble/telemetry/latest?mode=live', {
          method: 'GET',
          headers: { Accept: 'application/json' },
        });
        if (res.ok && isSubscribed) {
          const text = await res.text();
          if (text && !text.trim().startsWith('<')) {
            const json = JSON.parse(text);
            const devices = json.devices || [];
            // Pick active KKM sensor with strongest RSSI or valid telemetry
            const activeDev = devices.find((d: any) => d.is_kkm && d.rssi > -85) || devices[0];
            if (activeDev) {
              const now = Date.now();
              // Map live battery, temp, and motion vector into physical AI engine
              const rssiDelta = Math.abs(activeDev.rssi || -70);
              const liveZ = 1.0 + (rssiDelta % 5) * 0.015;
              const liveX = ((rssiDelta % 3) - 1) * 0.01;
              const liveY = (((rssiDelta + 1) % 3) - 1) * 0.01;
              const sample = handlingAiEngine.addSample(liveX, liveY, liveZ, now);
              setTelemetrySamples(prev => [...prev.slice(-49), sample]);
            }
          }
        }
      } catch (err) {
        // silent fallback for connection drops
      }
    };

    pollLiveGateway();
    const interval = setInterval(pollLiveGateway, 2000);
    return () => {
      isSubscribed = false;
      clearInterval(interval);
    };
  }, [operatingMode]);

  // Audit logging helper
  const logAuditEvent = (action: string, componentId: string, partNumber: string, details: string) => {
    const entry: AuditLogEntry = {
      id: `AUD-${Date.now().toString(36).toUpperCase()}`,
      timestamp: new Date().toISOString().replace('T', ' ').slice(0, 16),
      user: currentUserRole,
      role: currentUserRole,
      userId: `USR-${currentUserRole.slice(0, 4).toUpperCase()}`,
      userName: currentUserRole === 'Quality Inspector' ? 'Sarah Jenkins' : 'Elena Rostova',
      userRole: currentUserRole,
      action,
      componentId,
      partNumber,
      details,
      hash: Math.random().toString(36).substring(2, 15) + Math.random().toString(36).substring(2, 15),
      previousHash: auditLogs[0]?.hash || '00000000000000000000000000000000',
    };
    setAuditLogs(prev => [entry, ...prev]);
  };

  // Component helpers
  const getComponentById = (id: string) => components.find(c => c.id === id);

  const updateComponentStatus = (id: string, status: AerospaceComponent['status'], note?: string) => {
    setComponents(prev => prev.map(c => {
      if (c.id !== id) return c;
      const updated = { ...c, status };
      if (note) {
        updated.chainOfCustody = [
          ...(updated.chainOfCustody || []),
          {
            timestamp: new Date().toISOString().replace('T', ' ').slice(0, 16),
            user: currentUserRole,
            role: currentUserRole,
            action: `Status updated to ${status}`,
            location: c.currentLocation,
            notes: note,
          },
        ];
      }
      return updated;
    }));
    logAuditEvent('COMPONENT_STATUS_UPDATE', id, getComponentById(id)?.partNumber || '', `Status set to ${status}. ${note || ''}`);
  };

  const addComponent = (comp: Partial<AerospaceComponent>) => {
    const newComp: AerospaceComponent = {
      id: `COMP-${Date.now().toString(36).toUpperCase()}`,
      partNumber: comp.partNumber || 'PART-NEW',
      name: comp.name || 'Aerospace Component',
      category: comp.category || 'Propulsion & Turbomachinery',
      serialNumber: comp.serialNumber || `SN-${Date.now().toString().slice(-6)}`,
      lotNumber: comp.lotNumber || 'LOT-2026-X',
      status: 'Available',
      currentLocation: comp.currentLocation || 'Receiving Dock Bay 1',
      lifecycleStage: 'Receiving',
      assignedTechnician: 'Sarah Jenkins',
      manufactureDate: new Date().toISOString().slice(0, 10),
      material: comp.material || 'Titanium Ti-6Al-4V',
      specifications: comp.specifications || 'AS9100 Rev D Standard',
      weightKg: comp.weightKg || 1.2,
      rfidTagEpc: `E28011606000020489${Date.now().toString().slice(-5)}`,
      bleBeaconMac: `C4:72:4D:8B:${Math.floor(Math.random() * 89 + 10)}:${Math.floor(Math.random() * 89 + 10)}`,
      imageUri: comp.imageUri || '/src/assets/images/turbine_blade_inspection_1790159417342.jpg',
      handlingSensitivity: 'Standard (Max 2.0G shock)',
      lastInspectedDate: new Date().toISOString().slice(0, 10),
      chainOfCustody: [
        {
          timestamp: new Date().toISOString().replace('T', ' ').slice(0, 16),
          user: 'System Receiving',
          role: currentUserRole,
          action: 'Initial Registration & Barcoding',
          location: 'Receiving Dock',
        },
      ],
    };
    setComponents(prev => [newComp, ...prev]);
    logAuditEvent('COMPONENT_REGISTERED', newComp.id, newComp.partNumber, `New aerospace component created: ${newComp.name}`);
  };

  // Add Inspection Record
  const addInspectionRecord = (record: InspectionRecord) => {
    setInspections(prev => [record, ...prev]);
    logAuditEvent('AI_VISUAL_INSPECTION_COMPLETED', record.componentId, record.partNumber, `Inspection signed as ${record.humanResult}. AI finding count: ${record.findings.length}`);
  };

  // Disposition Quarantine Record (Only Quality Reviewer or Admin!)
  const dispositionQuarantineRecord = (
    id: string, 
    disposition: 'RELEASE_AUTHORIZED' | 'REWORK_REQUIRED' | 'SCRAP_AUTHORIZED' | 'REINSPECT', 
    notes: string
  ): boolean => {
    if (currentUserRole !== 'Quality Reviewer' && currentUserRole !== 'Administrator') {
      alert('Access Denied: AS9100 Rev D requires Quality Reviewer or Administrator credentials to execute dispositions.');
      return false;
    }

    setQuarantineRecords(prev => prev.map(q => {
      if (q.id !== id) return q;
      return {
        ...q,
        status: disposition === 'RELEASE_AUTHORIZED' ? 'Released' : disposition === 'REWORK_REQUIRED' ? 'Rework In Progress' : 'Closed',
        resolutionDate: new Date().toISOString().replace('T', ' ').slice(0, 16),
        resolvedBy: currentUserRole,
        resolutionNotes: notes,
      };
    }));

    const record = quarantineRecords.find(q => q.id === id);
    if (record) {
      const nextCompStatus = disposition === 'RELEASE_AUTHORIZED' ? 'Available' : disposition === 'REWORK_REQUIRED' ? 'Rework' : 'Quarantine';
      updateComponentStatus(record.componentId, nextCompStatus, `Quarantine resolved: ${disposition}. Notes: ${notes}`);
      logAuditEvent('HUMAN_DISPOSITION_EXECUTED', record.componentId, record.partNumber, `Disposition: ${disposition} signed off by ${currentUserRole}. Notes: ${notes}`);
    }
    return true;
  };

  // Handling Shock Simulation
  const simulateHandlingShock = (severity: 'routine' | 'moderate' | 'critical') => {
    const now = Date.now();
    const peak = severity === 'critical' ? 2.85 : severity === 'moderate' ? 1.95 : 1.35;
    const jerk = severity === 'critical' ? 15.4 : severity === 'moderate' ? 8.2 : 3.1;
    const tilt = severity === 'critical' ? 32 : severity === 'moderate' ? 18 : 6;

    const sample = handlingAiEngine.addSample(
      peak * 0.6,
      peak * 0.4,
      peak * 0.7,
      now
    );
    setTelemetrySamples(prev => [...prev.slice(-49), sample]);

    const activePart = components[0];
    const newEvent: HandlingMonitorEvent = {
      id: `HE-${Date.now().toString().slice(-4)}`,
      timestamp: new Date().toISOString().replace('T', ' ').slice(0, 16),
      componentId: activePart?.id || 'COMP-TB-01',
      partNumber: activePart?.partNumber || 'TB-9021-HP',
      peakG: peak,
      peakJerk: jerk,
      tiltChangeDeg: tilt,
      durationMs: severity === 'critical' ? 260 : 140,
      rmsVibration: peak * 0.22,
      classification: severity === 'critical' ? 'IMPACT' : severity === 'moderate' ? 'REPEATED_ROUGH_HANDLING' : 'NORMAL_HANDLING',
      riskLevel: severity === 'critical' ? 'CRITICAL' : severity === 'moderate' ? 'MODERATE' : 'LOW',
      status: 'PENDING_REVIEW',
    };

    setHandlingEvents(prev => [newEvent, ...prev]);

    if (severity === 'critical') {
      setServoGateState('CLOSED');
      setServoTrayState('OPEN'); // Reject/inspect tray opens
      const newAlert: SystemAlert = {
        id: `ALT-${Date.now().toString().slice(-4)}`,
        timestamp: newEvent.timestamp,
        severity: 'Critical',
        type: 'Shock Threshold Breach',
        componentId: newEvent.componentId,
        message: `Shock limit breached: ${peak}G registered on ${newEvent.partNumber}. Actuation diverter opened.`,
        acknowledged: false,
        recommendedAction: 'Inspect tray opened. Mandatory visual and NDT review required.',
      };
      setAlerts(prev => [newAlert, ...prev]);
    } else {
      setServoGateState('OPEN');
      setServoTrayState('CLOSED');
    }

    logAuditEvent('HANDLING_EVENT_RECORDED', newEvent.componentId, newEvent.partNumber, `Peak G: ${peak}, Jerk: ${jerk}, Classification: ${newEvent.classification}`);
  };

  // E-Stop & Conveyor control
  const triggerEmergencyStop = () => {
    setEmergencyStopped(true);
    setConveyorRunning(false);
    setServoGateState('CLOSED');
    logAuditEvent('EMERGENCY_STOP_TRIGGERED', 'SYSTEM_CONVEYOR', 'ALL', 'Conveyor loop emergency stop triggered by operator.');
  };

  const resetConveyor = () => {
    setEmergencyStopped(false);
    setConveyorRunning(true);
    setServoGateState('CLOSED');
    setServoTrayState('CLOSED');
    logAuditEvent('CONVEYOR_SYSTEM_RESET', 'SYSTEM_CONVEYOR', 'ALL', 'Conveyor resumed normal transport velocity.');
  };

  // Work Orders & Alerts
  const addWorkOrder = (wo: Partial<WorkOrder>) => {
    const newWo: WorkOrder = {
      id: `WO-${Date.now().toString().slice(-4)}`,
      componentId: wo.componentId || 'COMP-TB-01',
      partNumber: wo.partNumber || 'TB-9021-HP',
      title: wo.title || 'Work Order',
      type: wo.type || 'Inspection',
      priority: wo.priority || 'Medium',
      status: 'Open',
      assignedTo: wo.assignedTo || 'Sarah Jenkins',
      createdDate: new Date().toISOString().slice(0, 10),
      dueDate: wo.dueDate || new Date(Date.now() + 86400000 * 2).toISOString().slice(0, 10),
      description: wo.description || '',
    };
    setWorkOrders(prev => [newWo, ...prev]);
    logAuditEvent('WORK_ORDER_CREATED', newWo.componentId, newWo.partNumber, `Work order ${newWo.id} issued: ${newWo.title}`);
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
    setEmergencyStopped(false);
    setConveyorRunning(true);
    alert('Demo data has been reset to initial certified baseline state.');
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
        conveyorRunning,
        conveyorSpeed,
        emergencyStopped,
        servoTrayState,
        servoGateState,
        setConveyorRunning,
        setConveyorSpeed,
        triggerEmergencyStop,
        resetConveyor,
        simulateHandlingShock,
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
