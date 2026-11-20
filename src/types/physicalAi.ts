// Physical AI Station Types for Aerospace Component Handling & Inspection

export type NavigationTab = 
  | 'station'              // Main live status, pipeline, chart, actuators, e-stop
  | 'components'           // Components & Beacon MAC mapping
  | 'ai_inspection'        // Gemini multimodal visual inspection workspace
  | 'events_quarantine'    // Handling events, quarantine management & inspector disposition
  | 'work_orders'          // Work orders linked to quarantined parts
  | 'reports'              // D2 custody logs, evaluation & audit reports
  | 'fault_injection'      // D2 fault-injection verification suite (12 faults)
  | 'settings';            // Operating mode, camera source & safety thresholds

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
