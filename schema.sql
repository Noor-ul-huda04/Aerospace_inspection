-- =============================================================================
-- D2 Aerospace Component Handling Inspection System
-- PostgreSQL Database Schema conforming to AS9100 Rev D Aerospace Standards
-- =============================================================================

CREATE TABLE IF NOT EXISTS gateways (
    gateway_id VARCHAR(64) PRIMARY KEY,
    name VARCHAR(128) NOT NULL,
    model VARCHAR(64) NOT NULL DEFAULT 'GAO 217030 BLE Gateway',
    mac_address VARCHAR(32) NOT NULL UNIQUE,
    ip_address VARCHAR(45) NOT NULL,
    protocol VARCHAR(32) NOT NULL DEFAULT 'HTTP_WEBHOOK',
    status VARCHAR(32) NOT NULL DEFAULT 'ONLINE',
    packets_received BIGINT NOT NULL DEFAULT 0,
    last_heartbeat TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS beacons (
    beacon_mac VARCHAR(32) PRIMARY KEY,
    beacon_name VARCHAR(128) NOT NULL,
    model VARCHAR(64) NOT NULL DEFAULT 'KKM S5 Waterproof Sensor Beacon',
    component_id VARCHAR(64) NOT NULL,
    component_name VARCHAR(128) NOT NULL,
    battery_pct INT NOT NULL DEFAULT 100,
    rssi INT NOT NULL DEFAULT -65,
    status VARCHAR(32) NOT NULL DEFAULT 'ACTIVE',
    firmware_version VARCHAR(32) DEFAULT 'v2.4.1-KSensor',
    last_seen TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS telemetry_readings (
    id BIGSERIAL PRIMARY KEY,
    beacon_mac VARCHAR(32) NOT NULL REFERENCES beacons(beacon_mac) ON DELETE CASCADE,
    component_id VARCHAR(64) NOT NULL,
    gateway_id VARCHAR(64) NOT NULL REFERENCES gateways(gateway_id) ON DELETE CASCADE,
    accel_x NUMERIC(6, 3) NOT NULL,
    accel_y NUMERIC(6, 3) NOT NULL,
    accel_z NUMERIC(6, 3) NOT NULL,
    magnitude_g NUMERIC(6, 3) NOT NULL,
    jerk_g_per_sec NUMERIC(6, 2) NOT NULL,
    pitch_deg NUMERIC(5, 1) NOT NULL,
    roll_deg NUMERIC(5, 1) NOT NULL,
    temp_c NUMERIC(4, 1) NOT NULL,
    humidity_pct NUMERIC(4, 1) NOT NULL,
    rssi INT NOT NULL,
    quality VARCHAR(32) NOT NULL DEFAULT 'EXCELLENT',
    is_simulated BOOLEAN NOT NULL DEFAULT FALSE,
    recorded_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_telemetry_beacon_time ON telemetry_readings(beacon_mac, recorded_at DESC);
CREATE INDEX IF NOT EXISTS idx_telemetry_component_time ON telemetry_readings(component_id, recorded_at DESC);

CREATE TABLE IF NOT EXISTS handling_events (
    id VARCHAR(64) PRIMARY KEY,
    component_id VARCHAR(64) NOT NULL,
    beacon_mac VARCHAR(32) NOT NULL,
    event_type VARCHAR(64) NOT NULL, -- 'NORMAL' | 'SHOCK_EXCEEDED' | 'JERK_SPIKE' | 'TILT_VIOLATION'
    peak_g NUMERIC(6, 3) NOT NULL,
    peak_jerk NUMERIC(6, 2) NOT NULL,
    tilt_angle_deg NUMERIC(5, 1) NOT NULL,
    risk_level VARCHAR(32) NOT NULL, -- 'LOW' | 'MODERATE' | 'CRITICAL'
    quarantine_required BOOLEAN NOT NULL DEFAULT FALSE,
    tray_servo_state VARCHAR(32) NOT NULL DEFAULT 'CLOSED', -- 'CLOSED' | 'OPEN'
    release_gate_state VARCHAR(32) NOT NULL DEFAULT 'OPEN_ALLOWED', -- 'OPEN_ALLOWED' | 'CLOSED_LOCKED'
    limit_switches_verified BOOLEAN NOT NULL DEFAULT TRUE,
    ai_summary TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_handling_events_comp ON handling_events(component_id, created_at DESC);

CREATE TABLE IF NOT EXISTS inspections (
    id VARCHAR(64) PRIMARY KEY,
    event_id VARCHAR(64) REFERENCES handling_events(id) ON DELETE SET NULL,
    component_id VARCHAR(64) NOT NULL,
    inspector_id VARCHAR(64) NOT NULL,
    disposition VARCHAR(64) NOT NULL, -- 'PASSED_RELEASE_AUTHORIZED' | 'QUARANTINE_REWORK' | 'SCRAP'
    ndt_method VARCHAR(64) DEFAULT 'ULTRASONIC_CRACK_DETECTION',
    findings TEXT NOT NULL,
    as9100_signoff BOOLEAN NOT NULL DEFAULT TRUE,
    conducted_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS audit_logs (
    id BIGSERIAL PRIMARY KEY,
    action VARCHAR(128) NOT NULL,
    performed_by VARCHAR(128) NOT NULL,
    entity_type VARCHAR(64) NOT NULL,
    entity_id VARCHAR(64) NOT NULL,
    details TEXT,
    ip_source VARCHAR(45) DEFAULT '127.0.0.1',
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS hardware_controllers (
    controller_id VARCHAR(64) PRIMARY KEY,
    name VARCHAR(128) NOT NULL,
    controller_type VARCHAR(64) NOT NULL DEFAULT 'GPIO_CONTROLLER', -- 'GPIO_CONTROLLER' | 'USB_SERIAL' | 'REST_CONTROLLER' | 'SIMULATED'
    port_address VARCHAR(128) NOT NULL DEFAULT '/dev/ttyUSB0',
    baud_rate INT NOT NULL DEFAULT 115200,
    status VARCHAR(32) NOT NULL DEFAULT 'ONLINE', -- 'ONLINE' | 'OFFLINE' | 'FAULT' | 'E_STOP_ACTIVE'
    emergency_stop BOOLEAN NOT NULL DEFAULT FALSE,
    tray_servo_commanded VARCHAR(32) NOT NULL DEFAULT 'CLOSED',
    gate_servo_commanded VARCHAR(32) NOT NULL DEFAULT 'OPEN_ALLOWED',
    tray_switch_feedback VARCHAR(32) NOT NULL DEFAULT 'CLOSED_VERIFIED',
    gate_switch_feedback VARCHAR(32) NOT NULL DEFAULT 'GATE_OPEN_VERIFIED',
    last_heartbeat TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS actuator_commands (
    id BIGSERIAL PRIMARY KEY,
    command_id VARCHAR(64) NOT NULL UNIQUE,
    actuator VARCHAR(64) NOT NULL, -- 'INSPECTION_TRAY' | 'RELEASE_GATE'
    requested_action VARCHAR(32) NOT NULL, -- 'OPEN' | 'CLOSE' | 'LOCK' | 'UNLOCK' | 'EMERGENCY_STOP'
    commanded_state VARCHAR(32) NOT NULL, -- 'OPEN' | 'CLOSED' | 'CLOSED_LOCKED' | 'OPEN_ALLOWED'
    confirmed_feedback VARCHAR(32) NOT NULL, -- 'CONFIRMED' | 'MISMATCH_FAULT' | 'TIMEOUT_FAULT' | 'PENDING'
    switch_tray_state VARCHAR(32),
    switch_gate_state VARCHAR(32),
    mode VARCHAR(32) NOT NULL DEFAULT 'simulation', -- 'simulation' | 'hardware_test' | 'live_hardware'
    operator_id VARCHAR(64) NOT NULL DEFAULT 'SYS_AUTO',
    human_confirmed BOOLEAN NOT NULL DEFAULT FALSE,
    reason TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Seed Initial Gateway & KKM S5 Beacons
INSERT INTO gateways (gateway_id, name, model, mac_address, ip_address, protocol, status)
VALUES ('GAO-217030-BAY4', 'Receiving Bay 4 Gateway', 'GAO 217030 BLE Gateway', 'AC:23:3F:21:70:30', '192.168.1.145', 'HTTP_WEBHOOK', 'ONLINE')
ON CONFLICT (gateway_id) DO NOTHING;

INSERT INTO beacons (beacon_mac, beacon_name, model, component_id, component_name, battery_pct, rssi, status)
VALUES 
('C3:44:88:A1:01:92', 'Beacon 1 (HP Turbine Blade)', 'KKM S5 Waterproof Sensor Beacon', 'COMP-TB88-001', 'High-Pressure Turbine Blade', 96, -62, 'ACTIVE'),
('D4:55:92:B2:02:45', 'Beacon 2 (Wing Spar Section)', 'KKM S5 Waterproof Sensor Beacon', 'COMP-WS92-002', 'Composite Wing Spar Section', 91, -68, 'ACTIVE')
ON CONFLICT (beacon_mac) DO NOTHING;

INSERT INTO hardware_controllers (controller_id, name, controller_type, port_address, status, emergency_stop)
VALUES ('CTRL-RIG-BAY4', 'Primary Inspection Rig Controller', 'GPIO_CONTROLLER', '/dev/ttyACM0', 'ONLINE', FALSE)
ON CONFLICT (controller_id) DO NOTHING;

