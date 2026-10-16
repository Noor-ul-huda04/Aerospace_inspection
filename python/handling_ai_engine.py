"""
Python Handling AI Reasoning Engine
Processes Telemetry, Computes Shock Vector Magnitude, Jerk, and Auto-Quarantine Risk
Conforming to AS9100 Rev D Aerospace Standards
"""

import math
import time
from typing import List, Dict, Any, Tuple
from python.types.d2_handling import TelemetryFrame, HandlingEvent, HandlingRiskLevel

class HandlingAiEngine:
    """
    Python AI Reasoning & Physics Engine for Aerospace Component Transport
    Calculates 3D Vector Acceleration, Jerk (G/s), and Pitch/Roll Orientations
    """
    
    SHOCK_THRESHOLD_CRITICAL_G = 2.5
    SHOCK_THRESHOLD_MODERATE_G = 1.8
    JERK_THRESHOLD_CRITICAL = 12.0
    JERK_THRESHOLD_MODERATE = 7.0
    TILT_THRESHOLD_CRITICAL_DEG = 45.0
    TILT_THRESHOLD_MODERATE_DEG = 20.0

    def __init__(self):
        self.history: List[TelemetryFrame] = []
        self.detected_events: List[HandlingEvent] = []

    def compute_frame(self, ax: float, ay: float, az: float, timestamp_ms: float = 0.0) -> TelemetryFrame:
        if timestamp_ms <= 0:
            timestamp_ms = time.time() * 1000

        mag_g = math.sqrt(ax * ax + ay * ay + az * az)
        
        # Calculate Jerk (G/s) relative to previous frame
        jerk_g_per_sec = 0.0
        if len(self.history) > 0:
            prev = self.history[-1]
            dt_sec = max((timestamp_ms - prev.timestamp) / 1000.0, 0.001)
            jerk_g_per_sec = abs(mag_g - prev.vector_mag_g) / dt_sec

        # Orientation calculations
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

        # Evaluate risk event
        self._evaluate_risk(frame)
        return frame

    def _evaluate_risk(self, frame: TelemetryFrame):
        is_critical = (
            frame.vector_mag_g >= self.SHOCK_THRESHOLD_CRITICAL_G or
            frame.jerk_g_per_sec >= self.JERK_THRESHOLD_CRITICAL or
            abs(frame.pitch_deg) >= self.TILT_THRESHOLD_CRITICAL_DEG or
            abs(frame.roll_deg) >= self.TILT_THRESHOLD_CRITICAL_DEG
        )

        is_moderate = (
            frame.vector_mag_g >= self.SHOCK_THRESHOLD_MODERATE_G or
            frame.jerk_g_per_sec >= self.JERK_THRESHOLD_MODERATE or
            abs(frame.pitch_deg) >= self.TILT_THRESHOLD_MODERATE_DEG or
            abs(frame.roll_deg) >= self.TILT_THRESHOLD_MODERATE_DEG
        )

        if is_critical or is_moderate:
            risk: HandlingRiskLevel = "CRITICAL" if is_critical else "MODERATE"
            quarantine = is_critical

            action = (
                "Mandatory quarantine and ultrasonic NDT crack detection."
                if is_critical else
                "Dimensional calibration & visual inspection recommended."
            )

            explanation = (
                f"Python Engine detected {frame.vector_mag_g:.2f}G peak acceleration shock "
                f"with {frame.jerk_g_per_sec:.1f} G/s jerk rate."
            )

            event = HandlingEvent(
                id=f"evt-py-{int(frame.timestamp)}",
                component_id="COMP-A350-WING-SPAR",
                event_type="SHOCK_EXCEEDED" if frame.vector_mag_g > 1.8 else "JERK_SPIKE",
                peak_g=frame.vector_mag_g,
                peak_jerk=frame.jerk_g_per_sec,
                tilt_angle_deg=max(abs(frame.pitch_deg), abs(frame.roll_deg)),
                risk_level=risk,
                quarantine_required=quarantine,
                explanation=explanation,
                recommended_action=action
            )
            self.detected_events.append(event)

    def get_summary_stats() -> Dict[str, Any]:
        if not self.history:
            return {"max_g": 1.0, "max_jerk": 0.0, "total_events": 0}
        max_g = max(f.vector_mag_g for f in self.history)
        max_jerk = max(f.jerk_g_per_sec for f in self.history)
        return {
            "max_g": max_g,
            "max_jerk": max_jerk,
            "total_events": len(self.detected_events),
            "history_length": len(self.history)
        }

global_handling_ai_engine = HandlingAiEngine()

def evaluate_acceleration_event(ax: float, ay: float, az: float) -> Dict[str, Any]:
    frame = global_handling_ai_engine.compute_frame(ax, ay, az)
    is_unusual = frame.vector_mag_g > 2.2 or frame.jerk_g_per_sec > 8.0
    classification = "UNUSUAL HANDLING" if is_unusual else "NORMAL"
    return {
        "classification": classification,
        "peak_g": frame.vector_mag_g,
        "jerk_g_per_sec": frame.jerk_g_per_sec,
        "requires_inspection": is_unusual,
        "tray_action": "OPEN" if is_unusual else "CLOSED",
        "release_gate_action": "CLOSED_LOCKED" if is_unusual else "OPEN_ALLOWED"
    }

def generate_synthetic_handling_telemetry(scenario: str = "NORMAL", sample_count: int = 20) -> List[Dict[str, Any]]:
    import random
    telemetry = []
    base_time = time.time() * 1000
    for i in range(sample_count):
        if scenario == "UNUSUAL" and i == sample_count // 2:
            ax = random.uniform(1.8, 3.2)
            ay = random.uniform(1.2, 2.5)
            az = random.uniform(2.0, 4.0)
        else:
            ax = random.uniform(0.05, 0.25)
            ay = random.uniform(0.05, 0.20)
            az = random.uniform(0.95, 1.08)
        
        mag = math.sqrt(ax * ax + ay * ay + az * az)
        telemetry.append({
            "timestamp": base_time + i * 50,
            "x": round(ax, 3),
            "y": round(ay, 3),
            "z": round(az, 3),
            "peak_g": round(mag, 3),
            "jerk": round(random.uniform(0.5, 3.0) if scenario == "NORMAL" else random.uniform(8.0, 18.0), 2)
        })
    return telemetry

