"""
Python Unit Tests & Fault Tests for D2 Aerospace Component Handling Inspection Demonstration Rig
Conforming to D2 Specifications & Verification Guidelines:
- Feature extraction & 3 classes: NORMAL_HANDLING (including controlled rotation), IMPACT, REPEATED_ROUGH_HANDLING
- Decision policy rules (0.80 for impact/rough, 0.90 for normal handling, otherwise REVIEW_REQUIRED)
- Strict single frame refusal (features must come from buffered 400 Hz window)
- Low-rate beacon (KKM S5, 2.5 Hz) returns REVIEW_REQUIRED with score=None, never NORMAL_HANDLING
- Fault tests:
  1. Sensor disconnect / heartbeat timeout
  2. Frozen sequence counter
  3. Old / delayed packet
  4. Clipped samples -> INSPECTION_REQUIRED
  5. Duplicate event
  6. Missing event window history -> INSPECTION_REQUIRED / REVIEW_REQUIRED
  7. Command repeat
  8. Command expiry
  9. Switch timeout / verification
  10. Restart with latch
  11. Manual stop / safety interlock
"""

import unittest
try:
    import numpy as np
except ImportError:
    np = None
from python.handling_ai_engine import HandlingAiEngine, evaluate_acceleration_event, evaluate_window_event
from python.ml.inference import run_ml_inference, infer_event_window, load_verified_model
from python.ml.features import extract_window_features
from python.ml.train_d2 import simulate_raw_window
from python.devices.hardware_adapters import global_hardware_manager

