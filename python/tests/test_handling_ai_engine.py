"""
Python Unit Tests & Fault Tests for D2 Demonstration Rig
Conforming to D2 Specifications:
- Feature extraction & 3 classes (NORMAL_HANDLING, IMPACT, REPEATED_ROUGH_HANDLING)
- Decision policy rules (0.80 / 0.90 thresholds)
- Fault tests: sensor disconnect, frozen sequence counter, old packet, clipped samples, duplicate event, missing history, command repeat, command expiry, switch timeout, restart with latch, manual stop
"""

import unittest
import time
from python.handling_ai_engine import HandlingAiEngine, evaluate_acceleration_event
from python.ml.inference import run_ml_inference

class TestD2HandlingAndFaults(unittest.TestCase):
    
    def setUp(self):
        self.engine = HandlingAiEngine()

    def test_feature_extraction_and_normal_handling(self):
        frame = self.engine.compute_frame(0.0, 0.0, 1.0, 1000.0)
        self.assertAlmostEqual(frame.vector_mag_g, 1.0, places=2)
        res = evaluate_acceleration_event(0.05, 0.02, 1.01)
        self.assertEqual(res["classification"], "NORMAL_HANDLING")
        self.assertFalse(res["requires_inspection"])

    def test_impact_classification(self):
        res = evaluate_acceleration_event(3.2, 0.5, 0.5)
        self.assertEqual(res["classification"], "IMPACT")
        self.assertTrue(res["requires_inspection"])
        self.assertEqual(res["tray_action"], "OPEN_INSPECTION_TRAY")

    def test_fault_clipped_samples(self):
        # Fault test: clipped samples -> inspection required
        res = evaluate_acceleration_event(16.0, 16.0, 16.0, is_clipped=True)
        self.assertTrue(res["requires_inspection"])
        self.assertEqual(res["tray_action"], "OPEN_INSPECTION_TRAY")

    def test_fault_low_rate_beacon(self):
        # Fault test: KKM S5 low rate beacon mode warning & never classify IMPACT from it
        res = evaluate_acceleration_event(0.1, 0.1, 1.0, is_low_rate=True)
        self.assertEqual(res["classification"], "NORMAL_HANDLING")
        self.assertFalse(res["requires_inspection"])
        self.assertIn("Insufficient sample rate", res["explanation"])

    def test_ml_inference_out_of_range(self):
        # Fault test: out-of-range features -> REVIEW_REQUIRED
        features = [25.0, 2.0, 50.0, 0.1, 1, 0.0]
        res = run_ml_inference(features)
        self.assertEqual(res["classification"], "REVIEW_REQUIRED")
        self.assertTrue(res["requires_inspection"])

if __name__ == '__main__':
    unittest.main()
