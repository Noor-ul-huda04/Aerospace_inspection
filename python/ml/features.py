"""
Shared Feature Extraction for D2 Aerospace Component Handling Inspection
Single source of truth for extracting the 6 event-window features from 400 Hz raw 3-axis accelerometer data:
[peak_accel_g, rms_accel_g, jerk_estimate_g_s, pulse_duration_sec, peak_count, orientation_change_deg]
Used identically by training, Python inference runtime, and test suites.
"""

import math
from typing import Any, List, Dict, Tuple, Union

try:
    import numpy as np
except ImportError:
    np = None

FEATURE_NAMES = [
    "peak_accel_g",
    "rms_accel_g",
    "jerk_estimate_g_s",
    "pulse_duration_sec",
    "peak_count",
    "orientation_change_deg"
]

def extract_window_features(samples: Any, sample_rate_hz: float = 400.0) -> List[float]:
    """
    Extracts the 6 required features from a 400 Hz window (0.5s pre-trigger + 1.5s post-trigger = 2.0s).
    Accepts:
      - np.ndarray or list of lists [ax, ay, az]
      - List of dicts with keys 'accel_x', 'accel_y', 'accel_z' (or 'x', 'y', 'z')
    """
    if len(samples) == 0:
        raise ValueError("Cannot extract features from empty sample window")

    # If numpy is available, use vector arithmetic
    if np is not None:
        if isinstance(samples, list) and len(samples) > 0 and isinstance(samples[0], dict):
            ax = np.array([s.get('accel_x', s.get('x', 0.0)) for s in samples], dtype=float)
            ay = np.array([s.get('accel_y', s.get('y', 0.0)) for s in samples], dtype=float)
            az = np.array([s.get('accel_z', s.get('z', 1.0)) for s in samples], dtype=float)
            accel = np.column_stack([ax, ay, az])
        else:
            arr = np.asarray(samples, dtype=float)
            if arr.ndim > 1 and arr.shape[1] >= 4:
                accel = arr[:, 1:4]
            elif arr.ndim > 1:
                accel = arr[:, 0:3]
            else:
                accel = arr.reshape(-1, 3)

        N = len(accel)
        dt = 1.0 / sample_rate_hz
        mags = np.sqrt(np.sum(accel ** 2, axis=1))
        peak_accel_g = float(np.max(mags))
        rms_accel_g = float(np.sqrt(np.mean((mags - 1.0) ** 2)))
        jerk_estimate_g_s = float(np.max(np.abs(np.diff(mags)) / dt)) if N > 1 else 0.0
        pulse_duration_sec = float(np.sum(np.abs(mags - 1.0) > 0.6) * dt)
        peak_count = 0
        for i in range(1, N - 1):
            if mags[i] > 1.6 and mags[i] > mags[i - 1] and mags[i] >= mags[i + 1]:
                peak_count += 1
        pre_w = accel[:min(200, N)]
        post_w = accel[max(0, N - 200):]
        v1, v2 = np.mean(pre_w, axis=0), np.mean(post_w, axis=0)
        norm1, norm2 = np.linalg.norm(v1), np.linalg.norm(v2)
        if norm1 > 1e-4 and norm2 > 1e-4:
            cos_t = np.clip(np.dot(v1, v2) / (norm1 * norm2), -1.0, 1.0)
            orient_deg = float(np.degrees(np.arccos(cos_t)))
        else:
            orient_deg = 0.0
        return [
            float(round(peak_accel_g, 3)),
            float(round(rms_accel_g, 3)),
            float(round(jerk_estimate_g_s, 2)),
            float(round(pulse_duration_sec, 3)),
            int(peak_count),
            float(round(orient_deg, 1))
        ]

    # Pure Python fallback when numpy is not installed
    parsed_samples: List[Tuple[float, float, float]] = []
    if isinstance(samples, list) and len(samples) > 0 and isinstance(samples[0], dict):
        for s in samples:
            parsed_samples.append((
                float(s.get('accel_x', s.get('x', 0.0))),
                float(s.get('accel_y', s.get('y', 0.0))),
                float(s.get('accel_z', s.get('z', 1.0)))
            ))
    else:
        for row in samples:
            if len(row) >= 4:
                parsed_samples.append((float(row[1]), float(row[2]), float(row[3])))
            else:
                parsed_samples.append((float(row[0]), float(row[1]), float(row[2])))

    N = len(parsed_samples)
    dt = 1.0 / sample_rate_hz
    mags = [math.sqrt(x*x + y*y + z*z) for x, y, z in parsed_samples]
    peak_accel_g = max(mags) if mags else 0.0
    rms_accel_g = math.sqrt(sum((m - 1.0) ** 2 for m in mags) / N) if N > 0 else 0.0
    
    max_jerk = 0.0
    for i in range(1, N):
        j = abs(mags[i] - mags[i - 1]) / dt
        if j > max_jerk:
            max_jerk = j
    jerk_estimate_g_s = max_jerk

    active_count = sum(1 for m in mags if abs(m - 1.0) > 0.6)
    pulse_duration_sec = active_count * dt

    peak_count = 0
    for i in range(1, N - 1):
        if mags[i] > 1.6 and mags[i] > mags[i - 1] and mags[i] >= mags[i + 1]:
            peak_count += 1

    pre_n = min(200, N)
    post_n = min(200, N)
    pre_w = parsed_samples[:pre_n]
    post_w = parsed_samples[max(0, N - post_n):]

    v1_x = sum(p[0] for p in pre_w) / pre_n
    v1_y = sum(p[1] for p in pre_w) / pre_n
    v1_z = sum(p[2] for p in pre_w) / pre_n

    v2_x = sum(p[0] for p in post_w) / post_n
    v2_y = sum(p[1] for p in post_w) / post_n
    v2_z = sum(p[2] for p in post_w) / post_n

    norm1 = math.sqrt(v1_x*v1_x + v1_y*v1_y + v1_z*v1_z)
    norm2 = math.sqrt(v2_x*v2_x + v2_y*v2_y + v2_z*v2_z)

    if norm1 > 1e-4 and norm2 > 1e-4:
        dot = v1_x*v2_x + v1_y*v2_y + v1_z*v2_z
        cos_t = max(-1.0, min(1.0, dot / (norm1 * norm2)))
        orient_deg = math.degrees(math.acos(cos_t))
    else:
        orient_deg = 0.0

    return [
        float(round(peak_accel_g, 3)),
        float(round(rms_accel_g, 3)),
        float(round(jerk_estimate_g_s, 2)),
        float(round(pulse_duration_sec, 3)),
        int(peak_count),
        float(round(orient_deg, 1))
    ]