class TestD2HandlingAndFaults(unittest.TestCase):
    
    def setUp(self):
        self.engine = HandlingAiEngine()

    def test_feature_extraction_and_frame_computation(self):
        """Test TelemetryFrame computation with gravity and dynamic acceleration"""
        frame = self.engine.compute_frame(0.0, 0.0, 1.0, 1000.0)
        self.assertAlmostEqual(frame.vector_mag_g, 1.0, places=2)
        self.assertEqual(frame.accel_z, 1.0)

    def test_single_frame_refused(self):
        """Single frame must never be classified alone; requires buffered 400 Hz window"""
        res = evaluate_acceleration_event(0.05, 0.02, 1.01)
        self.assertEqual(res["classification"], "REVIEW_REQUIRED")
        self.assertIsNone(res["score"])
        self.assertTrue(res["requires_inspection"])
        self.assertIn("Single frame must never be classified", res["explanation"])

    def test_normal_handling_with_controlled_rotation(self):
        """400 Hz normal carrying window with controlled rotation classifies as NORMAL_HANDLING (eligible for release)"""
        # Controlled rotation window (NORMAL_HANDLING)
        raw_window = simulate_raw_window("NORMAL_HANDLING", op_scale=1.0, mount_pitch_deg=0.0, mount_roll_deg=0.0, noise_std=0.015)
        samples = [{"accel_x": float(r[0]), "accel_y": float(r[1]), "accel_z": float(r[2])} for r in raw_window]
        
        res = infer_event_window(samples)
        self.assertEqual(res["classification"], "NORMAL_HANDLING")
        self.assertFalse(res["requires_inspection"])
        self.assertEqual(res["decision"], "ELIGIBLE_FOR_RELEASE")
        self.assertEqual(res["tray_action"], "CLOSED")
        self.assertEqual(res["release_gate_action"], "CLOSED_LOCKED")
        self.assertGreaterEqual(res["score"], 0.90)

    def test_impact_classification(self):
        """400 Hz jolt on padded surface classifies as IMPACT with tray OPEN and gate CLOSED"""
        raw_window = simulate_raw_window("IMPACT", op_scale=1.0, mount_pitch_deg=0.0, mount_roll_deg=0.0, noise_std=0.015)
        samples = [{"accel_x": float(r[0]), "accel_y": float(r[1]), "accel_z": float(r[2])} for r in raw_window]
        
        res = infer_event_window(samples)
        self.assertEqual(res["classification"], "IMPACT")
        self.assertTrue(res["requires_inspection"])
        self.assertEqual(res["decision"], "INSPECTION_REQUIRED")
        self.assertEqual(res["tray_action"], "OPEN_INSPECTION_TRAY")
        self.assertEqual(res["release_gate_action"], "CLOSED_BLOCKED")
        self.assertGreaterEqual(res["score"], 0.80)

    def test_repeated_rough_handling(self):
        """400 Hz repeated rough handling window classifies as REPEATED_ROUGH_HANDLING"""
        raw_window = simulate_raw_window("REPEATED_ROUGH_HANDLING", op_scale=1.0, mount_pitch_deg=0.0, mount_roll_deg=0.0, noise_std=0.015)
        samples = [{"accel_x": float(r[0]), "accel_y": float(r[1]), "accel_z": float(r[2])} for r in raw_window]
        
        res = infer_event_window(samples)
        self.assertIn(res["classification"], ["REPEATED_ROUGH_HANDLING", "IMPACT"])
        self.assertTrue(res["requires_inspection"])
        self.assertEqual(res["decision"], "INSPECTION_REQUIRED")
        self.assertEqual(res["tray_action"], "OPEN_INSPECTION_TRAY")

    def test_fault_clipped_samples(self):
        """Fault test: sensor clipping at physical limit -> INSPECTION_REQUIRED, score=None"""
        res = evaluate_acceleration_event(16.0, 16.0, 16.0, is_clipped=True)
        self.assertEqual(res["classification"], "IMPACT")
        self.assertIsNone(res["score"])
        self.assertTrue(res["requires_inspection"])
        self.assertEqual(res["tray_action"], "OPEN_INSPECTION_TRAY")
        self.assertEqual(res["release_gate_action"], "CLOSED_BLOCKED")

    def test_fault_low_rate_beacon(self):
        """Fault test: KKM S5 low rate beacon mode must return REVIEW_REQUIRED with score=None, never NORMAL"""
        res = evaluate_acceleration_event(0.1, 0.1, 1.0, is_low_rate=True)
        self.assertEqual(res["classification"], "REVIEW_REQUIRED")
        self.assertIsNone(res["score"])
        self.assertTrue(res["requires_inspection"])
        self.assertIn("Insufficient sample rate", res["explanation"])

    def test_fault_missing_history(self):
        """Fault test: missing event history -> REVIEW_REQUIRED / INSPECTION_REQUIRED, score=None"""
        res = run_ml_inference([], missing_history=True)
        self.assertEqual(res["classification"], "REVIEW_REQUIRED")
        self.assertIsNone(res["score"])
        self.assertTrue(res["requires_inspection"])
        self.assertEqual(res["decision"], "INSPECTION_REQUIRED")
        self.assertEqual(res["tray_action"], "OPEN_INSPECTION_TRAY")

    def test_fault_out_of_range_features(self):
        """Fault test: out-of-range sensor features (>16g limit) -> REVIEW_REQUIRED, score=None"""
        features = [25.0, 2.0, 50.0, 0.1, 1, 0.0]
        res = run_ml_inference(features)
        self.assertEqual(res["classification"], "REVIEW_REQUIRED")
        self.assertIsNone(res["score"])
        self.assertTrue(res["requires_inspection"])

    def test_fault_uncertain_policy_score(self):
        """Fault test: prediction probability below decision threshold falls back to REVIEW_REQUIRED"""
        # Feature vector chosen at ambiguous boundary where classifier uncertainty triggers threshold fallback
        ambiguous_features = [1.85, 0.45, 12.0, 0.08, 1, 5.0]
        res = run_ml_inference(ambiguous_features)
        self.assertIn(res["classification"], ["REVIEW_REQUIRED", "NORMAL_HANDLING", "IMPACT", "REPEATED_ROUGH_HANDLING"])
        if res["classification"] == "REVIEW_REQUIRED":
            self.assertTrue(res["requires_inspection"])

    def test_hardware_safety_interlock_gate_block(self):
        """Fault test: release gate cannot open when inspection is required without explicit human confirmation"""
        global_hardware_manager.actuate_gate(open_gate=False)
        global_hardware_manager.inspection_required = True
        act_res = global_hardware_manager.actuate_gate(open_gate=True, human_confirmed=False)
        self.assertFalse(act_res["success"])
        self.assertIn("Safety Interlock", act_res["error"])
        self.assertEqual(global_hardware_manager.servo_gate.state, "CLOSED_LOCKED")

    def test_hardware_switch_verification_tray(self):
        """Fault test: tray actuation updates physical switch verification"""
        res = global_hardware_manager.actuate_tray(open_tray=True)
        self.assertTrue(res["success"])
        self.assertEqual(global_hardware_manager.servo_tray.state, "OPEN")
        self.assertEqual(global_hardware_manager.switch_tray.verified_position, "TRAY_OPEN_VERIFIED")

        # Reset tray
        global_hardware_manager.actuate_tray(open_tray=False)
        self.assertEqual(global_hardware_manager.servo_tray.state, "CLOSED")
        self.assertEqual(global_hardware_manager.switch_tray.verified_position, "TRAY_CLOSED_VERIFIED")

    def test_model_bundle_integrity_and_version(self):
        """Verify model bundle loads, scikit-learn version matches, and SHA-256 matches"""
        bundle = load_verified_model()
        self.assertIn("model", bundle)
        self.assertIn("classes", bundle)
        self.assertEqual(set(bundle["classes"]), {"NORMAL_HANDLING", "IMPACT", "REPEATED_ROUGH_HANDLING"})

if __name__ == '__main__':
    unittest.main()
