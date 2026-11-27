// Physical AI Station Types for Aerospace Component Handling & Inspection

export type NavigationTab =
  | 'station'       // 1. Dashboard
  | 'components'    // 2. Components & BLE Tracking
  | 'ai_inspection' // 3. AI Inspection
  | 'events'        // 4. Handling & Inspection History
  | 'alerts'        // 5. System Alerts
  | 'settings'      // 6. Settings
  | 'test';         // Engineering Verification Suite (via Settings)

export type UserRole = 'Operator' | 'Quality Inspector' | 'Administrator';

export type StationOperationalState =
  | 'READY'
  | 'MONITORING'
  | 'ELIGIBLE_FOR_RELEASE'
  | 'REVIEW_REQUIRED'
  | 'INSPECTION_REQUIRED'
  | 'QUARANTINED'
  | 'FAULT'
  | 'E_STOP';

export interface HardwareConnectionStatus {
  edgeGatewayConnected: boolean;
  edgeGatewayUrl: string;
  esp32ControllerConnected: boolean;
  esp32ControllerUrl: string;
}

export interface LiveBeaconPacket {
  dmac: string;
  first_type?: number;
  types?: number[];
  rssi: number;
  last_time?: string | number;
  vbatt_mv?: number;
  battery_pct?: number;
  temp_c?: number;
  adv_cnt?: number;
  sec_cnt?: number;
  uuid?: string;
  is_kkm?: boolean;
  packet_count?: number;
  has_accel?: boolean;
  accel_x?: number;
  accel_y?: number;
  accel_z?: number;
}
