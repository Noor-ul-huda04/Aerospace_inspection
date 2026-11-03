# 🚀 Aerospace Component Handling & Inspection Demonstration Rig (D2)

> **Disclaimer:** Demonstration rig. Not a certified aerospace or airworthiness safety system.

A real-time Physical AI and deterministic handling inspection platform for aerospace component quality inspection and tracking. Built to interface with the physical D2 demonstration rig.

---

## 🛠️ Physical D2 Hardware Specification (Source of Truth)

The D2 demonstration rig consists of a single inspection station:

| Component | Hardware Specification | Role in D2 Rig |
| :--- | :--- | :--- |
| **BLE Accelerometer** | 1x KKM S5 / W8 BLE Beacon | Mounted to dummy case. Transmits X/Y/Z accelerometer data at **~2.5 Hz slow advertising rate**. Battery monitored. |
| **BLE Gateway** | 1x GAO 217030 BLE Gateway | Receives beacon BLE advertisements and forwards via HTTP POST webhook (`/api/station/telemetry/gao-upload`) or MQTT. **Not the servo controller.** |
| **Station Controller** | 1x ESP32-WROOM-32 Board | Local embedded controller. Drives servos via I2C PWM driver, reads limit switches with hardware debounce, monitors physical E-Stop. Has 2.5s watchdog. |
| **PWM Servo Driver** | 1x PCA9685 I2C Board | 16-channel 12-bit PWM driver powered by fused 5V/6V rail. Drives Servo 1 (tray) & Servo 2 (gate). |
| **Servos** | 2x MG996R Metal Gear Servos | **Servo 1:** Inspection / Diverter Tray (0°=Closed, 90°=Open).<br>**Servo 2:** Miniature Release Gate (0°=Closed/Locked, 90°=Open/Pass). |
| **Limit Switches** | 2x ME-8108 Roller Lever Switches | Industrial limit switches in Normally Closed (NC) wiring.<br>**Switch 1:** Verifies tray position.<br>**Switch 2:** Verifies gate position. |
| **Safety Interlock** | 1x Latching E-Stop (1NO+1NC) + Manual Reset Button | Physical red twist-release button (GPIO 23). Hardwired to freeze all movement, divert tray, and latch state until physical reset. |
| **Power Distribution** | Fused Terminal Distribution Rail | Regulated 5V/6V power supplies with circuit protection. |
| **Test Article** | Foam-Lined Dummy Aerospace Case | Placed on 0.75m x 0.55m Neoprene padded test surface. |

*Explicitly NOT in D2 hardware:* Conveyor belt, PLC, RFID portal reader, ceiling anchors, automated floor-plan indoor positioning.

---

## ⚡ Station Interlock Workflow

1. **Component Tagging:** Test component ID (e.g. `COMP-TB88-001`) is mapped to Beacon BLE MAC in the station registry.
2. **Slow Advertising Telemetry:** Beacon transmits 3-axis accelerometer packets at ~2.5 Hz.
3. **Gateway Ingestion:** GAO 217030 Gateway validates packet format, sequence counter, and range (±16G). Stale telemetry (>5.0s) triggers an immediate safe lock.
4. **Immediate Deterministic Rules Engine:** Evaluates dynamic vector magnitude, jerk ($dG/dt$), and orientation tilt angle. **Decides immediately upon packet arrival — NEVER waits for AI.**
   - If magnitude $\ge 2.50\text{ G}$ or jerk $\ge 12.0\text{ G/s}$ or tilt $\ge 45^\circ$: latches `QUARANTINED`, opens diverter tray, and locks release gate shut.
   - If nominal: marks component as `ELIGIBLE_FOR_RELEASE`. Gate remains closed until operator requests release.
5. **ESP32 Actuation & Limit Switch Verification:** Controller commands PCA9685. Status enters `COMMANDED`. Within 3.0s, the ME-8108 limit switch contact must confirm physical contact to reach `VERIFIED`. Failure to contact flags `UNVERIFIED` or `FAULT` and blocks release.
6. **Gemini AI Advisory:** Evaluates transient physics and generates an advisory risk explanation. Gemini is strictly read-only and **never directly actuates hardware.**
7. **Inspector Clearance:** Quarantined components cannot self-clear. An authorized Quality Inspector must physically inspect the dummy case and sign off with inspector name, badge number, disposition, and reason notes.

---

## 📡 Gateway & Controller Protocols

### 1. GAO 217030 Gateway HTTP Ingestion
`POST /api/station/telemetry/gao-upload`
```json
{
  "gateway_mac": "AC:23:3F:21:70:30",
  "data": [
    {
      "mac": "C3:44:88:A1:01:92",
      "rssi": -65,
      "battery": 92,
      "accel_x": 0.04,
      "accel_y": -0.02,
      "accel_z": 1.01,
      "timestamp": 1728420000120
    }
  ]
}
```

### 2. ESP32 Controller Command Protocol
`POST /api/station/controller/command`
```json
{
  "action": "OPEN_TRAY",
  "target": "TRAY",
  "operator_id": "OP-9941"
}
```
Supported actions: `OPEN_TRAY`, `CLOSE_TRAY`, `OPEN_GATE`, `CLOSE_GATE`, `LOCK_SAFE`, `RESET_WATCHDOG`.

---

## 🧪 Automated Test Suites

### Python Backend & Fault Tests (14 Tests)
```bash
python3 -m unittest discover -s python/tests/
```
Output:
```
Ran 14 tests in 0.026s
OK
```
Covers:
- Window feature extraction (peak, RMS, jerk, duration, peak count, orientation change)
- Decision policy thresholds (0.80 for impact/rough, 0.90 for normal handling)
- Single frame refusal (buffered window required)
- Low-rate beacon mode (~2.5 Hz) returning `REVIEW_REQUIRED` (never normal)
- Out-of-range feature rejection
- Clipped sensor handling
- Actuator ME-8108 switch contact verification
- Safety interlock release blocking
- Model bundle SHA-256 integrity and scikit-learn version match

### TypeScript Frontend & Engine Tests (4 Tests)
```bash
npx tsx --test src/services/handlingAiEngine.test.ts
```
Output:
```
# tests 4
# pass 4
# fail 0
```
Covers:
- 400 Hz sample rolling window buffer
- 6-feature window extraction matching specification
- Controlled rotation orientation angle calculation
- Offline fallback safety states

---

## 📋 8-Step Hardware Rig Commissioning Protocol

Use the in-app **8-Step Setup Wizard** (`StationControls` -> `8-Step Setup Wizard`):
1. **Beacon & Gateway Ingestion:** Verify beacon advertising ~2.5 Hz, battery > 20%, gateway webhook alive.
2. **Component ID Mapping:** Map component barcode to beacon MAC in station registry.
3. **Deterministic Rules Engine Validation:** Test routine carry vs 2.5G critical shock trigger.
4. **ESP32 Controller & Limit Switches (No Load):** Verify ME-8108 NC switch contacts on GPIO 21 & 22.
5. **PCA9685 & Servos (Unloaded Linkage):** Exercise Servo 1 and Servo 2 through 0° to 90° travel.
6. **Dummy Case on Neoprene Padded Surface:** Place dummy case on 0.75m x 0.55m pad and capture resting zero baseline.
7. **Emergency Stop & Manual Reset Interlock:** Test physical latching E-Stop (GPIO 23) complete safe lock.
8. **Optional Peripherals:** Verify optional camera alignment and barcode scanner (or mark as unequipped).
