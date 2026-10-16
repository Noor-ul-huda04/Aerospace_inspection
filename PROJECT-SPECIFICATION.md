# D2 Aerospace Component Handling Inspection System
## Complete Engineering Specification & Architectural Implementation

**Standard Compliance:** AS9100 Rev D (Clause 8.5.4 Handling, Storage & Preservation)  
**Primary Hardware:** GAO 217030 BLE Gateway & KKM S5 Waterproof Sensor Beacons (x2)  
**Software Pipeline Architecture:** Synthetic Data → Same Software Pipeline → Real Hardware  

---

## 1. Project Overview

The **D2 Aerospace Component Handling Inspection System** is an end-to-end Physical AI solution engineered to monitor, evaluate, and trace the handling conditions of flight-critical aerospace hardware. The platform guarantees that any mechanical shock, abnormal vibration, or improper angular rotation exceeding safety thresholds immediately triggers automated physical interlocks, quarantines the component for Non-Destructive Testing (NDT), records an immutable audit log, and invokes **Google Gemini 3.8 Flash** for structural damage reasoning.

### Key Objectives:
1. **Continuous Telemetry Tracking**: Capture 3-axis acceleration (X, Y, Z), vector shock magnitude, jerk rate ($dG/dt$), and 3D orientation (pitch/roll) using **KKM S5 BLE sensor beacons** attached to sensitive aerospace parts.
2. **Deterministic Safety Gating**: Enforce hard AS9100 safety thresholds:
   - Nominal Transit: $\approx 1.0G$, Jerk $< 3.0 G/s$, Tilt $< 20^\circ$
   - Warning Level: $\ge 1.8G$, Jerk $\ge 7.0 G/s$
   - Critical Quarantine: $\ge 2.5G$, Jerk $\ge 12.0 G/s$, Tilt $\ge 45^\circ$
3. **Physical Actuation & Interlock**:
   - Automated Diverter Tray Servo opens ($90^\circ$) to route suspect hardware into an NDT holding bay.
   - Miniature Release Gate Servo locks ($0^\circ$), mechanically preventing parts from continuing down the production line until cleared by a certified human inspector.
4. **Multimodal AI Reasoning**: Utilize **Google Gemini 3.8 Flash** (`gemini-3.8-flash`) to analyze impact profiles, assess microstructural damage risks (single-crystal superalloy lattice strain or composite delamination), and recommend specific NDT inspection techniques (Ultrasonic or Eddy Current).
5. **AS9100 Traceability**: Store full time-series readings, handling events, inspector sign-offs, and immutable audit logs in **PostgreSQL**.

---

## 2. Hardware Data Flow

```text
[AEROSPACE COMPONENT]
   │ (e.g. COMP-TB88-001 HP Turbine Blade / COMP-WS92-002 Wing Spar)
   ▼
[KKM S5 SENSOR BEACON]
   │ BLE 5.0 Broadcast (2.5 Hz / 400ms interval)
   │ KSensor Advertisement: MAC, Battery, Temp, Humidity, Accel X/Y/Z
   ▼
[GAO 217030 BLE GATEWAY]
   │ Scans 2.4 GHz Advertisements, parses KSensor Frames
   │ Transmits via Ethernet / Wi-Fi over HTTP Webhook (or MQTT)
   ▼
[HARDWARE ABSTRACTION LAYER]
   │ Adapter Selection: Gao217030GatewayAdapter ⟷ KkmS5SimulatorAdapter
   │ Output: NormalizedTelemetry (Standardized across Real & Simulated)
   ▼
[DETERMINISTIC PHYSICS & AS9100 RULES ENGINE]
   │ Computes: Vector Magnitude, Jerk Rate (G/s), Pitch, Roll
   │ If Shock >= 2.5G: Trigger Tray OPEN & Release Gate LOCKED
   ▼
[GEMINI 3.8 FLASH AI ENGINE]
   │ Evaluates microstructural fatigue & AS9100 Clause 8.5.4 recommendations
   ▼
[POSTGRESQL DATABASE & AUDIT LOG]
   │ Persists: gateways, beacons, telemetry_readings, handling_events, inspections
   ▼
[REAL-TIME WEBSOCKET & REACT DASHBOARD]
   │ Pushes 2.5 Hz live telemetry, dials, 3D orientation, and operator clearance
```

---

## 3. Gateway / API Integration (GAO 217030)

The **GAO 217030 BLE Gateway** scans nearby BLE beacons and forwards advertisement frames to the backend. The gateway configuration supports both HTTP POST uploads and MQTT publishing.

