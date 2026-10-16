export type DeviceType = 'accel' | 'rfid' | 'ble_position';

export type ReadingQuality = 'HIGH' | 'MEDIUM' | 'LOW' | 'STALE' | 'INVALID';

export interface AccelValue {
  x: number;
  y: number;
  z: number;
  totalG: number;
  pitchDeg: number;
  rollDeg: number;
  temperatureC?: number;
}

export interface RfidValue {
  epc: string;
  readerId: string;
  readerName: string;
  rssiDb: number;
}

export interface BlePositionValue {
  macAddress: string;
  zone: string;
  xRatio: number; // 0 - 1 percentage on floorplan
  yRatio: number; // 0 - 1 percentage on floorplan
  rssiDb: number;
}

export interface NormalizedDeviceReading {
  deviceId: string;
  type: DeviceType;
  value: AccelValue | RfidValue | BlePositionValue | number | string | any;
  unit: string;
  timestamp: string;
  quality: ReadingQuality;
  metadata?: Record<string, any>;
}

export interface DeviceCommand {
  targetId: string;
  command: 'SET_CONVEYOR_SPEED' | 'OPEN_TRAY' | 'CLOSE_TRAY' | 'OPEN_GATE' | 'CLOSE_GATE' | 'EMERGENCY_STOP' | 'PING';
  params?: Record<string, any>;
  requiresConfirmation?: boolean;
  confirmedBy?: string;
  reasoning?: string;
}

export interface CommandResult {
  success: boolean;
  command: string;
  timestamp: string;
  message: string;
  actuatorState?: string;
}

export interface DeviceAdapterStatus {
  adapterId: string;
  adapterName: string;
  connected: boolean;
  statusMessage: string;
  lastReadingTime?: number;
  isStale: boolean;
  reconnectAttempts: number;
}

export interface HardwareBomItem {
  item_number: number;
  name: string;
  qty: number;
  purpose: string;
  recommended_product: string;
  approx_price_usd: string;
  source: string;
  protocol: string;
  status: string;
}

export interface ServoMechanismState {
  servo_id: string;
  name: string;
  role: 'INSPECTION_TRAY' | 'RELEASE_GATE';
  angle_deg: number;
  target_angle_deg: number;
  state: string;
  min_angle: number;
  max_angle: number;
  response_time_ms: number;
  current_draw_ma: number;
}

export interface PositionSwitchState {
  switch_id: string;
  name: string;
  target_mechanism: string;
  state: 'VERIFIED' | 'DISCORDANT' | 'FAULT';
  contact_type: string;
  verified_position: string;
  hardware_pin: string;
  last_trigger_time: number;
}

export interface PhysicalStationState {
  mode: 'simulation' | 'real';
  gateway_mac: string;
  gateway_ip: string;
  gateway_status: string;
  gateway_power: string;
  packets_received_real: number;
  packets_generated_sim: number;
  active_scenario: string;
  connected_beacons: string[];
  last_heartbeat: number;
  servo_tray: ServoMechanismState;
  servo_gate: ServoMechanismState;
  switch_tray: PositionSwitchState;
  switch_gate: PositionSwitchState;
  workflow_step: string;
  handling_classification: string;
  inspection_required: boolean;
}

export interface IDeviceAdapter {
  adapterId: string;
  adapterName: string;
  connect(): Promise<boolean>;
  disconnect(): Promise<void>;
  onReading(callback: (reading: NormalizedDeviceReading) => void): () => void;
  sendCommand(cmd: DeviceCommand): Promise<CommandResult>;
  getStatus(): DeviceAdapterStatus;
}

