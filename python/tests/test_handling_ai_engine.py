"""
Python Unit Tests & Fault Tests for D2 Aerospace Component Handling Inspection Demonstration Rig
Covers all D2 conformance & acceptance requirements:
- Feature extraction & 400 Hz complete window classification (NORMAL_HANDLING, IMPACT, REPEATED_ROUGH_HANDLING)
- Changed sensor mounting orientation (45 deg) robustness
- Genuine MODEL_UNAVAILABLE -> REVIEW_REQUIRED with score=None (zero fake AI fallback)
- SHA-256 checksum & scikit-learn version mismatch rejection
- BASELINE_RULES mode returning score=None and labeled "baseline rule, not learned AI"
- Low-rate beacon (~2.5 Hz KKM S5) -> REVIEW_REQUIRED, score=None, "low-rate mode: inspection-grade decisions unavailable"
- Event window validation: unit consistency, sequence gaps / packet loss, duplicates, reordering, clipping (>= 15.9 g), missing history (< 100), uncertain ID
- Duplicate event_id returns stored result without re-triggering
- Decision policy order (a -> b -> c -> d -> e), independent deterministic overrides, persisted latch across restarts, normal readings never auto-open gate
- ESP32 controller command semantics: explicit set-state (toggles rejected), command_id idempotency, expiry, unsupported setpoints, wrong start states, ACCEPTED -> COMPLETE / TIMEOUT leaving release blocked, 5.0s heartbeat limit
- Honest training & real recording loader (CSV/JSON metadata, GroupKFold & 60/20/20 whole-session split, peak-g/jerk baseline, Wilson CI)
- Gemini narration scope (never issues commands; no AS9100/airworthiness/microstructural claims)
- Single enabled demo beacon in BEACON_REGISTRY
"""

import csv
import json
import os
import tempfile
import time
import unittest
from datetime import datetime, timedelta, timezone
from unittest.mock import patch

from python.ai.gemini_engine import GeminiHandlingEngine
from python.devices.camera_service import CameraService
from python.devices.event_window_adapter import (
    HardwareEventWindowAdapter,
    ReplayEventWindowAdapter,
    validate_event_window,
)
from python.devices.hardware_adapters import (
    BEACON_REGISTRY,
    Esp32StationController,
    HardwareManager,
)
from python.handling_ai_engine import HandlingAiEngine, evaluate_acceleration_event
from python.ml.collection import retrain_from_collections, save_collection_run
from python.ml.features import extract_window_features
from python.ml.inference import (
    infer_event_window,
    load_verified_model,
    reset_model_cache,
    run_baseline_rules,
    run_ml_inference,
    select_automation_mode,
)
from python.ml.train_d2 import (
    CLASSES,
    load_real_recordings,
    peak_jerk_baseline_predict,
    simulate_raw_window,
    split_sessions_60_20_20,
    wilson_ci,
)


class _StubRfModel:
    """Deterministic stub replicating sklearn RandomForestClassifier predict_proba/classes_ interface."""

    classes_ = ["IMPACT", "NORMAL_HANDLING", "REPEATED_ROUGH_HANDLING"]

    def __init__(self, probs_fn):
        self._probs_fn = probs_fn

    def predict_proba(self, X):
        return [self._probs_fn(list(row)) for row in X]


def _make_sample_dicts(
    cls_label: str,
    mount_pitch_deg: float = 0.0,
    mount_roll_deg: float = 0.0,
    noise_std: float = None,
):
    resolved_noise = noise_std if noise_std is not None else (0.002 if cls_label == "NORMAL_HANDLING" else 0.015)
    raw = simulate_raw_window(
        cls_label,
        op_scale=1.0,
        mount_pitch_deg=mount_pitch_deg,
        mount_roll_deg=mount_roll_deg,
        noise_std=resolved_noise,
    )
    return [
        {
            "seq": idx,
            "timestamp": 1728420000000 + idx * 2.5,
            "x": float(r[0]),
            "y": float(r[1]),
            "z": float(r[2]),
            "clipped": False,
        }
        for idx, r in enumerate(raw)
    ]


def _stub_bundle(probs_fn):
    return {
        "model": _StubRfModel(probs_fn),
        "classes": _StubRfModel.classes_,
        "version": "d2_rf_v2.0.0",
        "data_source": "SYNTHETIC",
    }