### 3.1 Gateway HTTP Webhook Configuration
- **HTTP Destination URL**: `http://<SERVER_IP>:3000/api/gateway/gao-upload`
- **Method**: `POST`
- **Content-Type**: `application/json`
- **Upload Interval**: `400 ms` (2.5 Hz)
- **Data Filtering**: Filter by KSensor Service UUID or specific MAC prefix (`C3:44:88` & `D4:55:92`)

### 3.2 Raw Gateway Payload Format (KSensor)
```json
{
  "gateway_mac": "AC:23:3F:21:70:30",
  "gateway_name": "GAO-217030-BAY4",
  "ip": "192.168.1.145",
  "timestamp": 1728424560120,
  "beacons": [
    {
      "mac": "C3:44:88:A1:01:92",
      "rssi": -62,
      "type": "KSensor",
      "battery": 96,
      "temp": 21.8,
      "humidity": 44.2,
      "acc_x": 0.08,
      "acc_y": 0.04,
      "acc_z": 1.02
    },
    {
      "mac": "D4:55:92:B2:02:45",
      "rssi": -68,
      "type": "KSensor",
      "battery": 91,
      "temp": 22.4,
      "humidity": 45.0,
      "acc_x": -0.05,
      "acc_y": 0.02,
      "acc_z": 0.99
    }
  ]
}
```

---

## 4. Software Architecture

The software architecture is decoupled into independent, modular layers:

1. **Hardware Abstraction Layer (HAL)**:
   - Located in `python/devices/hardware_adapters.py`.
   - `BaseHardwareAdapter`: Defines the common contract (`on_telemetry`, `emit_telemetry`, `start`, `stop`).
   - `Gao217030GatewayAdapter`: Handles real HTTP webhook POST requests from the GAO 217030 Gateway, parses KSensor payloads, normalizes raw sensor readings into G-forces.
   - `KkmS5SimulatorAdapter`: Generates synthetic telemetry frames for both KKM S5 beacons across 6 test scenarios.
   - Both adapters produce the **identical `NormalizedTelemetry` dataclass**.
2. **Physics & Decision Engine**:
   - Evaluates 3-axis vectors:
     $$\text{Magnitude } G = \sqrt{a_x^2 + a_y^2 + a_z^2}$$
     $$\text{Jerk } (G/s) = \frac{|\text{Magnitude}_t - \text{Magnitude}_{t-1}|}{\Delta t}$$
     $$\text{Pitch } (^\circ) = \arctan2\left(a_x, \sqrt{a_y^2 + a_z^2}\right) \times \frac{180}{\pi}$$
     $$\text{Roll } (^\circ) = \arctan2\left(a_y, \sqrt{a_x^2 + a_z^2}\right) \times \frac{180}{\pi}$$
3. **AI Reasoning Service**:
   - Google Gemini 3.8 Flash (`gemini-3.8-flash`) executes asynchronous microstructural fatigue analysis.
4. **Data Persistence**:
   - PostgreSQL schema with real-time in-memory caching for zero-latency UI rendering.
5. **Real-time Delivery**:
   - Node Express server mounts a WebSocket server (`/ws/telemetry`) broadcasting live sensor updates to React clients at 2.5 Hz.

---

## 5. Synthetic Simulator

The synthetic simulator (`KkmS5SimulatorAdapter`) implements the **Most Important Rule**:
> **Synthetic Data → Same Software Pipeline → Real Hardware**

It simulates 6 operational scenarios without altering any downstream code:
1. **NORMAL**: Routine transit, nominal gravity vector $\approx 1.0G$, low jerk $< 3.0 G/s$.
2. **ABNORMAL_SHOCK**: Controlled jolt reaching $3.82G$ (exceeds $2.5G$ critical limit), triggering tray opening and release gate locking.
3. **HIGH_JERK**: Rapid rough handling resulting in $14.2 G/s$ jerk rate with vibration warning.
4. **EXCESSIVE_TILT**: Tilt angle exceeds $45^\circ$ ($58.5^\circ$ pitch), indicating improper part orientation.
5. **BEACON_OFFLINE**: Packet broadcast halts, triggering gateway RF timeout warnings.
6. **DELAYED_PACKET**: Introduces a $2.5\text{ s}$ network jitter and buffer backlog to verify timestamp staleness handling.

---

## 6. Python / FastAPI Stack

