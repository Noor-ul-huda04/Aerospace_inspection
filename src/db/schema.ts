import { pgTable, text, serial, timestamp, doublePrecision, integer, jsonb, boolean } from 'drizzle-orm/pg-core';
import { relations } from 'drizzle-orm';

// Users table (tied to Firebase Auth UID)
export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(), // Firebase Auth UID
  email: text('email').notNull(),
  role: text('role').default('QUALITY_ENGINEER').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// Aerospace Components
export const components = pgTable('components', {
  id: text('id').primaryKey(), // e.g. COMP-TB88-001
  name: text('name').notNull(),
  partNumber: text('part_number').notNull(),
  serialNumber: text('serial_number').notNull(),
  material: text('material').notNull(),
  shockLimitG: doublePrecision('shock_limit_g').notNull().default(2.5),
  jerkLimitGs: doublePrecision('jerk_limit_gs').notNull().default(15.0),
  tiltLimitDeg: doublePrecision('tilt_limit_deg').notNull().default(30.0),
  status: text('status').notNull().default('IN_SERVICE'),
  assignedBeaconMac: text('assigned_beacon_mac'),
  rfidTag: text('rfid_tag'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// Gateways & Hardware
export const gateways = pgTable('gateways', {
  gatewayId: text('gateway_id').primaryKey(),
  name: text('name').notNull(),
  model: text('model').notNull(),
  macAddress: text('mac_address').notNull(),
  ipAddress: text('ip_address'),
  protocol: text('protocol').notNull().default('HTTP_WEBHOOK'),
  status: text('status').notNull().default('ONLINE'),
  packetsReceived: integer('packets_received').default(0).notNull(),
  lastHeartbeat: timestamp('last_heartbeat').defaultNow().notNull(),
});

// Beacons / RFID Tracking sensors
export const beacons = pgTable('beacons', {
  beaconMac: text('beacon_mac').primaryKey(),
  beaconName: text('beacon_name').notNull(),
  model: text('model').notNull(),
  componentId: text('component_id'),
  batteryPct: integer('battery_pct').default(100).notNull(),
  rssi: integer('rssi').default(-60).notNull(),
  status: text('status').notNull().default('ACTIVE'),
  firmwareVersion: text('firmware_version'),
  lastSeen: timestamp('last_seen').defaultNow().notNull(),
});

// RFID & Beacon Telemetry / Tracking Events
export const telemetryReadings = pgTable('telemetry_readings', {
  id: serial('id').primaryKey(),
  beaconMac: text('beacon_mac').notNull(),
  componentId: text('component_id'),
  accelX: doublePrecision('accel_x').notNull(),
  accelY: doublePrecision('accel_y').notNull(),
  accelZ: doublePrecision('accel_z').notNull(),
  totalG: doublePrecision('total_g').notNull(),
  jerk: doublePrecision('jerk').default(0),
  tiltAngle: doublePrecision('tilt_angle').default(0),
  temperatureC: doublePrecision('temperature_c').default(22.0),
  batteryPct: integer('battery_pct').default(100),
  rssi: integer('rssi').default(-60),
  timestamp: timestamp('timestamp').defaultNow().notNull(),
});

// Handling Records & Shock Events
export const handlingEvents = pgTable('handling_events', {
  eventId: text('event_id').primaryKey(),
  componentId: text('component_id').notNull(),
  beaconMac: text('beacon_mac'),
  timestamp: timestamp('timestamp').defaultNow().notNull(),
  riskLevel: text('risk_level').notNull(), // NOMINAL, ELEVATED, CRITICAL
  peakG: doublePrecision('peak_g').notNull(),
  peakJerk: doublePrecision('peak_jerk').notNull(),
  peakTilt: doublePrecision('peak_tilt').notNull(),
  shockExceeded: text('shock_exceeded').notNull().default('false'),
  jerkExceeded: text('jerk_exceeded').notNull().default('false'),
  tiltExceeded: text('tilt_exceeded').notNull().default('false'),
  actionTaken: text('action_taken').notNull(),
  trayServoState: text('tray_servo_state').notNull(),
  releaseGateState: text('release_gate_state').notNull(),
  aiDisposition: text('ai_disposition'),
  aiExplanation: text('ai_explanation'),
});

// AI Inspection Results & Optical Vision Detect
export const aiInspectionResults = pgTable('ai_inspection_results', {
  id: serial('id').primaryKey(),
  componentId: text('component_id').notNull(),
  inspectionType: text('inspection_type').notNull(), // OPTICAL_VISION, GEMINI_MULTIMODAL, SHOCK_SPECTROGRAM
  disposition: text('disposition').notNull(), // PASS, REVIEW, REJECT, QUARANTINE
  confidenceScore: doublePrecision('confidence_score').notNull().default(0.95),
  flawsDetected: jsonb('flaws_detected'), // array of flaw objects or bounding boxes
  summary: text('summary').notNull(),
  recommendations: text('recommendations'),
  inspectorModel: text('inspector_model').default('Gemini 3.8 Flash').notNull(),
  timestamp: timestamp('timestamp').defaultNow().notNull(),
});

// Human Quality-Review Decisions & Inspection History
export const inspectionReviews = pgTable('inspection_reviews', {
  id: serial('id').primaryKey(),
  inspectionId: text('inspection_id').notNull().unique(), // INS-XXXX
  componentId: text('component_id').notNull(),
  disposition: text('disposition').notNull(), // APPROVED, REJECTED, QUARANTINED, REWORK
  inspectorId: text('inspector_id').notNull(), // badge or user id
  inspectorName: text('inspector_name').notNull(),
  findings: text('findings').notNull(),
  correctiveAction: text('corrective_action'),
  as9100Code: text('as9100_code').default('AS9100D-8.4.3'),
  signature: text('signature'),
  timestamp: timestamp('timestamp').defaultNow().notNull(),
});

// AS9100 Rev D Traceability Audit Logs
export const auditLogs = pgTable('audit_logs', {
  id: serial('id').primaryKey(),
  action: text('action').notNull(),
  performedBy: text('performed_by').notNull(),
  entityType: text('entity_type').notNull(),
  entityId: text('entity_id').notNull(),
  details: text('details').notNull(),
  timestamp: timestamp('timestamp').defaultNow().notNull(),
});

// Hardware Controllers (e.g. Raspberry Pi GPIO / Industrial Microcontroller / USB Serial)
export const hardwareControllers = pgTable('hardware_controllers', {
  controllerId: text('controller_id').primaryKey(),
  name: text('name').notNull(),
  controllerType: text('controller_type').notNull().default('GPIO_CONTROLLER'),
  portAddress: text('port_address').notNull().default('/dev/ttyUSB0'),
  baudRate: integer('baud_rate').notNull().default(115200),
  status: text('status').notNull().default('ONLINE'), // ONLINE, OFFLINE, FAULT, E_STOP_ACTIVE
  emergencyStop: boolean('emergency_stop').notNull().default(false),
  trayServoCommanded: text('tray_servo_commanded').notNull().default('CLOSED'),
  gateServoCommanded: text('gate_servo_commanded').notNull().default('OPEN_ALLOWED'),
  traySwitchFeedback: text('tray_switch_feedback').notNull().default('CLOSED_VERIFIED'),
  gateSwitchFeedback: text('gate_switch_feedback').notNull().default('GATE_OPEN_VERIFIED'),
  lastHeartbeat: timestamp('last_heartbeat').defaultNow().notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// Actuator Commands & Limit Switch Verification History
export const actuatorCommands = pgTable('actuator_commands', {
  id: serial('id').primaryKey(),
  commandId: text('command_id').notNull().unique(),
  actuator: text('actuator').notNull(), // INSPECTION_TRAY, RELEASE_GATE
  requestedAction: text('requested_action').notNull(), // OPEN, CLOSE, LOCK, UNLOCK, EMERGENCY_STOP
  commandedState: text('commanded_state').notNull(),
  confirmedFeedback: text('confirmed_feedback').notNull(), // CONFIRMED, MISMATCH_FAULT, TIMEOUT_FAULT, PENDING
  switchTrayState: text('switch_tray_state'),
  switchGateState: text('switch_gate_state'),
  mode: text('mode').notNull().default('simulation'), // simulation, hardware_test, live_hardware
  operatorId: text('operator_id').notNull().default('SYS_AUTO'),
  humanConfirmed: boolean('human_confirmed').notNull().default(false),
  reason: text('reason'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// Relations
export const usersRelations = relations(users, ({ many }) => ({
  inspections: many(inspectionReviews),
}));

export const componentsRelations = relations(components, ({ many }) => ({
  telemetry: many(telemetryReadings),
  handlingEvents: many(handlingEvents),
  aiInspections: many(aiInspectionResults),
  reviews: many(inspectionReviews),
}));

