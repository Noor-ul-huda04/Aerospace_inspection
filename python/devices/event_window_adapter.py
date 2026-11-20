"""
Event Window Adapter Interface & Validator for D2 400 Hz Event Capture
Provides a unified adapter interface (EventWindowSourceAdapter) so high-rate
hardware sources (BLE high-rate node / ESP32-attached buffered accelerometer)
and replay sources plug in identically.

Validates:
- Acceleration unit consistency (documented strictly as "g"; rejects unknown units)
- Sample rate & window completeness (400 Hz, 800 samples: 200 pre + 600 post; <100 -> missing history)
- Sequence numbers: detects gaps, packet loss, duplicate packets, and reorders out-of-order samples
- Clipped samples (>= 15.9 g or clipping flag)
- Component identity certainty
"""

from abc import ABC, abstractmethod
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional
import json
import os


ALLOWED_ACCEL_UNITS = {"g"}


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat().replace("+00:00", "Z")


def parse_iso_utc_age_sec(ts_value: Any) -> float:
    if ts_value is None:
        return 0.0
    if isinstance(ts_value, (int, float)):
        now_ms = datetime.now(timezone.utc).timestamp() * 1000.0
        val_ms = float(ts_value) if float(ts_value) > 1e12 else float(ts_value) * 1000.0
        return max(0.0, round((now_ms - val_ms) / 1000.0, 3))
    if isinstance(ts_value, str) and ts_value.strip():
        try:
            clean = ts_value.strip().replace("Z", "+00:00")
            dt = datetime.fromisoformat(clean)
            if dt.tzinfo is None:
                dt = dt.replace(tzinfo=timezone.utc)
            now_dt = datetime.now(timezone.utc)
            return max(0.0, round((now_dt - dt).total_seconds(), 3))
        except Exception:
            return 0.0
    return 0.0


class EventWindowSourceAdapter(ABC):
    """Unified interface for high-rate hardware and replay event window sources."""

    source_type: str = "ABSTRACT"

    @abstractmethod
    def read_window(self, payload_or_id: Any) -> Dict[str, Any]:
        """Normalizes an incoming source payload into the canonical D2 event-window structure."""
        raise NotImplementedError


class HardwareEventWindowAdapter(EventWindowSourceAdapter):
    """Adapter for 400 Hz buffered windows from high-rate BLE node or ESP32-attached accelerometer."""

    source_type: str = "HARDWARE_400HZ"

    def read_window(self, payload_or_id: Any) -> Dict[str, Any]:
        if not isinstance(payload_or_id, dict):
            raise ValueError("Hardware event window payload must be a JSON object.")
        normalized = dict(payload_or_id)
        normalized.setdefault("data_source", "HARDWARE_400HZ")
        normalized.setdefault("unit", "g")
        normalized.setdefault("window_completed_at", utc_now_iso())
        return normalized


class ReplayEventWindowAdapter(EventWindowSourceAdapter):
    """Adapter for recorded/replay event windows from config/replay_dataset.json or synthetic test runs."""

    source_type: str = "REPLAY"

    def __init__(self, replay_path: Optional[str] = None):
        root_dir = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
        self.replay_path = replay_path or os.path.join(root_dir, "config", "replay_dataset.json")

    def read_window(self, payload_or_id: Any) -> Dict[str, Any]:
        if isinstance(payload_or_id, dict):
            normalized = dict(payload_or_id)
            normalized["data_source"] = "REPLAY"
            normalized.setdefault("unit", "g")
            normalized.setdefault("window_completed_at", utc_now_iso())
            return normalized

        if isinstance(payload_or_id, str) and os.path.exists(self.replay_path):
            with open(self.replay_path, "r", encoding="utf-8") as f:
                records = json.load(f)
            for rec in records:
                if rec.get("sequence_id") == payload_or_id or rec.get("event_id") == payload_or_id:
                    out = dict(rec)
                    out["data_source"] = "REPLAY"
                    out.setdefault("unit", "g")
                    out.setdefault("window_completed_at", utc_now_iso())
                    return out
        raise ValueError(f"Replay window '{payload_or_id}' not found.")