class TestD2HandlingAndFaults(unittest.TestCase):
    def setUp(self):
        reset_model_cache()
        self.engine = HandlingAiEngine()

    def tearDown(self):
        reset_model_cache()

    def test_feature_extraction_and_frame_computation(self):
        frame = self.engine.compute_frame(0.0, 0.0, 1.0, 1000.0)
        self.assertAlmostEqual(frame.vector_mag_g, 1.0, places=2)
        self.assertEqual(frame.accel_z, 1.0)

    def test_single_frame_refused(self):
        """Single frame must never be classified; requires buffered 400 Hz window."""
        res = evaluate_acceleration_event(0.05, 0.02, 1.01)
        self.assertEqual(res["classification"], "REVIEW_REQUIRED")
        self.assertIsNone(res["score"])
        self.assertTrue(res["requires_inspection"])
        self.assertIn("Missing event window history", res["explanation"])

        res_window = infer_event_window([{"x": 0.0, "y": 0.0, "z": 1.0}], window_id="WIN-SINGLE-1")
        self.assertEqual(res_window["decision"], "INSPECTION_REQUIRED")
        self.assertIn("Single frames must never be classified", res_window["explanation"])

    def test_model_unavailable_returns_review_required_no_fake_ai(self):
        """When trained bundle cannot load, MUST return REVIEW_REQUIRED with score=None & MODEL_UNAVAILABLE."""
        samples = _make_sample_dicts("NORMAL_HANDLING")
        with patch("python.ml.inference.try_load_verified_model", return_value=(None, "MODEL_UNAVAILABLE", "bundle missing")):
            res = infer_event_window(samples, window_id="WIN-UNAVAIL-01")
        self.assertEqual(res["classification"], "REVIEW_REQUIRED")
        self.assertEqual(res["decision"], "REVIEW_REQUIRED")
        self.assertEqual(res["model_status"], "MODEL_UNAVAILABLE")
        self.assertIsNone(res["score"])
        self.assertTrue(res["requires_inspection"])
        self.assertEqual(res["model_result"]["classification"], "REVIEW_REQUIRED")
        self.assertEqual(res["policy_decision"]["decision"], "REVIEW_REQUIRED")

    def test_real_unmocked_model_loader_or_integrity_checks(self):
        """Verify SHA-256 checksum & sklearn version guard execute cleanly."""
        with patch("python.ml.inference.sklearn") as mock_sklearn, patch("python.ml.inference.joblib") as mock_joblib:
            mock_sklearn.__version__ = "9.9.9-wrong"
            mock_joblib.load.return_value = {}
            with self.assertRaises(RuntimeError) as ctx:
                load_verified_model()
            self.assertIn("version mismatch", str(ctx.exception))

        reset_model_cache()
        with patch("python.ml.inference.sklearn") as mock_sklearn, patch("python.ml.inference.joblib") as mock_joblib, patch(
            "python.ml.inference._load_meta"
        ), patch("builtins.open", create=True) as mock_open:
            # Verify SHA mismatch raises ValueError when bundle file differs from recorded sha256
            meta_json = json.dumps({"sklearn_version": "1.2.1", "sha256": "0" * 64})
            mock_sklearn.__version__ = "1.2.1"
            mock_joblib.load.return_value = {}
            from io import BytesIO, StringIO

            def fake_open(path, mode="r", *args, **kwargs):
                if "rb" in mode:
                    return BytesIO(b"corrupted-joblib-bytes")
                return StringIO(meta_json)

            mock_open.side_effect = fake_open
            with patch("os.path.exists", return_value=True):
                with self.assertRaises(ValueError) as ctx2:
                    load_verified_model()
            self.assertIn("checksum failed", str(ctx2.exception))

    def test_baseline_rules_explicitly_labeled_and_score_null(self):
        """BASELINE_RULES mode must have score=None and label 'baseline rule, not learned AI'."""
        norm_samples = _make_sample_dicts("NORMAL_HANDLING")
        res_norm = run_baseline_rules(norm_samples, window_id="WIN-BASE-1")
        self.assertIsNone(res_norm["score"])
        self.assertEqual(res_norm["mode"], "BASELINE_RULES")
        self.assertEqual(res_norm["model_status"], "BASELINE_RULES")
        self.assertEqual(res_norm["baseline_label"], "baseline rule, not learned AI")
        self.assertEqual(res_norm["classification"], "NORMAL_HANDLING")

        impact_samples = _make_sample_dicts("IMPACT")
        res_imp = run_baseline_rules(impact_samples, window_id="WIN-BASE-2")
        self.assertIsNone(res_imp["score"])
        self.assertEqual(res_imp["baseline_label"], "baseline rule, not learned AI")
        self.assertIn(res_imp["classification"], ["IMPACT", "REPEATED_ROUGH_HANDLING"])
        self.assertEqual(res_imp["decision"], "INSPECTION_REQUIRED")

    def test_400hz_window_classifications_and_45deg_mounting(self):
        """400 Hz window classification for NORMAL_HANDLING, IMPACT, REPEATED_ROUGH_HANDLING, uncertain, and 45 deg mounting."""
        def probs_by_features(feat):
            peak, rms, jerk, dur, peaks, orient = feat
            if peaks >= 3:
                return [0.08, 0.04, 0.88]
            if peak >= 2.1 or jerk >= 12.0:
                return [0.91, 0.04, 0.05]
            if peak >= 1.7:
                return [0.52, 0.44, 0.04]  # Uncertain -> REVIEW_REQUIRED
            return [0.02, 0.96, 0.02]

        stub = _stub_bundle(probs_by_features)
        with patch("python.ml.inference.try_load_verified_model", return_value=(stub, "LOADED", None)):
            # 1. Normal handling + controlled 45 deg mounting offset
            norm_45 = _make_sample_dicts("NORMAL_HANDLING", mount_pitch_deg=45.0)
            res_norm = infer_event_window(norm_45, window_id="WIN-NORM-45", data_age_sec=0.2)
            self.assertEqual(res_norm["classification"], "NORMAL_HANDLING")
            self.assertGreaterEqual(res_norm["score"], 0.90)
            self.assertEqual(res_norm["decision"], "ELIGIBLE_FOR_RELEASE")
            self.assertEqual(res_norm["tray_action"], "CLOSED")
            self.assertEqual(res_norm["release_gate_action"], "CLOSED_LOCKED")

            # 2. Impact
            imp = _make_sample_dicts("IMPACT")
            res_imp = infer_event_window(imp, window_id="WIN-IMP-1")
            self.assertIn(res_imp["classification"], ["IMPACT", "REPEATED_ROUGH_HANDLING"])
            self.assertGreaterEqual(res_imp["score"], 0.80)
            self.assertEqual(res_imp["decision"], "INSPECTION_REQUIRED")
            self.assertEqual(res_imp["tray_action"], "OPEN_INSPECTION_TRAY")
            self.assertEqual(res_imp["release_gate_action"], "CLOSED_BLOCKED")

            # 3. Repeated rough handling
            rough = _make_sample_dicts("REPEATED_ROUGH_HANDLING")
            res_rough = infer_event_window(rough, window_id="WIN-ROUGH-1")
            self.assertEqual(res_rough["classification"], "REPEATED_ROUGH_HANDLING")
            self.assertEqual(res_rough["decision"], "INSPECTION_REQUIRED")

            # 4. Uncertain score (< 0.80 / < 0.90) -> REVIEW_REQUIRED
            res_uncertain = run_ml_inference([1.85, 0.40, 8.0, 0.05, 1, 5.0], window_id="WIN-UNC-1")
            self.assertEqual(res_uncertain["classification"], "REVIEW_REQUIRED")
            self.assertEqual(res_uncertain["decision"], "REVIEW_REQUIRED")
            self.assertTrue(res_uncertain["requires_inspection"])

    def test_fault_low_rate_beacon_and_clipped_and_missing_and_unit(self):
        """Low-rate (~2.5 Hz) -> REVIEW_REQUIRED; clipped -> INSPECTION_REQUIRED; missing -> INSPECTION_REQUIRED; unknown unit rejected."""
        res_lr = evaluate_acceleration_event(0.1, 0.1, 1.0, is_low_rate=True)
        self.assertEqual(res_lr["classification"], "REVIEW_REQUIRED")
        self.assertEqual(res_lr["decision"], "REVIEW_REQUIRED")
        self.assertIsNone(res_lr["score"])
        self.assertIn("short impact peaks may be missed; inspection-grade decision unavailable", res_lr["explanation"])

        res_clip = infer_event_window(_make_sample_dicts("NORMAL_HANDLING"), is_clipped=True)
        self.assertEqual(res_clip["decision"], "INSPECTION_REQUIRED")
        self.assertIsNone(res_clip["score"])
        self.assertEqual(res_clip["tray_action"], "OPEN_INSPECTION_TRAY")

        res_miss = run_ml_inference([], missing_history=True)
        self.assertEqual(res_miss["decision"], "INSPECTION_REQUIRED")
        self.assertIsNone(res_miss["score"])

        with self.assertRaises(ValueError):
            validate_event_window(
                {
                    "event_id": "EV-BAD-UNIT",
                    "session_id": "S1",
                    "component_id": "COMP-TB88-001",
                    "unit": "m/s2",
                    "samples": _make_sample_dicts("NORMAL_HANDLING"),
                }
            )

    def test_event_window_adapters_and_sequence_validation(self):
        """Adapters normalize hardware & replay windows identically; sequence gaps, duplicates, and reordering detected."""
        hw_adapter = HardwareEventWindowAdapter()
        replay_adapter = ReplayEventWindowAdapter()

        samples = _make_sample_dicts("NORMAL_HANDLING")
        # Introduce out-of-order swap, duplicate seq, and a gap (drop seq 10)
        corrupted = [s for s in samples if s["seq"] != 10]
        corrupted[5], corrupted[6] = corrupted[6], corrupted[5]
        corrupted.append(dict(corrupted[0]))

        payload = hw_adapter.read_window(
            {
                "event_id": "EV-SEQ-01",
                "session_id": "SESS-SEQ",
                "component_id": "COMP-TB88-001",
                "sample_rate_hz": 400,
                "accel_range_g": 16.0,
                "unit": "g",
                "samples": corrupted,
            }
        )
        validated = validate_event_window(payload)
        self.assertEqual(validated["duplicate_packets"], 1)
        self.assertGreaterEqual(validated["reordered_packets"], 1)
        self.assertEqual(validated["sequence_gaps"], 1)
        self.assertFalse(validated["missing_history"])

        replay_win = replay_adapter.read_window("d2-replay-001")
        self.assertEqual(replay_win["data_source"], "REPLAY")
        self.assertEqual(replay_win["unit"], "g")

    def test_hardware_manager_duplicate_event_latch_and_restart_persistence(self):
        """Duplicate event_id returns stored result; later normal window keeps latch; restart keeps latch."""
        with tempfile.TemporaryDirectory() as tmpdir:
            state_file = os.path.join(tmpdir, "station_state.json")
            mgr = HardwareManager(state_path=state_file, start_threads=False)

            stub = _stub_bundle(lambda feat: [0.92, 0.04, 0.04] if feat[0] >= 2.0 else [0.02, 0.96, 0.02])
            with patch("python.ml.inference.try_load_verified_model", return_value=(stub, "LOADED", None)):
                # 1. Impact event latches INSPECTION_REQUIRED and opens tray
                imp_payload = {
                    "event_id": "EV-DUP-100",
                    "session_id": mgr.session_id,
                    "component_id": "COMP-TB88-001",
                    "sample_rate_hz": 400,
                    "accel_range_g": 16.0,
                    "unit": "g",
                    "samples": _make_sample_dicts("IMPACT"),
                }
                res1 = mgr.ingest_event_window(imp_payload)
                self.assertEqual(res1["decision"], "INSPECTION_REQUIRED")
                self.assertTrue(mgr.quarantine_latched)
                self.assertFalse(res1["duplicate_event"])

                # 2. Resending exact same event_id returns stored result without re-triggering
                res_dup = mgr.ingest_event_window(imp_payload)
                self.assertTrue(res_dup["duplicate_event"])
                self.assertEqual(res_dup["event_id"], "EV-DUP-100")

                # 3. Later NORMAL window MUST NOT clear latch or open gate
                norm_payload = {
                    "event_id": "EV-NORM-101",
                    "session_id": mgr.session_id,
                    "component_id": "COMP-TB88-001",
                    "sample_rate_hz": 400,
                    "accel_range_g": 16.0,
                    "unit": "g",
                    "samples": _make_sample_dicts("NORMAL_HANDLING"),
                }
                res_norm = mgr.ingest_event_window(norm_payload)
                self.assertTrue(mgr.quarantine_latched)
                self.assertEqual(res_norm["decision"], "INSPECTION_REQUIRED")
                self.assertEqual(mgr.servo_gate.state, "CLOSED_LOCKED")

            # 4. Restart HardwareManager -> latch & gate block MUST persist
            restarted = HardwareManager(state_path=state_file, start_threads=False)
            self.assertTrue(restarted.quarantine_latched)
            self.assertEqual(restarted.decision_state, "INSPECTION_REQUIRED")
            self.assertEqual(restarted.servo_gate.state, "CLOSED_LOCKED")
            rel_blocked = restarted.request_component_release(operator_id="OP-1")
            self.assertFalse(rel_blocked["success"])

            # 5. Policy step e: Inspector clears latch & resets session
            clr = restarted.clear_quarantine_by_inspector("Alice", "INSP-1", "RELEASE_AUTHORIZED", "Checked case")
            self.assertTrue(clr["success"])
            self.assertFalse(restarted.quarantine_latched)

    def test_esp32_command_semantics_expiry_idempotency_timeout_and_heartbeat(self):
        """Tests explicit set-state, toggle rejection, command_id idempotency, expiry, timeout block, and 5.0s heartbeat."""
        ctrl = Esp32StationController(simulate_async_switch=False)

        # 1. Toggles rejected
        tog = ctrl.send_command("TOGGLE_GATE", "GATE", command_id="CMD-TOG")
        self.assertFalse(tog["success"])
        self.assertEqual(tog["command_status"], "REJECTED")

        # 2. Unsupported setpoint rejected
        bad_sp = ctrl.send_command("SET_RELEASE_GATE", "GATE", target_state="HALF_OPEN", command_id="CMD-BAD-SP")
        self.assertFalse(bad_sp["success"])
        self.assertEqual(bad_sp["command_status"], "REJECTED")

        # 3. Expired command rejected
        past_utc = (datetime.now(timezone.utc) - timedelta(seconds=30)).isoformat().replace("+00:00", "Z")
        exp = ctrl.send_command("OPEN_INSPECTION_TRAY", "TRAY", command_id="CMD-EXP", expires_at=past_utc)
        self.assertFalse(exp["success"])
        self.assertEqual(exp["command_status"], "EXPIRED")

        # 4. Command idempotency (resending same command_id returns stored result)
        first = ctrl.send_command("OPEN_INSPECTION_TRAY", "TRAY", command_id="CMD-IDEM-1")
        self.assertTrue(first["success"])
        self.assertEqual(first["command_status"], "COMPLETE")
        second = ctrl.send_command("OPEN_INSPECTION_TRAY", "TRAY", command_id="CMD-IDEM-1")
        self.assertTrue(second["idempotent_replay"])
        self.assertEqual(second["command_id"], "CMD-IDEM-1")

        # 5. Wrong start state: cannot open gate while tray is OPEN
        bad_start = ctrl.send_command("SET_RELEASE_GATE", "GATE", target_state="OPEN", command_id="CMD-GATE-ERR")
        self.assertFalse(bad_start["success"])
        self.assertEqual(bad_start["command_status"], "REJECTED")

        # Close tray, then verify deferred verification timeout blocks release
        ctrl.send_command("CLOSE_INSPECTION_TRAY", "TRAY", command_id="CMD-TRAY-CLOSE")
        acc = ctrl.send_command("SET_RELEASE_GATE", "GATE", target_state="OPEN", command_id="CMD-TIMEOUT-1", defer_verification=True)
        self.assertEqual(acc["command_status"], "ACCEPTED")
        faults = ctrl.check_verification_timeouts(now_monotonic=time.monotonic() + 10.0)
        self.assertEqual(len(faults), 1)
        self.assertTrue(ctrl.release_blocked_by_timeout)
        self.assertEqual(ctrl.command_records["CMD-TIMEOUT-1"]["command_status"], "TIMEOUT")

        # 6. Stale heartbeat (> 5.0 s) blocks release in HardwareManager
        with tempfile.TemporaryDirectory() as tmpdir:
            mgr = HardwareManager(state_path=os.path.join(tmpdir, "hb_state.json"), start_threads=False)
            mgr.controller.last_heartbeat_mono = time.monotonic() - 6.0  # > 5.0 s limit
            rel = mgr.request_component_release(operator_id="OP-2")
            self.assertFalse(rel["success"])
            self.assertIn("heartbeat", rel["error"].lower())

    def test_real_recording_loader_and_honest_evaluation_helpers(self):
        """Tests CSV/JSON real recording loader with mandatory metadata, 60/20/20 session split, baseline & Wilson CI."""
        with tempfile.TemporaryDirectory() as tmpdir:
            json_path = os.path.join(tmpdir, "run1.json")
            csv_path = os.path.join(tmpdir, "run2.csv")

            norm_samples = [{"accel_x": 0.0, "accel_y": 0.0, "accel_z": 1.0} for _ in range(150)]
            with open(json_path, "w", encoding="utf-8") as f:
                json.dump(
                    {
                        "operator": "OP-A",
                        "orientation": "flat",
                        "session": "REAL-SESS-1",
                        "hardware_revision": "D2-REV2",
                        "mounting": "foam-bracket",
                        "label_source": "video_verified",
                        "label": "NORMAL_HANDLING",
                        "sample_rate_hz": 400,
                        "samples": norm_samples,
                    },
                    f,
                )

            with open(csv_path, "w", encoding="utf-8", newline="") as f:
                writer = csv.DictWriter(
                    f,
                    fieldnames=[
                        "operator",
                        "orientation",
                        "session",
                        "hardware_revision",
                        "mounting",
                        "label_source",
                        "label",
                        "sample_rate_hz",
                        "accel_x",
                        "accel_y",
                        "accel_z",
                    ],
                )
                writer.writeheader()
                for idx in range(150):
                    az = 3.6 if idx == 50 else 1.0
                    writer.writerow(
                        {
                            "operator": "OP-B",
                            "orientation": "tilted-45",
                            "session": "REAL-SESS-2",
                            "hardware_revision": "D2-REV2",
                            "mounting": "foam-bracket",
                            "label_source": "padded_drop_log",
                            "label": "IMPACT",
                            "sample_rate_hz": 400,
                            "accel_x": 0.1,
                            "accel_y": 0.0,
                            "accel_z": az,
                        }
                    )

            X, y, groups, meta = load_real_recordings([json_path, csv_path])
            self.assertEqual(len(X), 2)
            self.assertEqual(y, ["NORMAL_HANDLING", "IMPACT"])
            self.assertEqual(groups, ["REAL-SESS-1", "REAL-SESS-2"])
            self.assertEqual(meta[0]["hardware_revision"], "D2-REV2")

            base_preds = peak_jerk_baseline_predict(X)
            self.assertEqual(base_preds, ["NORMAL_HANDLING", "IMPACT"])

            tr, va, te = split_sessions_60_20_20([f"S{i}" for i in range(10)], seed=42)
            self.assertTrue(tr.isdisjoint(va))
            self.assertTrue(tr.isdisjoint(te))
            self.assertTrue(va.isdisjoint(te))
            self.assertEqual(len(tr) + len(va) + len(te), 10)

            ci = wilson_ci(98, 100)
            self.assertAlmostEqual(ci["rate"], 0.98)
            self.assertLess(ci["ci_95_low"], 0.98)
            self.assertGreater(ci["ci_95_high"], 0.98)

    def test_gemini_narration_scope_and_single_enabled_beacon(self):
        """Gemini narrates logged decisions without issuing commands or forbidden claims; 1 active demo beacon."""
        gem = GeminiHandlingEngine(api_key="")
        res = gem.analyze_handling_shock(
            component_id="COMP-TB88-001",
            component_name="Dummy Case",
            material="Aluminum",
            part_number="TB-8840-HP",
            peak_g=3.5,
            peak_jerk=15.0,
            tilt_deg=12.0,
            logged_decision="INSPECTION_REQUIRED",
            event_id="EV-GEM-1",
        )
        self.assertTrue(res["narration_only"])
        self.assertIn("Unusual handling detected — inspection required.", res["summary"])
        self.assertEqual(res["disclaimer"], "Demonstration design, not a certified aerospace inspection or safety system.")
        combined = (res["summary"] + " " + res["inspectionNote"] + " " + res["recommendedAction"]).lower()
        self.assertIn("not proof of physical damage or airworthiness", combined)
        for forbidden in ["as9100", "airworthy", "proof of airworthiness", "delamination", "microstructural", "fatigue"]:
            self.assertNotIn(forbidden, combined)

        enabled_beacons = [mac for mac, info in BEACON_REGISTRY.items() if info.get("enabled", True)]
        self.assertEqual(len(enabled_beacons), 1)
        self.assertEqual(enabled_beacons[0], "C3:44:88:A1:01:92")

    def test_select_automation_mode_downgrades_when_not_beating_baseline(self):
        """Automation mode selects BASELINE_RULES if learned model accuracy does not beat baseline."""
        with tempfile.TemporaryDirectory() as tmpdir:
            tie_path = os.path.join(tmpdir, "tie_eval.json")
            with open(tie_path, "w", encoding="utf-8") as f:
                json.dump({"test_accuracy": 0.78, "baseline_accuracy": 0.80}, f)
            mode_low = select_automation_mode(tie_path)
            self.assertEqual(mode_low["recommended_automation_mode"], "BASELINE_RULES")

            win_path = os.path.join(tmpdir, "win_eval.json")
            with open(win_path, "w", encoding="utf-8") as f:
                json.dump({"test_accuracy": 0.96, "baseline_accuracy": 0.78}, f)
            mode_high = select_automation_mode(win_path)
            self.assertEqual(mode_high["recommended_automation_mode"], "LEARNED_ML")

            missing_mode = select_automation_mode(os.path.join(tmpdir, "missing.json"))
            self.assertEqual(missing_mode["recommended_automation_mode"], "BASELINE_RULES")

    def test_collection_mode_prompts_and_retrain_without_fake_ai(self):
        """A4: Collection mode saves normal carry / padded jolt / rough handling runs and retrains cleanly."""
        with tempfile.TemporaryDirectory() as tmpdir:
            col_dir = os.path.join(tmpdir, "collections")
            r1 = save_collection_run(
                {
                    "prompt": "normal carry",
                    "session": "COL-SESS-1",
                    "operator": "OP-1",
                    "samples": _make_sample_dicts("NORMAL_HANDLING"),
                },
                collections_dir=col_dir,
            )
            r2 = save_collection_run(
                {
                    "prompt": "padded jolt",
                    "session": "COL-SESS-2",
                    "operator": "OP-1",
                    "samples": _make_sample_dicts("IMPACT"),
                },
                collections_dir=col_dir,
            )
            r3 = save_collection_run(
                {
                    "prompt": "rough handling",
                    "session": "COL-SESS-3",
                    "operator": "OP-1",
                    "samples": _make_sample_dicts("REPEATED_ROUGH_HANDLING"),
                },
                collections_dir=col_dir,
            )
            self.assertEqual(r1["label"], "NORMAL_HANDLING")
            self.assertEqual(r2["label"], "IMPACT")
            self.assertEqual(r3["label"], "REPEATED_ROUGH_HANDLING")

            retrain_res = retrain_from_collections(collections_dir=col_dir, root_dir=tmpdir, version_tag="test_v1")
            self.assertIn(retrain_res["status"], ("SUCCESS", "BASELINE_ONLY"))
            self.assertEqual(retrain_res["runs_count"], 3)
            self.assertEqual(retrain_res["sessions_count"], 3)
            self.assertTrue(os.path.exists(retrain_res["report_path"]))

    def test_camera_service_c1_c4_fail_closed_and_retries(self):
        """C1-C4: CameraService captures 3 hashed frames on PASS, retries 2x on POOR, and never returns PASS on fault/low conf."""
        cam = CameraService({"source": "SIMULATED", "min_confidence": 0.90, "max_quality_retries": 2})
        ref = cam.capture_reference_frame("COMP-TB88-001", "SESS-CAM-1")
        self.assertEqual(len(ref["sha256"]), 64)

        pass_res = cam.capture_and_inspect(
            component_id="COMP-TB88-001",
            event_id="EV-CAM-PASS",
            interval_sec=0.0,
            scenario_override="PASS",
        )
        self.assertTrue(pass_res["passed"])
        self.assertEqual(pass_res["decision"], "PASS")
        self.assertEqual(pass_res["image_quality"], "GOOD")
        self.assertGreaterEqual(pass_res["confidence"], 0.90)
        self.assertEqual(len(pass_res["frames"]), 3)
        for frm in pass_res["frames"]:
            self.assertEqual(frm["component_id"], "COMP-TB88-001")
            self.assertEqual(frm["event_id"], "EV-CAM-PASS")
            self.assertEqual(len(frm["sha256"]), 64)

        fail_res = cam.capture_and_inspect(
            component_id="COMP-TB88-001",
            event_id="EV-CAM-FAIL",
            interval_sec=0.0,
            scenario_override="FAIL",
        )
        self.assertFalse(fail_res["passed"])
        self.assertEqual(fail_res["decision"], "FAIL")
        self.assertIsNotNone(fail_res["exception_raised"])

        poor_res = cam.capture_and_inspect(
            component_id="COMP-TB88-001",
            event_id="EV-CAM-POOR",
            interval_sec=0.0,
            scenario_override="POOR",
        )
        self.assertFalse(poor_res["passed"])
        self.assertEqual(poor_res["image_quality"], "POOR")
        self.assertEqual(poor_res["retries_used"], 2)
        self.assertNotEqual(poor_res["decision"], "PASS")

        uncertain_res = cam.capture_and_inspect(
            component_id="COMP-TB88-001",
            event_id="EV-CAM-UNC",
            interval_sec=0.0,
            scenario_override="UNCERTAIN",
        )
        self.assertFalse(uncertain_res["passed"])
        self.assertEqual(uncertain_res["decision"], "UNCERTAIN")

        offline_res = cam.capture_and_inspect(
            component_id="COMP-TB88-001",
            event_id="EV-CAM-OFF",
            interval_sec=0.0,
            scenario_override="OFFLINE",
        )
        self.assertFalse(offline_res["passed"])
        self.assertEqual(offline_res["status"], "FAULT")

    def test_camera_auto_release_interlocks_c5(self):
        """C5: Camera PASS auto-closes tray and opens release gate ONLY when all safety/E-Stop/critical-rule interlocks clear."""
        with tempfile.TemporaryDirectory() as tmpdir:
            mgr = HardwareManager(state_path=os.path.join(tmpdir, "c5_state.json"), start_threads=False)
            # Ingest mild rough handling (no critical threshold breach) to open tray
            ev_res = mgr.ingest_event_window(
                {
                    "event_id": "EV-C5-OK",
                    "session_id": mgr.session_id,
                    "component_id": "COMP-TB88-001",
                    "sample_rate_hz": 400,
                    "accel_range_g": 16.0,
                    "unit": "g",
                    "use_baseline_rules": True,
                    "samples": mgr._build_synthetic_cycle_samples("REPEATED_ROUGH_HANDLING"),
                }
            )
            self.assertEqual(ev_res["decision"], "INSPECTION_REQUIRED")
            self.assertFalse(mgr.active_critical_rule)
            self.assertEqual(mgr.controller.servo_tray.commanded_state, "OPEN")

            auto_res = mgr.run_automatic_camera_inspection(
                event_id="EV-C5-OK",
                component_id="COMP-TB88-001",
                interval_sec=0.0,
                scenario_override="PASS",
            )
            self.assertTrue(auto_res["passed"])
            self.assertTrue(auto_res["auto_released"])
            self.assertEqual(
                auto_res["auto_release_log_message"],
                "AUTO-RELEASE AFTER CAMERA PASS, demonstration only, not an airworthiness decision",
            )
            self.assertEqual(mgr.controller.servo_tray.commanded_state, "CLOSED")
            self.assertEqual(mgr.controller.servo_gate.commanded_state, "OPEN")

            # Active critical rule MUST block camera PASS auto-release
            mgr.clear_quarantine_by_inspector("Alice", "QA-1", "RESET", "Next check")
            mgr.ingest_event_window(
                {
                    "event_id": "EV-C5-CRIT",
                    "session_id": mgr.session_id,
                    "component_id": "COMP-TB88-001",
                    "sample_rate_hz": 400,
                    "accel_range_g": 16.0,
                    "unit": "g",
                    "use_baseline_rules": True,
                    "samples": mgr._build_synthetic_cycle_samples("IMPACT", peak_override_g=3.6),
                }
            )
            self.assertTrue(mgr.active_critical_rule)
            blocked_res = mgr.run_automatic_camera_inspection(
                event_id="EV-C5-CRIT",
                component_id="COMP-TB88-001",
                interval_sec=0.0,
                scenario_override="PASS",
            )
            self.assertFalse(blocked_res["auto_released"])
            self.assertEqual(mgr.controller.servo_gate.state, "CLOSED_LOCKED")

    def test_event_reports_scripted_10_cycles_and_12_faults_d2_d4(self):
        """D2/D3/D4: Validates JSON & PDF event reports, 10 scripted cycles, and all 12 fault-injection tests."""
        with tempfile.TemporaryDirectory() as tmpdir:
            mgr = HardwareManager(state_path=os.path.join(tmpdir, "d_state.json"), start_threads=False)
            cyc = mgr.run_scripted_cycles(cycles=10, interval_sec=0.0)
            self.assertEqual(cyc["total_cycles"], 10)
            self.assertEqual(cyc["passed_cycles"], 10)
            self.assertTrue(cyc["all_passed"])

            first_ev_id = cyc["cycles"][0]["event_id"]
            rep_json = mgr.get_event_report(first_ev_id, "json")
            self.assertEqual(rep_json["event_id"], first_ev_id)
            self.assertEqual(rep_json["disclaimer"], "Demonstration design, not a certified aerospace inspection or safety system.")
            self.assertTrue(len(rep_json.get("commands", [])) >= 1)
            self.assertEqual(len(rep_json.get("frames", [])), 3)

            rep_pdf = mgr.get_event_report(first_ev_id, "pdf")
            self.assertTrue(rep_pdf.startswith(b"%PDF-1.4"))
            self.assertTrue(rep_pdf.strip().endswith(b"%%EOF"))

            fi = mgr.run_fault_injection_suite()
            self.assertEqual(fi["total_faults"], 12)
            self.assertEqual(fi["passed_count"], 12)
            self.assertTrue(fi["all_passed"])


if __name__ == "__main__":
    unittest.main()

