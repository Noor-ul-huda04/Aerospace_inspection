# Aerospace Component Handling & Inspection Demonstration Rig (D2)

> **Disclaimer:** Demonstration design, not a certified aerospace inspection or safety system. Acceleration telemetry indicates `"Unusual handling detected — inspection required."`, never proof of structural damage or airworthiness.

A Physical AI and deterministic handling inspection demonstration platform built around the React + Express + Python bridge + ESP32/PCA9685 + GAO 217030 gateway stack.

---

## Physical D2 Hardware & Input Provenance

| Component | Hardware Specification | Role in D2 Rig | Current Input Status (Demo vs Live) |
| :--- | :--- | :--- | :--- |
| **High-Rate Window Source** | BLE High-Rate Accelerometer Node or ESP32 Buffered Accelerometer (400 Hz) | Captures 800-sample windows (`0.5 s` pre + `1.5 s` post, unit `"g"`), ingested via `POST /api/station/event-window`. Sensor range (`±16 g`) and rate (`400 Hz`) require validation after padded-jolt trials. | **Simulated / Replay** (`data_source="SYNTHETIC"` or `"REPLAY"`) in Demo Mode; hardware ingestion via `HardwareEventWindowAdapter` in Live Mode. |
| **Low-Rate BLE Beacon** | 1x KKM S5 / W8 BLE Beacon (`C3:44:88:A1:01:92` active; second slot disabled) | Identity, battery, tilt, and slow telemetry (~2.5 Hz). **short impact peaks may be missed; inspection-grade decision unavailable.** | **Simulated** (`KkmS5SimulatorAdapter`) in Demo Mode; **Real** via GAO/Aperture Gateway GET/Webhook in Live Mode. |
| **BLE Gateway** | 1x GAO 217030 BLE Gateway | Forwards KKM S5 low-rate advertisements (`/api/gateway/gao-upload` or `GET /api/gateway/ble/telemetry/latest`). | **Simulated** in Demo Mode; **Real** when gateway connects in Live Mode. |
| **Station Controller** | 1x ESP32-WROOM-32 + PCA9685 | Drives MG996R servos, debounces ME-8108 switches, enforces E-Stop + mandatory new session reset, `2500 ms` local watchdog, `5.0 s` host heartbeat release limit. | **Simulated ESP32** in Demo Mode; **Real Heartbeat/Command API** in Live Mode. |
| **Servos & Switches** | 2x MG996R Servos + 2x ME-8108 NC Limit Switches | Servo 1: Inspection Tray (`0°`/`90°`). Servo 2: Release Gate (`0°`/`90°`). Commands flow `ACCEPTED -> COMPLETE | FAULT | TIMEOUT`. | Switch verification state persisted (`config/station_runtime_state.json`). |
| **Safety Interlock** | 1x Latching E-Stop + Manual Reset | Hard safe lock: gate closed, tray open, release blocked until hardware reset AND explicit new session reset. | Active in both Demo and Live controller paths. |
| **Visual Inspection Camera** | 1x USB 1080p Camera on Station PC (supports IP / ESP32-CAM snapshot URL & `SIMULATED` source) | Captures session-start reference frame + 3 inspection frames (with SHA-256 hashes) when tray is switch-verified open. | Configurable in **Settings & Rig** (`SIMULATED`, `USB`, `IP_ESP32_CAM`). |
| **Test Article & Surface** | Foam-lined dummy aerospace case on `0.75 m × 0.55 m` neoprene pad | Controlled rig test article; RFID portal reader disabled (`HTTP 410`). | Physical bench test article. |

---

## High-Rate Event Window & Inference Rules

1. **400 Hz Event Window Ingestion (`POST /api/station/event-window`):**
   - Expects `component_id`, `session_id`, `event_id`, `sample_rate_hz` (400), `accel_range_g` (16), `unit: "g"`, sequence numbers, per-sample timestamps, clipping flags, and `samples` (800 samples = `0.5 s` pre + `1.5 s` post trigger).
   - Rejects unknown units (documents acceleration unit strictly as `g`).
   - Validates duplicate `event_id` (returns stored result without re-triggering), sequence gaps, packet duplicates/reordering, clipping (`>= 15.9 g`), and missing history (`< 100` samples).
   - Uses `EventWindowSourceAdapter` (`HardwareEventWindowAdapter` / `ReplayEventWindowAdapter`) so live hardware and replay windows plug in identically. Target window-to-command latency is `<= 3.0 s`.
