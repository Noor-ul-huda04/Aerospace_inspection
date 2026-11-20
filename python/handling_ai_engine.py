"""
Python Handling AI Reasoning Engine for D2 Demonstration Rig
Enforces:
1. Features must come from a buffered 400 Hz window (0.5 s before + 1.5 s after the trigger) via shared extractor.
2. A single frame must never be classified.
3. The low-rate (KKM S5, ~2.5 Hz) path returns REVIEW_REQUIRED with
   "low-rate mode: inspection-grade decisions unavailable", never NORMAL_HANDLING, score=None.
4. No hardcoded probabilities or fake AI scores; MODEL_UNAVAILABLE -> REVIEW_REQUIRED, score=None.
"""

import math
import time
from typing import List, Dict, Any
from python.types.d2_handling import TelemetryFrame, HandlingEvent
from python.ml.inference import infer_event_window


class HandlingAiEngine:
    """
    Maintains a rolling 400 Hz event window buffer (up to 800 samples = 2.0 s)
    and passes buffered windows to the ML inference engine.
    """

    def __init__(self):
        self.history: List[TelemetryFrame] = []
        self.window_buffer: List[Dict[str, Any]] = []
        self.buffer_max_size = 800  # 2.0s @ 400 Hz
        self.detected_events: List[HandlingEvent] = []

    def add_sample_to_window(
        self,
        ax: float,
        ay: float,
        az: float,
        timestamp_ms: float = 0.0,
        is_clipped: bool = False,
        sequence_id: int = 0,
    ) -> TelemetryFrame:
        if timestamp_ms <= 0:
            timestamp_ms = time.time() * 1000.0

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
            yaw_deg=round(yaw_deg, 1),
        )

        self.history.append(frame)
        if len(self.history) > 1000:
            self.history.pop(0)

        self.window_buffer.append(
            {
                "timestamp": timestamp_ms,
                "accel_x": ax,
                "accel_y": ay,
                "accel_z": az,
                "is_clipped": is_clipped,
                "sequence_id": sequence_id,
                "unit": "g",
            }
        )
        if len(self.window_buffer) > self.buffer_max_size:
            self.window_buffer.pop(0)

        return frame

    def compute_frame(self, ax: float, ay: float, az: float, timestamp_ms: float = 0.0) -> TelemetryFrame:
        return self.add_sample_to_window(ax, ay, az, timestamp_ms=timestamp_ms)

    def get_current_window(self) -> List[Dict[str, Any]]:
        return list(self.window_buffer)

    def clear_window(self):
        self.window_buffer.clear()

    def get_summary_stats(self) -> Dict[str, Any]:
        if not self.history:
            return {"max_g": 1.0, "max_jerk": 0.0, "total_events": len(self.detected_events), "history_length": 0}
        max_g = max(f.vector_mag_g for f in self.history)
        max_jerk = max(f.jerk_g_per_sec for f in self.history)
        return {
            "max_g": max_g,
            "max_jerk": max_jerk,
            "total_events": len(self.detected_events),
            "history_length": len(self.history),
            "window_buffer_len": len(self.window_buffer),
        }


global_handling_ai_engine = HandlingAiEngine()


def evaluate_window_event(
    raw_window: List[Dict[str, Any]],
    is_clipped: bool = False,
    is_low_rate: bool = False,
    missing_history: bool = False,
    uncertain_id: bool = False,
) -> Dict[str, Any]:
    """
    Evaluates a 400 Hz event window (0.5 s pre-trigger + 1.5 s post-trigger).
    A single frame must never be classified.
    """
    return infer_event_window(
        raw_window or [],
        is_clipped=is_clipped,
        is_low_rate=is_low_rate,
        missing_history=missing_history,
        uncertain_id=uncertain_id,
    )


def evaluate_acceleration_event(
    ax: float,
    ay: float,
    az: float,
    is_clipped: bool = False,
    is_low_rate: bool = False,
) -> Dict[str, Any]:
    """
    Single frame must never be classified alone.
    Adds sample to the rolling buffer and delegates window evaluation to infer_event_window.
    """
    global_handling_ai_engine.add_sample_to_window(ax, ay, az, is_clipped=is_clipped)
    window = global_handling_ai_engine.get_current_window()
    return infer_event_window(
        window,
        is_clipped=is_clipped,
        is_low_rate=is_low_rate,
        missing_history=False if (is_clipped or is_low_rate) else (len(window) < 100),
    )


def generate_synthetic_handling_telemetry(scenario: str = "NORMAL", sample_count: int = 20) -> List[Dict[str, Any]]:
    import random

    telemetry = []
    base_time = time.time() * 1000.0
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

        telemetry.append(
            {
                "timestamp": base_time + (i * 250),
                "accel_x": round(ax, 3),
                "accel_y": round(ay, 3),
                "accel_z": round(az, 3),
                "vector_mag_g": round(math.sqrt(ax * ax + ay * ay + az * az), 3),
                "is_clipped": clipped,
                "unit": "g",
            }
        )
    return telemetry