The Python backend provides full type safety and modular design:
- `python/devices/hardware_adapters.py`: Gateway adapter, simulator, and `HardwareManager`.
- `python/database/db_manager.py`: PostgreSQL connection manager, schema seeding, and audit logger.
- `python/ai/gemini_engine.py`: Gemini 3.8 Flash SDK client and prompt engineering.
- `python/api_bridge.py`: Standardized JSON dispatch bridge executing Python business logic from Node/Express.
- `python/app.py`: Standalone FastAPI service running on port 8000.

---

## 7. PostgreSQL Schema

```sql
-- Gateway registry
CREATE TABLE gateways (
    gateway_id VARCHAR(64) PRIMARY KEY,
    name VARCHAR(128) NOT NULL,
    model VARCHAR(64) NOT NULL DEFAULT 'GAO 217030 BLE Gateway',
    mac_address VARCHAR(32) NOT NULL UNIQUE,
    ip_address VARCHAR(45) NOT NULL,
    protocol VARCHAR(32) NOT NULL DEFAULT 'HTTP_WEBHOOK',
    status VARCHAR(32) NOT NULL DEFAULT 'ONLINE',
    packets_received BIGINT NOT NULL DEFAULT 0,
    last_heartbeat TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Beacons mapped to aerospace components
CREATE TABLE beacons (
    beacon_mac VARCHAR(32) PRIMARY KEY,
    beacon_name VARCHAR(128) NOT NULL,
    model VARCHAR(64) NOT NULL DEFAULT 'KKM S5 Waterproof Sensor Beacon',
    component_id VARCHAR(64) NOT NULL,
    component_name VARCHAR(128) NOT NULL,
    battery_pct INT NOT NULL DEFAULT 100,
    rssi INT NOT NULL DEFAULT -65,
    status VARCHAR(32) NOT NULL DEFAULT 'ACTIVE',
    last_seen TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- High-frequency telemetry log
CREATE TABLE telemetry_readings (
    id BIGSERIAL PRIMARY KEY,
    beacon_mac VARCHAR(32) NOT NULL REFERENCES beacons(beacon_mac),
    component_id VARCHAR(64) NOT NULL,
    accel_x NUMERIC(6, 3) NOT NULL,
    accel_y NUMERIC(6, 3) NOT NULL,
    accel_z NUMERIC(6, 3) NOT NULL,
    magnitude_g NUMERIC(6, 3) NOT NULL,
    jerk_g_per_sec NUMERIC(6, 2) NOT NULL,
    pitch_deg NUMERIC(5, 1) NOT NULL,
    roll_deg NUMERIC(5, 1) NOT NULL,
    quality VARCHAR(32) NOT NULL DEFAULT 'EXCELLENT',
    is_simulated BOOLEAN NOT NULL DEFAULT FALSE,
    recorded_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Shock & abnormal handling events
CREATE TABLE handling_events (
    id VARCHAR(64) PRIMARY KEY,
    component_id VARCHAR(64) NOT NULL,
    beacon_mac VARCHAR(32) NOT NULL,
    event_type VARCHAR(64) NOT NULL,
    peak_g NUMERIC(6, 3) NOT NULL,
    peak_jerk NUMERIC(6, 2) NOT NULL,
    risk_level VARCHAR(32) NOT NULL,
    quarantine_required BOOLEAN NOT NULL DEFAULT FALSE,
    tray_servo_state VARCHAR(32) NOT NULL,
    release_gate_state VARCHAR(32) NOT NULL,
    ai_summary TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Human inspector sign-offs
CREATE TABLE inspections (
    id VARCHAR(64) PRIMARY KEY,
    component_id VARCHAR(64) NOT NULL,
    inspector_id VARCHAR(64) NOT NULL,
    disposition VARCHAR(64) NOT NULL,
    findings TEXT NOT NULL,
    as9100_signoff BOOLEAN NOT NULL DEFAULT TRUE,
    conducted_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Immutable AS9100 Rev D audit trail
CREATE TABLE audit_logs (
    id BIGSERIAL PRIMARY KEY,
    action VARCHAR(128) NOT NULL,
    performed_by VARCHAR(128) NOT NULL,
    entity_type VARCHAR(64) NOT NULL,
    entity_id VARCHAR(64) NOT NULL,
    details TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
```

---

## 8. Gemini AI Integration

### Model Selected:
`gemini-3.8-flash` (via server-side `@google/genai` or direct Google Generative AI REST endpoint).

