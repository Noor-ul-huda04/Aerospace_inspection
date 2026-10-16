export type DemoVerticalId = 'aerospace';

export type PhysicalEngineType = 
  | 'identification'
  | 'sensing'
  | 'decision'
  | 'action';

export type BlePairingState = 
  | 'Unpaired'
  | 'Pairing'
  | 'Paired'
  | 'Connected (Live Hardware)'
  | 'Disconnected';

export type SmartLockState = 'Locked' | 'Unlocked';
export type MotorState = 'Stopped' | 'Running' | 'Emergency_Stopped';
export type AlertLightState = 'OFF' | 'WARNING' | 'ALERT' | 'CRITICAL';

export interface HardwareConnectionStatus {
  webBluetoothSupported: boolean;
  webBluetoothConnected: boolean;
  bluetoothDeviceName?: string;
  
  webSerialSupported: boolean;
  webSerialConnected: boolean;
  serialPortInfo?: string;

  edgeGatewayConnected: boolean;
  edgeGatewayUrl: string;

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
  spatialCoordinates: { x: number; y: number; z: number };
  zone: string;
  pairingState: BlePairingState;
  lastPacketTimestamp: string;
}

export interface BleAnchor {
  id: string;
  name: string;
  location: string;
  coordinates: { x: number; y: number; z: number };
  status: 'ONLINE' | 'OFFLINE';
  ipAddress: string;
}

export interface PhysicalAiEvent {
  id: string;
  timestamp: string;
  engine: PhysicalEngineType;
  severity: 'INFO' | 'SUCCESS' | 'WARNING' | 'CRITICAL';
  title: string;
  description: string;
  metadata?: Record<string, string | number | boolean>;
}

export type NavigationTab = 
  | 'dashboard'
  | 'components'
  | 'ai_inspection'
  | 'handling_monitor'
  | 'quality_review'
  | 'work_orders'
  | 'audit_reports'
  | 'spatial_tracking'
  | 'settings'
  | 'alerts';