def validate_event_window(payload: Dict[str, Any], policy: Optional[Dict[str, Any]] = None) -> Dict[str, Any]:
    """
    Validates a complete D2 event window (400 Hz, 800 samples: 0.5 s pre + 1.5 s post trigger).
    Raises ValueError on unit inconsistency or invalid payload type so HTTP endpoints return 400.
    Returns validation summary with cleaned/reordered samples and safety flags.
    """
    if not isinstance(payload, dict):
        raise ValueError("Event window payload must be a JSON object.")

    policy = policy or {}
    high_rate_cfg = policy.get("high_rate_capture", {})
    sensor_limits = policy.get("sensor_limits", {})
    clipping_threshold_g = float(
        high_rate_cfg.get("clipping_threshold_g", sensor_limits.get("clipping_threshold_g", 15.9))
    )
    accel_range_g = float(
        payload.get("accel_range_g", high_rate_cfg.get("accel_range_g", sensor_limits.get("accel_range_g", 16.0)))
    )
    min_valid_samples = int(high_rate_cfg.get("min_valid_samples", 100))
    expected_samples = int(high_rate_cfg.get("window_samples", 800))

    # 1. Unit consistency check (strictly "g"; reject unknown/m/s^2/etc.)
    raw_unit = payload.get("unit")
    if raw_unit is None:
        raise ValueError("Missing acceleration 'unit'. Documented acceleration unit must be 'g'.")
    unit_norm = str(raw_unit).strip().lower()
    if unit_norm not in ALLOWED_ACCEL_UNITS:
        raise ValueError(
            f"Unsupported acceleration unit '{raw_unit}'. Only 'g' is accepted for D2 event windows."
        )

    component_id = str(payload.get("component_id", "")).strip()
    session_id = str(payload.get("session_id", "")).strip()
    event_id = str(payload.get("event_id", "")).strip()
    window_id = str(payload.get("window_id") or event_id or "").strip()

    uncertain_id = bool(payload.get("uncertain_id", False)) or (not component_id) or component_id.upper().startswith("UNKNOWN")
    if not event_id:
        raise ValueError("Missing required 'event_id'.")
    if not session_id:
        raise ValueError("Missing required 'session_id'.")

    sample_rate_hz = float(payload.get("sample_rate_hz", 400.0))
    is_low_rate = sample_rate_hz < 50.0 or bool(payload.get("is_low_rate", False))

    raw_samples = payload.get("samples", [])
    if not isinstance(raw_samples, list):
        raise ValueError("'samples' must be an array of accelerometer samples.")

    top_seq_nums = payload.get("sequence_numbers")
    top_clipping_flags = payload.get("clipping_flags")
    top_timestamps = payload.get("timestamps")

    normalized_samples: List[Dict[str, Any]] = []
    seen_seqs = set()
    duplicate_packets = 0
    reordered_packets = 0
    clipped_detected = bool(payload.get("is_clipped", False))

    for idx, s in enumerate(raw_samples):
        if isinstance(s, (list, tuple)) and len(s) >= 3:
            ax, ay, az = float(s[0]), float(s[1]), float(s[2])
            seq = int(top_seq_nums[idx]) if isinstance(top_seq_nums, list) and idx < len(top_seq_nums) else idx
            ts = float(top_timestamps[idx]) if isinstance(top_timestamps, list) and idx < len(top_timestamps) else float(idx) * (1000.0 / max(sample_rate_hz, 1.0))
            s_unit = unit_norm
            s_clip = bool(top_clipping_flags[idx]) if isinstance(top_clipping_flags, list) and idx < len(top_clipping_flags) else False
        elif isinstance(s, dict):
            if "unit" in s and s["unit"] is not None:
                su = str(s["unit"]).strip().lower()
                if su not in ALLOWED_ACCEL_UNITS:
                    raise ValueError(f"Inconsistent sample unit '{s['unit']}' at index {idx}; expected 'g'.")
                s_unit = su
            else:
                s_unit = unit_norm
            ax = float(s.get("accel_x", s.get("ax", s.get("x", 0.0))))
            ay = float(s.get("accel_y", s.get("ay", s.get("y", 0.0))))
            az = float(s.get("accel_z", s.get("az", s.get("z", 1.0))))
            if "seq" in s or "sequence" in s or "sequence_number" in s:
                seq = int(s.get("seq", s.get("sequence", s.get("sequence_number"))))
            elif isinstance(top_seq_nums, list) and idx < len(top_seq_nums):
                seq = int(top_seq_nums[idx])
            else:
                seq = idx
            ts = s.get("timestamp_ms", s.get("timestamp", s.get("ts")))
            if ts is None:
                ts = float(top_timestamps[idx]) if isinstance(top_timestamps, list) and idx < len(top_timestamps) else float(idx) * (1000.0 / max(sample_rate_hz, 1.0))
            else:
                ts = float(ts) if isinstance(ts, (int, float)) else float(idx) * (1000.0 / max(sample_rate_hz, 1.0))
            s_clip = bool(
                s.get("is_clipped", False)
                or s.get("clipped", False)
                or (isinstance(top_clipping_flags, list) and idx < len(top_clipping_flags) and bool(top_clipping_flags[idx]))
            )
        else:
            raise ValueError(f"Invalid sample format at index {idx}.")

        if max(abs(ax), abs(ay), abs(az)) >= clipping_threshold_g or s_clip:
            s_clip = True
            clipped_detected = True

        if seq in seen_seqs:
            duplicate_packets += 1
            continue
        seen_seqs.add(seq)

        normalized_samples.append({
            "seq": seq,
            "timestamp": ts,
            "accel_x": ax,
            "accel_y": ay,
            "accel_z": az,
            "is_clipped": s_clip,
            "unit": s_unit,
        })

    # Detect out-of-order packets prior to sorting
    prev_seq = None
    for item in normalized_samples:
        if prev_seq is not None and item["seq"] < prev_seq:
            reordered_packets += 1
        prev_seq = item["seq"]

    if reordered_packets > 0:
        normalized_samples.sort(key=lambda item: (item["seq"], item["timestamp"]))

    # Detect sequence gaps after deduplication and reordering
    sequence_gaps = 0
    missing_sequences: List[int] = []
    if len(normalized_samples) >= 2:
        for i in range(1, len(normalized_samples)):
            diff = normalized_samples[i]["seq"] - normalized_samples[i - 1]["seq"]
            if diff > 1:
                sequence_gaps += (diff - 1)
                if len(missing_sequences) < 20:
                    missing_sequences.extend(
                        range(normalized_samples[i - 1]["seq"] + 1, min(normalized_samples[i]["seq"], normalized_samples[i - 1]["seq"] + 5))
                    )

    missing_history = bool(payload.get("missing_history", False)) or (len(normalized_samples) < min_valid_samples)
    window_completed_at = str(payload.get("window_completed_at") or utc_now_iso())
    data_age_sec = parse_iso_utc_age_sec(window_completed_at)

    return {
        "event_id": event_id,
        "window_id": window_id,
        "session_id": session_id,
        "component_id": component_id,
        "sample_rate_hz": sample_rate_hz,
        "accel_range_g": accel_range_g,
        "unit": unit_norm,
        "sample_count": len(normalized_samples),
        "expected_samples": expected_samples,
        "samples": normalized_samples,
        "is_clipped": clipped_detected,
        "is_low_rate": is_low_rate,
        "missing_history": missing_history,
        "uncertain_id": uncertain_id,
        "sequence_gaps": sequence_gaps,
        "missing_sequences": missing_sequences,
        "duplicate_packets": duplicate_packets,
        "reordered_packets": reordered_packets,
        "window_completed_at": window_completed_at,
        "data_age_sec": data_age_sec,
        "data_source": str(payload.get("data_source", "HARDWARE_400HZ")),
    }
