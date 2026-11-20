# D2 Aerospace Component Handling Inspection Rig — Engineering Specification

> **Disclaimer:** Demonstration design, not a certified aerospace inspection or safety system. Acceleration telemetry indicates `"Unusual handling detected — inspection required."`, never proof of damage or airworthiness.

**Primary Architecture:** React 19 + Express (`tsx`) + Python Bridge + ESP32-WROOM-32/PCA9685 + GAO 217030 BLE Gateway  
**Active Demo Beacon:** `C3:44:88:A1:01:92` (1 active beacon mapped; secondary slot `D4:55:92:B2:02:45` disabled)

---

## 1. System Scope & Input Provenance

The D2 rig monitors handling windows of a foam-lined dummy aerospace component case on a `0.75 m × 0.55 m` neoprene padded test surface:

| Input / Subsystem | Protocol / Format | Demo Mode Source | Live Mode Source |
| :--- | :--- | :--- | :--- |
| **400 Hz Event Windows** | `POST /api/station/event-window` (`800` samples = `0.5 s` pre + `1.5 s` post, unit `"g"`) | `SYNTHETIC` / `REPLAY` windows (`config/replay_dataset.json`, banner `"REPLAY"`) | `HardwareEventWindowAdapter` ingesting buffered 400 Hz device/ESP32 frames |
| **KKM S5 Low-Rate Beacon** | ~2.5 Hz BLE KSensor advertisement | `KkmS5SimulatorAdapter` (1 active beacon `C3:44:88:A1:01:92`) | GAO 217030 / Aperture BLE Gateway GET & HTTP webhook |
| **ESP32 Station Controller** | Explicit set-state HTTP/bridge commands + `HEARTBEAT` | In-process controller adapter persisted to `config/station_runtime_state.json` | Live ESP32 heartbeat (`POST /api/station/controller/heartbeat`, `5.0 s` limit) |
| **Visual Inspection Camera** | `CameraService` (`USB` / `IP_ESP32_CAM` / `SIMULATED`) | Deterministic PNG test frame generator (`PASS`, `FAIL`, `POOR`, `UNCERTAIN`, `OFFLINE`) | USB camera (`cv2.VideoCapture`) or ESP32-CAM HTTP snapshot URL |
| **Gemini Narration & Vision** | Server-side `/api/ai/analyze-event`, `/api/explain-event`, `CameraService` | Read-only narration & strict JSON surface check | Read-only narration & strict JSON surface check |
| **PostgreSQL / Cloud SQL** | Drizzle ORM (`src/db/schema.ts`) | Seeded demo registry + fallback | Live persisted records |
| **RFID Portal Reader** | `POST /api/rfid/event` | Disabled (`HTTP 410`) | Disabled (`HTTP 410`) |

---

## 2. High-Rate Event Capture & Collection Mode (Parts A1–A4)

- **Low-Rate Boundary:** KKM S5 (~2.5 Hz) cannot resolve short shock transients. It is used strictly for identity, battery, tilt, and slow telemetry and always displays `"short impact peaks may be missed; inspection-grade decision unavailable"`.
- **Buffered Window Contract:**
  - `component_id`, `session_id`, `event_id`, `window_id`
  - `sample_rate_hz`: `400` (`400 Hz` and `±16 g` range noted in `config/d2_policy.json` for post padded-jolt validation)
  - `accel_range_g`: `16.0`, `unit`: `"g"` (unknown units rejected with `HTTP 400`)
  - `samples`: `800` samples (`200` pre-trigger + `600` post-trigger) with sequence numbers, per-sample timestamps, and clipping flags
- **Validation & Deduplication:**
  - Duplicate `event_id` returns the stored decision without re-triggering hardware commands.
  - Sequence gaps, duplicate packets, and out-of-order sequence numbers are counted, sorted, and logged.
  - Clipping at `>= 15.9 g` or insufficient history (`< 100` samples) immediately enforces `INSPECTION_REQUIRED`.
  - Complete windows only are classified; end-to-end window-to-command latency is measured and logged against the `3.0 s` target.
- **Adapter Interface (`python/devices/event_window_adapter.py`):** `EventWindowSourceAdapter` with `HardwareEventWindowAdapter` and `ReplayEventWindowAdapter`.
- **Collection Mode & Retrain (`python/ml/collection.py`, `scripts/retrain_from_collections.py`):**
  - Guides operators through `"normal carry"` (`NORMAL_HANDLING`), `"padded jolt"` (`IMPACT`), and `"rough handling"` (`REPEATED_ROUGH_HANDLING`), storing labeled 400 Hz runs with full metadata in `data/collections/`.
  - `POST /api/collection/retrain` or `npm run retrain` groups by session, retrains when `>= 3` sessions and `scikit-learn` are present, or saves an honest `BASELINE_ONLY` manifest/report.

---

## 3. Learned Classifier, Honest Fallback & Baseline Rules

