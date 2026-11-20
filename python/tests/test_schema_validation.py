"""
Python Unit Tests for Inspection Schema Validation
Conforming to D2 Optical Defect & Custody Reporting
"""

import unittest
from python.types.inspection_schema import validate_inspection_result, InspectionResult

class TestSchemaValidation(unittest.TestCase):
    
    def test_valid_inspection_schema(self):
        data = {
            "findings": [
                {
                    "type": "Crack",
                    "severity": "CRITICAL",
                    "description": "Hairline fatigue crack",
                    "bbox": {"x": 10, "y": 20, "w": 15, "h": 15},
                    "estimatedSizeMm": 2.5,
                    "confidence": 0.95
                }
            ],
            "overall_result": "ANOMALY_DETECTED",
            "reasoning": "Critical crack detected on blade root.",
            "confidence": 0.95
        }
        res = validate_inspection_result(data)
        self.assertIsInstance(res, InspectionResult)
        self.assertEqual(res.overall_result, "ANOMALY_DETECTED")
        self.assertEqual(len(res.findings), 1)

if __name__ == '__main__':
    unittest.main()