### Security & Operational Guidelines:
- The API key is stored securely in `process.env.GEMINI_API_KEY` and **never exposed to the frontend**.
- No UI elements, prompts, or forms are created for key entry.
- Deterministic safety actions (Tray opening and Gate locking) execute within **<5 ms** completely independently of Gemini API network latency.
- Gemini produces structured JSON output:
  - `summary`: Physical analysis of impact waveform.
  - `structuralRisk`: `LOW` | `MODERATE` | `CRITICAL`.
  - `potentialMicroDamage`: Metallurgical assessment (e.g., lattice distortion in single-crystal superalloy).
  - `recommendedAction`: NDT directive conforming to AS9100 Clause 8.5.4.
  - `ndtTechnique`: `ULTRASONIC_TESTING` | `EDDY_CURRENT`.

---

## 9. AI/ML and Decision Logic

The decision engine separates deterministic physics from probabilistic AI reasoning:

| Parameter | Nominal Transit | Warning Limit | Critical Action Threshold |
| :--- | :--- | :--- | :--- |
| **Peak Acceleration** | $\le 1.8G$ | $1.8G - 2.5G$ | $\ge 2.5G$ (Immediate Quarantine) |
| **Jerk Rate** | $< 7.0 G/s$ | $7.0 - 12.0 G/s$ | $\ge 12.0 G/s$ (Shock Impact) |
| **Tilt Angle** | $< 20^\circ$ | $20^\circ - 45^\circ$ | $\ge 45^\circ$ (Orientation Fault) |
| **Inspection Tray** | Closed ($0^\circ$) | Closed ($0^\circ$) | **OPEN ($90^\circ$)** |
| **Release Gate** | Open Allowed ($90^\circ$) | Open Allowed ($90^\circ$) | **LOCKED CLOSED ($0^\circ$)** |
| **Limit Switches** | Verified Nominal | Verified Nominal | **Interlock Engaged** |
| **Gemini AI Call** | Standby | Advisory Reasoning | **Mandatory Structural Analysis** |

---

## 10. Frontend Dashboard

Built with **React 19, TypeScript, and Tailwind CSS**:
- **Hardware Infrastructure Bar**: Displays real-time GAO 217030 Gateway connectivity, IP/MAC addresses, packet counters, and live pipeline mode.
- **KKM S5 Beacons**: Real-time cards for Turbine Blade and Wing Spar with battery %, RSSI, temperature, and humidity.
- **Dynamic Waveform Display**: 60-second real-time SVG waveform with color-coded safety threshold markers.
- **3D Kinematics Gauges**: Live Acceleration dials (X, Y, Z in Gs), vector magnitude dial, and 3D orientation pitch/roll angles.
- **Physical Station & Servos**: Visual status of Servo 1 (Diverter Tray), Servo 2 (Release Gate), and Position Limit Switches.
- **Simulator Control Panel**: 1-click execution for Normal, Shock (3.82G), High Jerk, Excessive Tilt, Beacon Offline, and Delayed Jitter.
- **Inspector Triage Modal**: Operator sign-off button to clear quarantined state, record findings in PostgreSQL, and unlock the release gate.
- **Schema Inspector**: Embedded modal providing real-time view of PostgreSQL table counts and DDL schema.

---

## 11. Docker Setup

Multi-container orchestration via `docker-compose.yml`:
- `postgres`: PostgreSQL 15 Alpine with persistent volume `postgres_data` and automatic `schema.sql` initialization.
- `backend`: Python 3.10 FastAPI container with dependencies from `requirements.txt`.
- `frontend`: Multi-stage production container hosting Vite/Express on port 3000.

### Starting the System:
```bash
docker-compose up --build -d
```

---

## 12. API Endpoints

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `POST` | `/api/gateway/gao-upload` | Webhook endpoint receiving real GAO 217030 KSensor JSON |
| `GET` | `/api/gateway/status` | Current gateway status, throughput, and active adapter |
| `POST` | `/api/hardware/mode` | Switch adapter (`{"mode": "simulation" \| "real"}`) |
| `POST` | `/api/simulation/control` | Trigger scenario (`{"scenario": "ABNORMAL_SHOCK"}`) |
| `GET` | `/api/devices` | List registered KKM S5 beacons and mapped parts |
| `GET` | `/api/devices/:mac/telemetry` | Retrieve recent 60 telemetry frames for a beacon |
| `POST` | `/api/ai/analyze-event` | Trigger Gemini 3.8 Flash structural analysis |
| `POST` | `/api/inspections/disposition` | Submit AS9100 human inspector clearance |
| `GET` | `/api/db/status` | Check PostgreSQL connection and table counts |
| `GET` | `/api/db/schema` | Retrieve complete PostgreSQL DDL schema |
| `GET` | `/api/healthz` | System health check |
| `WS` | `/ws/telemetry` | WebSocket stream broadcasting telemetry at 2.5 Hz |

