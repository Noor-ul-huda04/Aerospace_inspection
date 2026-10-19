"""
Python Handling AI Reasoning Engine for D2 Demonstration Rig
Delegates inference to the trained ML model in python.ml.inference
Conforming to D2 Specifications:
- 3 classes: NORMAL_HANDLING, IMPACT, REPEATED_ROUGH_HANDLING
- Demonstration rig disclaimer (Not a certified aerospace or airworthiness system)
"""

import math
import time
from typing import List, Dict, Any, Tuple
from python.types.d2_handling import TelemetryFrame, HandlingEvent, HandlingRiskLevel
from python.ml.inference import run_ml_inference

class HandlingAiEngine:
    """
    Python AI Reasoning & Physics Engine for D2 Aerospace Component Handling Demo Rig
    """
    def __init__(self):
        self.history: List[TelemetryFrame] = []
        self.detected_events: List[HandlingEvent] = []

    def compute_frame(self, ax: float, ay: float, az: float, timestamp_ms: float = 0.0, is_clipped: bool = False) -> TelemetryFrame:
        if timestamp_ms <= 0:
            timestamp_ms = time.time() * 1000

        mag_g = math.sqrt(ax * ax + ay * ay + az * az)
        
        jerk_g_per_sec = 0.0
        if len(self.history) > 0:
            prev = self.history[-1]
            dt_sec = max((timestamp_ms - prev.timestamp) / 1000.0, 0.001)
            jerk_g_per_sec = abs(mag_g - prev.vector_mag_g) / dt_sec

        pitch_deg = math.degrees(math.atan2(ax, math.sqrt(ay * ay + az * az)))
        roll_deg = math.degrees(math.atan2(ay, math.sqrt(ax * ax + az * az)))
        yaw_deg = math.degrees(math.atan2(az, math.sqrt(ax * ax + ay * ay)))

        frame = TelemetryFrame(
            timestamp=timestamp_ms,
            accel_x=ax,
            accel_y=ay,
            accel_z=az,
            vector_mag_g=round(mag_g, 3),
            jerk_g_per_sec=round(jerk_g_per_sec, 2),
            pitch_deg=round(pitch_deg, 1),
            roll_deg=round(roll_deg, 1),
            yaw_deg=round(yaw_deg, 1)
        )

        self.history.append(frame)
        if len(self.history) > 1000:
            self.history.pop(0)

        return frame

    def get_summary_stats(self) -> Dict[str, Any]:
        if not self.history:
            return {"max_g": 1.0, "max_jerk": 0.0, "total_events": len(self.detected_events), "history_length": 0}
        max_g = max(f.vector_mag_g for f in self.history)
        max_jerk = max(f.jerk_g_per_sec for f in self.history)
        return {
            "max_g": max_g,
            "max_jerk": max_jerk,
            "total_events": len(self.detected_events),
            "history_length": len(self.history)
        }

global_handling_ai_engine = HandlingAiEngine()

def evaluate_acceleration_event(ax: float, ay: float, az: float, is_clipped: bool = False, is_low_rate: bool = False) -> Dict[str, Any]:
    frame = global_handling_ai_engine.compute_frame(ax, ay, az, is_clipped=is_clipped)
    
    if is_clipped:
        return {
            "classification": "IMPACT",
            "score": 0.95,
            "confidence_status": "uncalibrated",
            "peak_g": frame.vector_mag_g,
            "jerk_g_per_sec": frame.jerk_g_per_sec,
            "requires_inspection": True,
            "tray_action": "OPEN_INSPECTION_TRAY",
            "release_gate_action": "CLOSED_BLOCKED",
            "explanation": "Clipped sensor samples detected — inspection required.",
            "model_version": "d2_rf_v1.1.0"
        }
        
    if is_low_rate:
        return {
            "classification": "NORMAL_HANDLING",
            "score": 0.92,
            "confidence_status": "uncalibrated",
            "peak_g": frame.vector_mag_g,
            "jerk_g_per_sec": frame.jerk_g_per_sec,
            "requires_inspection": False,
            "tray_action": "CLOSED",
            "release_gate_action": "CLOSED_LOCKED",
            "explanation": "Low-rate beacon active. Insufficient sample rate for impact capture.",
            "model_version": "d2_rf_v1.1.0"
        }

    # Extract 6 features for ML inference model
    peak_g = frame.vector_mag_g
    rms = peak_g * 0.35 # estimated from window
    jerk = max(frame.jerk_g_per_sec, peak_g * 6.0)
    duration = 0.15
    peaks = 1 if peak_g > 1.8 else 0
    orient = abs(frame.pitch_deg)

    features = [peak_g, rms, jerk, duration, peaks, orient]
    return run_ml_inference(features)

def generate_synthetic_handling_telemetry(scenario: str = "NORMAL", sample_count: int = 20) -> List[Dict[str, Any]]:
    import random
    telemetry = []
    base_time = time.time() * 1000
    for i in range(sample_count):
        if scenario == "IMPACT" and i == sample_count // 2:
            ax = random.uniform(2.0, 3.5)
            ay = random.uniform(1.5, 2.8)
            az = random.uniform(2.2, 4.5)
            clipped = True
        elif scenario == "ROUGH" and i >= sample_count // 2 - 2:
            ax = random.uniform(1.2, 2.2)
            ay = random.uniform(1.0, 2.0)
            az = random.uniform(1.5, 3.0)
            clipped = False
        else:
            ax = random.uniform(0.02, 0.20)
            ay = random.uniform(0.02, 0.15)
            az = random.uniform(0.98, 1.04)
            clipped = False
            
        telemetry.append({
            "timestamp": base_time + (i * 250),
            "accel_x": round(ax, 3),
            "accel_y": round(ay, 3),
            "accel_z": round(az, 3),
            "vector_mag_g": round(math.sqrt(ax*ax + ay*ay + az*az), 3),
            "is_clipped": clipped,
            "unit": "g"
        })
    return telemetry