- **No Fake AI:** `_PurePythonDecisionModel` and hardcoded fallback probabilities do not exist. When `d2_model_bundle.joblib` cannot load (missing package/file, SHA-256 mismatch, or `scikit-learn` / `numpy` version mismatch), inference returns `REVIEW_REQUIRED` with `model_status="MODEL_UNAVAILABLE"`, `score=null`.
- **Baseline Rule Separation:** Deterministic peak-g/jerk rules are exposed strictly as `BASELINE_RULES` (`score=null`, labeled `"baseline rule, not learned AI"`). `select_automation_mode()` downgrades automation to `BASELINE_RULES` if trained accuracy does not beat baseline. TypeScript `classifyHandling()` uses baseline rules only for offline tests and is never presented as an AI score.
- **Dashboard Transparency:** Displays separate **Model Result** (`classification`, `"uncalibrated score"`, `model_version`, `model_status`, `window_id`, `data_age_sec`, `data_source`) and **Policy Decision** (`decision`, `latch_state`, `tray_action`, `release_gate_action`).

---

## 4. Decision Policy, Camera Inspection & Auto-Release Interlocks (Parts C1–C6)

Evaluated in strict priority order:
1. **a.** Clipped samples, missing history (`< 100`), or uncertain identity -> gate closed, latch `INSPECTION_REQUIRED`, open inspection tray.
2. **b.** Learned `IMPACT` or `REPEATED_ROUGH_HANDLING` score `>= 0.80` -> latch `INSPECTION_REQUIRED`, `OPEN_INSPECTION_TRAY`, block gate.
3. **c.** Uncertain class, out-of-range features, or `MODEL_UNAVAILABLE` -> latch `REVIEW_REQUIRED`, gate blocked, no auto-release.
4. **d.** `NORMAL_HANDLING` score `>= 0.90` with valid history and no active latch -> `ELIGIBLE_FOR_RELEASE`; gate opens only on explicit operator release request or verified camera pass.
5. **e.** Inspector clears latch (`POST /api/station/quarantine/clear`) -> resets latch and starts a new `session_id` (required after any E-Stop).

### Automated Camera Inspection (`POST /api/camera/inspect`)
- **Trigger:** Runs once inspection tray is switch-verified `OPEN` (`ME-8108`).
- **Capture:** Captures 3 frames (default `1.0 s` apart) stamped with `component_id`, `event_id`, UTC timestamp, and SHA-256 hash. Compares against session-start reference frame (`POST /api/camera/reference`).
- **Assessment & Retries:** Evaluates using strict JSON contract `{image_quality: "GOOD"|"POOR", anomalies, confidence, decision: "PASS"|"FAIL"|"UNCERTAIN"}`. Retries up to 2 times on `POOR` quality.
- **Fail-Closed Rule:** Camera offline, unreadable/missing frame, `POOR` quality, `FAIL`, `UNCERTAIN`, or `confidence < 0.90` NEVER return `PASS`.
- **Auto-Release Gate (`AUTO_RELEASE_AFTER_INSPECTION: true`, `REQUIRE_OPERATOR_CONFIRM: false`):** Closes tray (`CLOSE_INSPECTION_TRAY` verified) and opens gate (`SET_RELEASE_GATE:OPEN`) ONLY when E-Stop is inactive, `estop_session_reset_required == false`, no active critical rule or controller fault, fresh telemetry, heartbeat `<= 5.0 s`, switches verified, and camera returns `PASS` with `GOOD` quality and `confidence >= 0.90`. Logs `"AUTO-RELEASE AFTER CAMERA PASS, demonstration only, not an airworthiness decision"`.

---

## 5. Timing, Reporting, Cycle Runner & Fault Verification (Parts D1–D5)

- **Timing Limits (`config/d2_policy.json`):** `controller_heartbeat_timeout_sec = 5.0 s`, `watchdog_timeout_ms = 2500 ms`, `actuator_verification_timeout_sec = 3.0 s`, `command_expiry_sec = 10.0 s`. Toggles rejected; duplicate `command_id` idempotent; timeouts block release.
- **Per-Event Audit Reports (`D2`):** `GET /api/station/events/:eventId/report.json` and `GET /api/station/events/:eventId/report.pdf` (zero-dependency `%PDF-1.4`) capture D1 identity, features, rule vs model outputs, ESP32 commands, frame SHA-256 hashes, camera decision, latencies, and disposition.
- **Scripted Cycle Runner (`D3`):** `POST /api/station/scripted-cycle` runs 1 or 10 full end-to-end cycles and reports per-cycle pass/fail and duration metrics.
- **12-Fault Verification Suite (`D4`):** `POST /api/station/fault-injection/run` verifies all 12 faults (`sensor_disconnect`, `frozen_sequence_counter`, `stale_old_packet`, `duplicate_command_id`, `expired_command`, `missing_limit_switch_feedback`, `camera_offline`, `poor_image`, `uncertain_camera_result`, `estop_active`, `controller_heartbeat_loss`, `restart_while_latched`).

---

## 6. Gemini Scope Boundaries

Gemini (`python/ai/gemini_engine.py`, `src/services/geminiService.ts`, `python/devices/camera_service.py`) provides optional read-only narration and visual surface inspection using `"visible anomaly candidates"` / `"no visible anomaly detected"`. It never issues actuator commands and never makes structural damage, fatigue, delamination, airworthiness, or regulatory compliance claims. Standard flagged operator message: `"Unusual handling detected — inspection required."` Disclaimer: `"Demonstration design, not a certified aerospace inspection or safety system."`

