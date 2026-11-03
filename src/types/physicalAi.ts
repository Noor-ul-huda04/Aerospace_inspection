// Physical AI Station Types for Aerospace Demonstration Rig (D2)

export type NavigationTab = 
  | 'station'              // Main live status, pipeline, chart, actuators, e-stop
  | 'components'           // Components & Beacon MAC mapping
  | 'events_quarantine'    // Handling events, quarantine management & inspector disposition
  | 'work_orders'          // Work orders linked to quarantined parts
  | 'reports'              // AS9100 Rev D audit logs & reports with hash-chain
  | 'settings'             // Hardware setup wizard, calibration, threshold editor
  // Legacy tab aliases for backward compatibility
  | 'dashboard'
  | 'ai_inspection'
  | 'handling_monitor'
  | 'quality_review'
  | 'audit_reports'
  | 'alerts';

export type UserRole = 'Operator' | 'Quality Inspector' | 'Administrator';

export type StationOperationalState = 
  | 'READY'
  | 'MONITORING'
  | 'QUARANTINED'
  | 'FAULT'
  | 'E_STOP';

export interface HardwareConnectionStatus {
  webBluetoothSupported: boolean;
  webBluetoothConnected: boolean;
  bluetoothDeviceName?: string;
  
  webSerialSupported: boolean;
  webSerialConnected: boolean;
  serialPortInfo?: string;

  edgeGatewayConnected: boolean;
  edgeGatewayUrl: string;

  esp32ControllerConnected: boolean;
  esp32ControllerUrl: string;

  deviceMotionActive: boolean;
  cameraActive: boolean;
}

export interface BleBeaconDevice {
  id: string;
  assetId: string;
  name: string;
  deviceType: string;
  serialNumber: string;
  macAddress: string;
  rssi: number;
  batteryPercent: number;
  temperatureC: number;
  humidityPercent: number;
  accelerometer: { x: number; y: number; z: number; totalG: number };
  sampleRateHz: number;
  lastPacketTimestamp: string;
  packetAgeSec: number;
  isStale: boolean;
}

export interface PhysicalAiEvent {
  id: string;
  timestamp: string;
  severity: 'INFO' | 'SUCCESS' | 'WARNING' | 'CRITICAL';
  title: string;
  description: string;
  metadata?: Record<string, string | number | boolean>;
}
