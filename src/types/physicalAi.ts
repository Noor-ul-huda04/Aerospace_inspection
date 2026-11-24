// Physical AI Station Types for Aerospace Component Handling & Inspection

export type NavigationTab = 
  | 'station'        // Station dashboard
  | 'components'     // Components management
  | 'events'         // Events & Quarantine
  | 'work_orders'    // Work Orders
  | 'ai_inspection'  // AI Inspection Workspace
  | 'audit_reports'  // Audit & Reports
  | 'test'           // Fault Injection & Scripted Cycles
  | 'settings';      // Settings & Thresholds

export type UserRole = 'Operator' | 'Quality Inspector' | 'Administrator';

export type StationOperationalState = 
  | 'READY'
  | 'MONITORING'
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
