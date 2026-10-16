"""
Python Unit Tests for Handling AI Engine
Tests 3D Acceleration, Jerk Calculation, Shock Thresholds, and Quarantining
"""

import unittest
from python.handling_ai_engine import HandlingAiEngine

class TestHandlingAiEngine(unittest.TestCase):
    
    def setUp(self):
        self.engine = HandlingAiEngine()

    def test_normal_telemetry(self):
        frame = self.engine.compute_frame(0.0, 0.0, 1.0, 1000.0)
        self.assertAlmostEqual(frame.vector_mag_g, 1.0, places=2)
        self.assertEqual(len(self.engine.detected_events), 0)

    def test_shock_event_detection(self):
        self.engine.compute_frame(0.0, 0.0, 1.0, 1000.0)
        # Severe shock spike (3.0G)
        frame2 = self.engine.compute_frame(2.0, 2.0, 1.0, 1100.0)
        self.assertGreater(frame2.vector_mag_g, 2.5)
        self.assertGreater(len(self.engine.detected_events), 0)
        event = self.engine.detected_events[-1]
        self.assertEqual(event.risk_level, "CRITICAL")
        self.assertTrue(event.quarantine_required)

if __name__ == '__main__':
    unittest.main()
