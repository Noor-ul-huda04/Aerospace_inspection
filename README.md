# 🚀 Aerospace Component Handling & Quality Inspection System

A high-reliability **Physical AI** operations, real-time sensing, spatial tracking (BLE / RFID), automated PLC conveyor control, and AS9100 Rev D compliance platform for aerospace manufacturing cleanrooms and inspection facilities.

---

## 🛠️ Hardware-Ready Architecture & How to Add New Device Types

The application features a single unified `DeviceService` interface (`src/services/devices/DeviceService.ts`) with pluggable adapters:

1. **SimulatorAdapter** (`src/services/devices/adapters/SimulatorAdapter.ts`) — Default built-in 50Hz telemetry and RFID simulator.
2. **WebBluetoothAdapter** (`src/services/devices/adapters/WebBluetoothAdapter.ts`) — Direct browser Web Bluetooth connection to BLE shock & vibration tags.
3. **WebSerialAdapter** (`src/services/devices/adapters/WebSerialAdapter.ts`) — Direct browser Web Serial connection to USB RFID portal readers.
4. **GatewayAdapter** (`src/services/devices/adapters/GatewayAdapter.ts`) — Asynchronous WebSocket connection to edge gateway services.

### 📐 Normalized Telemetry Format
All adapters normalize incoming readings into a standard JSON payload:
```ts
interface NormalizedDeviceReading {
  deviceId: string;
  type: 'accel' | 'rfid' | 'ble_position';
  value: AccelValue | RfidValue | BlePositionValue;
  unit: string;
  timestamp: string; // ISO 8601
  quality: 'HIGH' | 'MEDIUM' | 'LOW' | 'STALE' | 'INVALID';
}
```

### ➕ How to Add a New Physical Device Type
1. Create a new adapter file in `src/services/devices/adapters/MyCustomDeviceAdapter.ts` implementing `IDeviceAdapter`:
```ts
import { IDeviceAdapter, NormalizedDeviceReading, DeviceCommand, CommandResult, DeviceAdapterStatus } from '../DeviceTypes';

export class MyCustomDeviceAdapter implements IDeviceAdapter {
  public adapterId = 'my_custom_device';
  public adapterName = 'My Custom Physical Sensor';
  
  public async connect(): Promise<boolean> { /* ... */ return true; }
  public async disconnect(): Promise<void> { /* ... */ }
  public onReading(callback: (reading: NormalizedDeviceReading) => void): () => void { /* ... */ }
  public async sendCommand(cmd: DeviceCommand): Promise<CommandResult> { /* ... */ }
  public getStatus(): DeviceAdapterStatus { /* ... */ }
}
```
2. Register the adapter in `src/services/devices/DeviceService.ts`:
```ts
this.adapters.set(customAdapter.adapterId, customAdapter);
```

---

## 🐍 Python Edge Gateway Service

The repository includes a standalone Python edge gateway service in `/edge-gateway/gateway.py`.

### Running the Python Edge Gateway:
```bash
cd edge-gateway
pip install -r requirements.txt
python3 gateway.py
```
This starts an asynchronous WebSocket server on `ws://0.0.0.0:8080` broadcasting 10Hz normalized sensor telemetry and processing actuator commands (`EMERGENCY_STOP`, `SET_CONVEYOR_SPEED`, `OPEN_TRAY`, `OPEN_GATE`).

To connect the Web Application to your Python Edge Gateway:
1. Open the Web Application -> **Settings**.
2. Select **Edge Gateway WS** as the active adapter.
3. Enter `ws://localhost:8080` and click **Connect to Edge Gateway**.

---

## 📡 Aperture Venture Studio Live BLE Gateway Telemetry

The platform integrates with the live Aperture Venture Studio BLE Gateway streaming real-time KKM S5 sensor beacon packets.

### Upstream Endpoints (**STRICTLY GET METHOD ONLY**):
1. **Latest Telemetry Stream**:
   - `GET https://gateway.apertureventurestudio.com/api/v1/gateway/ble/telemetry/latest`
   - *Backend Route*: `GET /api/gateway/ble/telemetry/latest`
   - Returns real-time BLE advertisements from active KKM S5 beacons, including device MAC (`dmac`), signal strength (`rssi`), battery voltage (`vbatt`), temperature (`temp`), and packet count.