2. **Low-Rate Stream Guard (`KKM S5 @ ~2.5 Hz`):**
   - Explicitly labeled `"short impact peaks may be missed; inspection-grade decision unavailable"`. Used only for identity, battery, tilt, and slow telemetry. Never classifies `NORMAL_HANDLING` (returns `REVIEW_REQUIRED`).
3. **Zero Fake AI (`python/ml/inference.py`):**
   - Missing, unverified, or incompatible model bundles return `REVIEW_REQUIRED` with `model_status="MODEL_UNAVAILABLE"` and `score=null`.
   - Deterministic peak-g / jerk rules are exposed strictly as `BASELINE_RULES` (`score=null`, labeled `"baseline rule, not learned AI"`). If a trained model fails to beat baseline accuracy, `select_automation_mode()` selects `BASELINE_RULES`.
   - TypeScript `HandlingAiEngine.classifyHandling()` runs baseline rules only (tests/offline) and is never presented as learned AI.
   - Dashboard always surfaces `model_version`, `"uncalibrated score"`, `data_age_sec`, `window_id`, `data_source`, and clear `LIVE` / `REPLAY` / `SIMULATED` / `SYNTHETIC` / `BASELINE_RULES` badges.
4. **400 Hz Collection Mode & One-Command Retrain (Part A4):**
   - Guided collection prompts in Station View (`"normal carry"`, `"padded jolt"`, `"rough handling"`) persist labeled 400 Hz windows (`POST /api/collection/record`) with operator, orientation, session, hardware revision, mounting, and label source metadata into `data/collections/`.
   - One-command retrain via UI button (`POST /api/collection/retrain`) or CLI:
     ```bash
     npm run retrain
     ```

---

## Automatic Camera Inspection & Gated Auto-Release (Parts C1–C5)

1. **Camera Sources (`python/devices/camera_service.py`):**
   - Supports `USB` (OpenCV `VideoCapture`), `IP_ESP32_CAM` (HTTP snapshot URL), and `SIMULATED` (deterministic pure-Python PNG frames with `PASS`, `FAIL`, `POOR`, `UNCERTAIN`, `OFFLINE` scenarios).
   - Captures a nominal reference frame at session start (`POST /api/camera/reference`).
2. **3-Frame Inspection & Fail-Closed Assessment (`POST /api/camera/inspect`):**
   - Requires the Inspection Tray to be **switch-verified OPEN**.
   - Captures 3 inspection frames tagged with `component_id`, `event_id`, UTC timestamp, and SHA-256 hash.
   - Evaluates frames via Gemini Vision (when `GEMINI_API_KEY` is configured) or local OpenCV/pixel sharpness, glare, and reference-diff checks under the strict JSON schema `{image_quality: "GOOD"|"POOR", anomalies, confidence, decision: "PASS"|"FAIL"|"UNCERTAIN"}`.
   - Retries capture up to `max_quality_retries: 2` times on `POOR` image quality.
   - **Fail-Closed:** Camera offline, missing/unreadable frame, `POOR` quality, `FAIL`, `UNCERTAIN`, or `confidence < 0.90` can **NEVER** return `PASS` — component remains held and gate stays closed.
3. **Auto-Release Interlocks (`AUTO_RELEASE_AFTER_INSPECTION`):**
   - Configured in `config/d2_policy.json` (`AUTO_RELEASE_AFTER_INSPECTION: true`, `REQUIRE_OPERATOR_CONFIRM: false`, `min_confidence: 0.90`).
   - Closes tray (`CLOSE_INSPECTION_TRAY` switch-verified) and opens gate (`SET_RELEASE_GATE:OPEN`) **ONLY** when ALL checks pass: no physical E-Stop, no unreset E-Stop session (`estop_session_reset_required == false`), no active controller fault/timeout, no `active_critical_rule`, fresh telemetry, heartbeat age `<= 5.0 s`, tray & gate switches verified, `image_quality == "GOOD"`, `decision == "PASS"`, and `confidence >= 0.90`.
   - Logs exact audit line: `"AUTO-RELEASE AFTER CAMERA PASS, demonstration only, not an airworthiness decision"`.

---

## Decision Policy Evaluation Order (`a -> b -> c -> d -> e`)

Model predictions (`model_result`) and deterministic policy outcomes (`policy_decision`) are reported separately:

