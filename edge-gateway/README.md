# 🔌 Python Edge Gateway & Hardware Driver Suite

This directory contains the lightweight Python Edge Gateway service for real hardware integration (BLE Accelerometers, USB Serial RFID Readers, and PLC Conveyor Actuators) with the Aerospace Component Handling & Quality Inspection platform.

---

## 🛠️ Architecture & Data Schema

The Edge Gateway runs as an asynchronous Python service that connects physical hardware drivers and streams normalized telemetry over WebSocket (`ws://0.0.0.0:8080`) to the browser frontend.

### 📥 Normalized Reading Format

Every sensor message sent over WebSocket complies with the following strict JSON schema:

```json
{
  "deviceId": "PYTHON-EDGE-ACCEL-01",
  "type": "accel",
  "value": {
    "x": 0.02,
    "y": -0.01,
    "z": 1.01,
    "totalG": 1.01,
    "pitchDeg": 0.5,
    "rollDeg": -0.2,
    "temperatureC": 21.8
  },
  "unit": "G",
  "timestamp": "2026-09-29T13:05:00.000Z",
  "quality": "HIGH"
}
```

For RFID readings:
```json
{
  "deviceId": "PYTHON-EDGE-RFID-01",
  "type": "rfid",
  "value": {
    "epc": "E2806894000050123456789A",
    "readerId": "RECEIVING-GATE-01",
    "readerName": "Hangar Portal Gate",
    "rssiDb": -56
  },
  "unit": "dBm",
  "timestamp": "2026-09-29T13:05:00.000Z",
  "quality": "HIGH"
}
```

---

## 🚀 Quickstart Guide

### 1. Install Dependencies
```bash
pip install -r requirements.txt
```

### 2. Run the Gateway
```bash
python3 gateway.py
```

### 3. Connect in App
1. Open the Web Application -> **Settings**.
2. Under **Hardware & Sensor Connection Mode**, select **WebSocket Edge Gateway**.
3. Enter `ws://localhost:8080` (or the IP address of your Raspberry Pi / Edge PC).
4. Click **Connect to Edge Gateway**.

---

## 🔒 Actuator Safety Protocols

Actuator commands sent from the web app (`SET_CONVEYOR_SPEED`, `OPEN_TRAY`, `OPEN_GATE`, `EMERGENCY_STOP`) follow strict safety rules:
1. **Human Confirmation Requirement**: Open/release commands require explicit human confirmation (`confirmedBy`).
2. **Safe Default State**: Disconnecting the gateway automatically locks diverter gates and sets conveyor speed to 0.
3. **Always-Visible Emergency Stop**: E-STOP dispatches an immediate priority packet that overrides all motor controllers.