---

## 13. Testing

### 13.1 Testing with Synthetic Data
1. Launch the application with `HARDWARE_MODE=simulation`.
2. On the dashboard, click **"2. Shock (3.82G)"**.
3. Verify that the acceleration waveform spikes to $3.82G$.
4. Verify that Servo 1 (Inspection Tray) opens, Servo 2 (Release Gate) locks, and the interlock engages.
5. Click **"Gemini 3.8 AI Reason"** to verify automated metallurgical damage analysis.
6. Click **"Operator Clear & Unlock Gate"** to verify AS9100 disposition sign-off and gate unlocking.

### 13.2 Testing the Real Gateway Webhook via cURL
Test the live ingestion endpoint with a simulated KSensor packet:
```bash
curl -X POST http://localhost:3000/api/gateway/gao-upload \
  -H "Content-Type: application/json" \
  -d '{
    "gateway_mac": "AC:23:3F:21:70:30",
    "gateway_name": "GAO-217030-BAY4",
    "ip": "192.168.1.145",
    "timestamp": 1728424560120,
    "beacons": [
      {
        "mac": "C3:44:88:A1:01:92",
        "rssi": -62,
        "type": "KSensor",
        "battery": 95,
        "temp": 22.1,
        "humidity": 44.5,
        "acc_x": 1.95,
        "acc_y": 1.45,
        "acc_z": 2.85
      }
    ]
  }'
```

### 13.3 Error Handling Verification
- **Gateway Failure / Offline**: Beacon timeout warning triggers if no packet is received for $>10\text{ s}$.
- **Invalid / Corrupted Data**: Sensor values exceeding $\pm 16G$ are flagged as `DEGRADED`.
- **Database Failure**: Transactions fall back to an in-memory audit cache with automatic retry.
- **Gemini API Network Failure**: Falls back to the deterministic AS9100 Rev D baseline model without failing the request.

---

## 14. Real Hardware Integration

To connect the physical **GAO 217030 BLE Gateway** and **KKM S5 Beacons**:
1. **Power Gateway**: Connect GAO 217030 to a 5V/1A Micro-USB power adapter.
2. **Network Connection**: Connect the gateway to the local network via Ethernet or Wi-Fi (DHCP IP: `192.168.1.145`).
3. **Gateway Web Configuration**:
   - Access the gateway web administration page at `http://192.168.1.145`.
   - Under **Upload Settings**, select **HTTP Client**.
   - Set **Upload URL** to `http://<YOUR_PC_IP>:3000/api/gateway/gao-upload`.
   - Set **Filter Type** to enable **KSensor**.
   - Set **Upload Interval** to `400ms`.
4. **Deploy KKM S5 Beacons**:
   - Turn on Beacon 1 (`C3:44:88:A1:01:92`) and attach to the Turbine Blade dummy case.
   - Turn on Beacon 2 (`D4:55:92:B2:02:45`) and attach to the Wing Spar sample.
   - Configure beacons using the KKM mobile app: Set advertisement type to **KSensor**, Accelerometer **Enabled**, range **$\pm 16G$**, frequency **2.5 Hz**.
5. **Switch Pipeline Mode**:
   - In the application dashboard, toggle pipeline mode from **Simulator** to **Real Gateway**.
   - The platform will now process live BLE advertisement packets directly from the physical GAO 217030 gateway.

---

## 15. Implementation Steps Summary

1. **Hardware Setup**: Confirm KKM S5 beacons broadcast KSensor format; verify GAO 217030 HTTP upload target.
2. **Environment Configuration**: Configure `.env` with `HARDWARE_MODE=simulation` and `GEMINI_API_KEY`.
3. **Database Initialization**: Launch PostgreSQL; tables are automatically created via `schema.sql`.
4. **Run Server**: Launch the unified Express and Python backend (`npm run dev` or `docker-compose up`).
5. **Simulate & Validate**: Test all 6 handling scenarios using the interactive dashboard controls.
6. **Switch to Physical Gateway**: Switch to Real Hardware mode and verify live sensor packet ingestion.
7. **Quality Audit & Release**: Conduct inspector sign-offs to verify end-to-end AS9100 Rev D traceability.