- **a.** Clipped samples (`>= 15.9 g`), missing history (`< 100` samples), or uncertain identity -> gate closed, latch `INSPECTION_REQUIRED`, open inspection tray.
- **b.** `IMPACT` or `REPEATED_ROUGH_HANDLING` uncalibrated score `>= 0.80` -> latch `INSPECTION_REQUIRED`, `OPEN_INSPECTION_TRAY`, gate blocked. Standard message: `"Unusual handling detected — inspection required."`
- **c.** Uncertain class, out-of-range features, or `MODEL_UNAVAILABLE` -> latch `REVIEW_REQUIRED`, gate blocked, no auto-release.
- **d.** `NORMAL_HANDLING` score `>= 0.90` with complete valid history and no active latch -> `ELIGIBLE_FOR_RELEASE`; release gate opens only on explicit release request or verified camera pass when heartbeat age `<= 5.0 s`. Later normal readings never auto-open the gate or clear an existing latch.
- **e.** Inspector clears inspection and explicitly resets -> clears latch and starts a new handling session (mandatory after any E-Stop). Latch and E-Stop session flags persist across restarts (`config/station_runtime_state.json`).

---

## Dashboard, Reporting, Cycle Runner & Fault Verification (Parts D1–D5)

- **4-Panel Station Layout:**
  1. **Panel 1:** Identity & Active Beacon (`C3:44:88:A1:01:92`, battery, signal, data age, gateway status).
  2. **Panel 2:** Live Measurements & 400 Hz Collection Mode (`peak_accel_g`, `rms_accel_g`, `jerk_estimate_g_s`, `tilt`, packet loss, duplicates, reordering).
  3. **Panel 3:** Separate **Model Result** (`uncalibrated score`, `model_version`, `window_id`, `data_source`) vs **Policy Decision** (action, tray/gate setpoints).
  4. **Panel 4:** Live Camera Inspection Preview (`<img>` preview, UTC timestamp, SHA-256, `PASS`/`FAIL`/`UNCERTAIN`, `visible anomaly candidates` / `no visible anomaly detected`, auto-release log) & ESP32 Actuator Verification.
- **Per-Event Audit Reports (`D2`):** Download structured JSON (`GET /api/station/events/:eventId/report.json`) or standalone PDF (`GET /api/station/events/:eventId/report.pdf`) from Event Detail or Events & Quarantine.
- **Automated 1x / 10-Cycle Runner (`D3`):** `POST /api/station/scripted-cycle` runs 1 or 10 repeatable end-to-end cycles (normal -> critical/flagged -> quarantine -> tray verified -> camera inspection -> pass/hold -> reset).
- **12-Fault Injection Suite (`D4`):** Dedicated **Fault Verification** tab (`POST /api/station/fault-injection/run`) runs all 12 hardware/protocol/camera/E-Stop fault checks in isolated sandboxes with Expected vs Actual results.

---

## Honest Training & Evaluation (`python/ml/train_d2.py`)

- Synthetic model outputs are marked `data_source="SYNTHETIC"` across `d2_model_bundle.joblib`, `model_meta.json`, `evaluation_report.json`, `config/model_card.md`, and the dashboard.
- `load_real_recordings()` loads `.csv`/`.json` runs with required metadata (`operator`, `orientation`, `session`, `hardware_revision`, `mounting`, `label_source`), splits `60/20/20` by whole session (sealed test set), and runs `GroupKFold` CV by session.
- Evaluates confusion matrix, unknown/review rate, recall (`IMPACT + REPEATED_ROUGH_HANDLING`, target `>= 95%`), false inspection rate on `NORMAL_HANDLING` (target `<= 5%`), peak-g/jerk threshold baseline, counts, and Wilson 95% confidence intervals.
- Pinned versions in `requirements.txt` (`scikit-learn==1.2.1`, `numpy>=1.24.0,<2.0`) with SHA-256 checksum & version checks on load.

---

## Gemini Narration & Disabled Features

- **Gemini Scope:** Read-only narration & surface inspection (`"Unusual handling detected — inspection required."`, `"visible anomaly candidates"`, `"no visible anomaly detected"`). Never issues hardware commands or makes structural damage, fatigue, delamination, airworthiness, or regulatory compliance claims.
- **RFID Disabled:** `POST /api/rfid/event` returns `HTTP 410` unless `optional_features.rfid_portal_reader` is enabled.

---

## Running Tests & Retrain

```bash
python3 -m unittest discover -s python/tests -v
npm test
npm run retrain
```