2. **Telemetry History Buffer**:
   - `GET https://gateway.apertureventurestudio.com/api/v1/gateway/ble/telemetry/history`
   - *Backend Route*: `GET /api/gateway/ble/telemetry/history`
   - Returns ring-buffer history batches (up to 150 records retained) recorded by gateway MAC `304A2657BF44`.

> **Protocol Rule**: The upstream gateway enforces `GET` requests exclusively. All HTTP requests from both frontend and backend use `method: 'GET'`.

---

## §11. 🐳 Docker Deployment Guide

The application is fully containerized with a production multi-stage `Dockerfile` (providing `production` and `dev` build targets), `docker-compose.yml`, and an optimized `nginx.conf` configured for port 3000 with SPA client routing and health checks.

### 1. Prerequisites
- [Docker](https://docs.docker.com/get-docker/) (v20.10+)
- [Docker Compose](https://docs.docker.com/compose/) (v2.0+)

---

### 2. Quick Start with Docker Compose (Recommended)

#### 🟢 Run in Production Mode:
```bash
docker compose up -d --build
```
The application will be built targeting the `production` stage using multi-stage Node 22 + Nginx Alpine and available at:
**`http://localhost:3000`**

#### 🛠️ Run in Live Development Mode (with hot-reload):
```bash
docker compose --profile dev up aerospace-inspection-dev
```
The development server will build targeting the `dev` stage, mount your local files, and run on:
**`http://localhost:3001`**

#### ⏹️ Stop Containers:
```bash
docker compose down
```

---

## 💻 Local Setup & Development (PostgreSQL `aerospace_inspection`)

### 1. Prerequisites
- Node.js 18+ or 20+
- PostgreSQL 14+ installed locally (or via Docker)
- Python 3.9+ (optional, for edge gateway & hardware bridge)

### 2. Database Setup (`aerospace_inspection`)
Create the PostgreSQL database locally:
```bash
# Using psql CLI:
psql -U postgres -c "CREATE DATABASE aerospace_inspection;"
```

### 3. Environment Configuration
Copy `.env.example` to `.env`:
```bash
cp .env.example .env
```
Ensure `.env` contains your local PostgreSQL connection string:
```env
PORT=3000
NODE_ENV=development
HARDWARE_MODE=simulation
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/aerospace_inspection
GEMINI_API_KEY=your_gemini_api_key_here
```

### 4. Push Schema / Initialize Tables
Initialize all tables (`components`, `gateways`, `beacons`, `telemetry`, `handling_events`, `ai_inspections`, `quality_reviews`, `audit_logs`):
```bash
npm install
npx drizzle-kit push
```

### 5. Start the Application
```bash
# Start full-stack Node.js Express + Vite server on port 3000:
npm run dev
```
Open **`http://localhost:3000`** in your browser.

---

## 🧪 Local Testing & Verification Commands

```bash
# Check PostgreSQL status & table counts:
curl http://localhost:3000/api/db/status

# Check dashboard overview:
curl http://localhost:3000/api/dashboard

# Register/Create a component:
curl -X POST http://localhost:3000/api/components \
  -H "Content-Type: application/json" \
  -d '{"name":"High-Pressure Turbine Blade","partNumber":"HPT-BLADE-901","serialNumber":"SN-TB-4019","material":"Single-Crystal Superalloy CMSX-4","shockLimitG":2.5,"jerkLimitGs":15.0,"tiltLimitDeg":25.0,"rfidTag":"E28011700000020A77124B89"}'

# Record an RFID tracking event:
curl -X POST http://localhost:3000/api/rfid/event \
  -H "Content-Type: application/json" \
  -d '{"rfid_tag":"E28011700000020A77124B89","component_id":"COMP-TB88-001","location":"Inspection Rig 4"}'

# Submit an AS9100 Rev D inspection review:
curl -X POST http://localhost:3000/api/inspections \
  -H "Content-Type: application/json" \
  -d '{"component_id":"COMP-TB88-001","disposition":"APPROVED","inspector_id":"TECH-8842","inspector_name":"Elena Rostova","findings":"Zero micro-fractures detected. Trailing edge nominal."}'

# Run TypeScript compile validation:
npm run lint
npm run build
```
