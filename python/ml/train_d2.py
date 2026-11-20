"""
D2 Machine Learning Model Training & Honest Evaluation Script
- Marks synthetic training outputs explicitly as data_source="SYNTHETIC" (never claims
  synthetic accuracy as live hardware performance).
- Provides load_real_recordings() for CSV/JSON hardware run ingestion with mandatory
  provenance metadata (operator, orientation, session, hardware_revision, mounting, label_source).
- Splits 60/20/20 by whole session keeping the test set sealed, and evaluates GroupKFold by session.
- Evaluates against a real peak-g/jerk threshold baseline (never hardcoded 33%).
- Reports confusion matrix, unknown/review rate, recall for IMPACT+REPEATED_ROUGH_HANDLING,
  false inspection rate on NORMAL_HANDLING, counts, and Wilson 95% confidence intervals.
"""

import os
import sys
import csv
import json
import hashlib
import time
import math
import random
from typing import Any, Dict, List, Optional, Tuple

# Add workspace root to sys.path
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))))

try:
    import numpy as np
except ImportError:
    np = None

try:
    import sklearn
    from sklearn.ensemble import RandomForestClassifier
    from sklearn.model_selection import GroupKFold
    from sklearn.metrics import confusion_matrix, classification_report, accuracy_score
    import joblib
except ImportError:
    sklearn = None
    RandomForestClassifier = None
    GroupKFold = None
    confusion_matrix = None
    classification_report = None
    accuracy_score = None
    joblib = None

from python.ml.features import extract_window_features, FEATURE_NAMES

CLASSES = ["NORMAL_HANDLING", "IMPACT", "REPEATED_ROUGH_HANDLING"]
SAMPLE_RATE_HZ = 400.0
WINDOW_SAMPLES = 800  # 0.5 s pre-trigger + 1.5 s post-trigger = 2.0 s
REQUIRED_RECORDING_METADATA = (
    "operator",
    "orientation",
    "session",
    "hardware_revision",
    "mounting",
    "label_source",
)


def wilson_ci(successes: int, total: int, z: float = 1.96) -> Dict[str, Any]:
    """Computes Wilson score 95% confidence interval for binomial proportions."""
    if total <= 0:
        return {"count": 0, "total": 0, "rate": 0.0, "ci_95_low": 0.0, "ci_95_high": 0.0}
    p = successes / total
    denom = 1.0 + (z * z) / total
    center = (p + (z * z) / (2.0 * total)) / denom
    half_width = (z * math.sqrt((p * (1.0 - p) + (z * z) / (4.0 * total)) / total)) / denom
    return {
        "count": int(successes),
        "total": int(total),
        "rate": round(p, 6),
        "ci_95_low": round(max(0.0, center - half_width), 6),
        "ci_95_high": round(min(1.0, center + half_width), 6),
    }


def simulate_raw_window(
    cls_label: str,
    op_scale: float = 1.0,
    mount_pitch_deg: float = 0.0,
    mount_roll_deg: float = 0.0,
    noise_std: float = 0.015,
):
    """
    Simulates raw 3-axis accelerometer window (800 samples @ 400 Hz) with synthetic physics.
    Works with either NumPy or pure standard library Python.
    """
    dt = 1.0 / SAMPLE_RATE_HZ
    pitch_rad = math.radians(mount_pitch_deg)
    roll_rad = math.radians(mount_roll_deg)
    gx = math.sin(pitch_rad)
    gy = math.sin(roll_rad) * math.cos(pitch_rad)
    gz = math.cos(roll_rad) * math.cos(pitch_rad)
    trigger_idx = 200  # t = 0.5 s

    if np is not None:
        t = np.linspace(0, 2.0, WINDOW_SAMPLES, endpoint=False)
        raw = np.zeros((WINDOW_SAMPLES, 3))
        raw[:, 0] = gx
        raw[:, 1] = gy
        raw[:, 2] = gz
        raw += np.random.normal(0, noise_std, (WINDOW_SAMPLES, 3))

        if cls_label == "NORMAL_HANDLING":
            sway_freq = np.random.uniform(0.8, 1.8)
            sway_amp = np.random.uniform(0.08, 0.28) * op_scale
            raw[:, 0] += sway_amp * np.sin(2 * np.pi * sway_freq * t)
            raw[:, 1] += (sway_amp * 0.7) * np.cos(2 * np.pi * sway_freq * t)
            if np.random.rand() > 0.4:
                rot_start = trigger_idx
                rot_len = int(np.random.uniform(150, 400))
                rot_end = min(WINDOW_SAMPLES, rot_start + rot_len)
                delta_angle = np.random.uniform(10.0, 45.0)
                trans = np.linspace(0, np.radians(delta_angle), rot_end - rot_start)
                raw[rot_start:rot_end, 0] += np.sin(trans) * 0.5
                raw[rot_end:, 0] += np.sin(trans[-1]) * 0.5
        elif cls_label == "IMPACT":
            shock_peak = np.random.uniform(2.1, 5.2) * op_scale
            shock_freq = np.random.uniform(25.0, 50.0)
            decay = np.random.uniform(15.0, 35.0)
            if np.random.rand() > 0.75:
                shock_peak = np.random.uniform(1.8, 2.5) * op_scale
            post_t = t[trigger_idx:] - t[trigger_idx]
            pulse = shock_peak * np.exp(-decay * post_t) * np.sin(2 * np.pi * shock_freq * post_t)
            raw[trigger_idx:, 2] += pulse
            raw[trigger_idx:, 0] += pulse * np.random.uniform(-0.3, 0.3)
            raw[trigger_idx:, 1] += pulse * np.random.uniform(-0.3, 0.3)
        elif cls_label == "REPEATED_ROUGH_HANDLING":
            num_peaks = np.random.randint(3, 7)
            peak_times = np.sort(np.random.uniform(0.55, 1.85, num_peaks))
            for pt in peak_times:
                idx = int(pt * SAMPLE_RATE_HZ)
                if idx < WINDOW_SAMPLES:
                    p_peak = np.random.uniform(1.5, 3.4) * op_scale
                    p_freq = np.random.uniform(18.0, 40.0)
                    p_decay = np.random.uniform(15.0, 30.0)
                    sub_t = t[idx:] - t[idx]
                    p_pulse = p_peak * np.exp(-p_decay * sub_t) * np.sin(2 * np.pi * p_freq * sub_t)
                    raw[idx:, 2] += p_pulse * 0.8
                    raw[idx:, 0] += p_pulse * np.random.uniform(-0.4, 0.4)
                    raw[idx:, 1] += p_pulse * np.random.uniform(-0.4, 0.4)
        return raw

    rows = []
    sway_freq = random.uniform(0.8, 1.8)
    sway_amp = random.uniform(0.08, 0.28) * op_scale
    shock_peak = random.uniform(2.4, 4.8) * op_scale
    decay = random.uniform(18.0, 30.0)
    for i in range(WINDOW_SAMPLES):
        cur_t = i * dt
        rx = gx + random.gauss(0, noise_std)
        ry = gy + random.gauss(0, noise_std)
        rz = gz + random.gauss(0, noise_std)
        if cls_label == "NORMAL_HANDLING":
            rx += sway_amp * math.sin(2 * math.pi * sway_freq * cur_t)
            ry += (sway_amp * 0.7) * math.cos(2 * math.pi * sway_freq * cur_t)
            if trigger_idx <= i < trigger_idx + 250:
                ang = math.radians(35.0 * ((i - trigger_idx) / 250.0))
                rx += math.sin(ang) * 0.5
            elif i >= trigger_idx + 250:
                rx += math.sin(math.radians(35.0)) * 0.5
        elif cls_label == "IMPACT":
            if i >= trigger_idx:
                post_t = (i - trigger_idx) * dt
                pulse = shock_peak * math.exp(-decay * post_t) * math.sin(2 * math.pi * 35.0 * post_t)
                rz += pulse
                rx += pulse * 0.15
                ry += pulse * 0.1
        elif cls_label == "REPEATED_ROUGH_HANDLING":
            for offset_p in [200, 350, 520, 680]:
                if i >= offset_p:
                    pt = (i - offset_p) * dt
                    p = (shock_peak * 0.7) * math.exp(-decay * pt) * math.sin(2 * math.pi * 28.0 * pt)
                    rz += p * 0.8
                    rx += p * 0.25
        rows.append([rx, ry, rz])
    return rows


def load_real_recordings(file_paths: List[str]) -> Tuple[List[List[float]], List[str], List[str], List[Dict[str, Any]]]:
    """
    Loads real hardware run recordings from CSV or JSON files.
    Each recording/run must carry: operator, orientation, session,
    hardware_revision, mounting, label_source, plus label and 400 Hz samples.
    """
    X: List[List[float]] = []
    y: List[str] = []
    groups: List[str] = []
    metadata_records: List[Dict[str, Any]] = []

    for path in file_paths:
        ext = os.path.splitext(path)[1].lower()
        if ext == ".json":
            with open(path, "r", encoding="utf-8") as f:
                data = json.load(f)
            runs = data if isinstance(data, list) else [data]
            for run in runs:
                missing = [k for k in REQUIRED_RECORDING_METADATA if not str(run.get(k, "")).strip()]
                if missing:
                    raise ValueError(f"Recording in {path} missing required metadata fields: {missing}")
                label = str(run.get("label", "")).strip()
                if label not in CLASSES:
                    raise ValueError(f"Invalid label '{label}' in {path}; expected one of {CLASSES}")
                samples = run.get("samples", [])
                if len(samples) < 100:
                    raise ValueError(f"Recording in {path} has insufficient samples ({len(samples)} < 100)")
                sr = float(run.get("sample_rate_hz", SAMPLE_RATE_HZ))
                feats = extract_window_features(samples, sample_rate_hz=sr)
                X.append(feats)
                y.append(label)
                groups.append(str(run["session"]))
                metadata_records.append({k: run[k] for k in REQUIRED_RECORDING_METADATA})
        elif ext == ".csv":
            with open(path, "r", encoding="utf-8", newline="") as f:
                reader = csv.DictReader(f)
                rows = list(reader)
            if not rows:
                raise ValueError(f"CSV recording {path} is empty.")
            first = rows[0]
            missing = [k for k in REQUIRED_RECORDING_METADATA if not str(first.get(k, "")).strip()]
            if missing:
                raise ValueError(f"CSV recording {path} missing required metadata columns: {missing}")
            label = str(first.get("label", "")).strip()
            if label not in CLASSES:
                raise ValueError(f"Invalid label '{label}' in {path}; expected one of {CLASSES}")
            samples = [
                {
                    "accel_x": float(r.get("accel_x", r.get("x", 0.0))),
                    "accel_y": float(r.get("accel_y", r.get("y", 0.0))),
                    "accel_z": float(r.get("accel_z", r.get("z", 1.0))),
                }
                for r in rows
            ]
            if len(samples) < 100:
                raise ValueError(f"CSV recording {path} has insufficient samples ({len(samples)} < 100)")
            sr = float(first.get("sample_rate_hz", SAMPLE_RATE_HZ))
            feats = extract_window_features(samples, sample_rate_hz=sr)
            X.append(feats)
            y.append(label)
            groups.append(str(first["session"]))
            metadata_records.append({k: first[k] for k in REQUIRED_RECORDING_METADATA})
        else:
            raise ValueError(f"Unsupported recording file extension '{ext}'; expected .csv or .json")

    return X, y, groups, metadata_records


def peak_jerk_baseline_predict(feature_rows: List[List[float]], peak_threshold_g: float = 2.5, jerk_threshold_gs: float = 12.0) -> List[str]:
    """Peak-g / jerk deterministic threshold baseline classifier."""
    preds: List[str] = []
    for row in feature_rows:
        peak, rms, jerk, dur, peaks, orient = row[:6]
        if peaks >= 3 and (peak >= 1.6 or rms >= 0.85):
            preds.append("REPEATED_ROUGH_HANDLING")
        elif peak >= peak_threshold_g or jerk >= jerk_threshold_gs:
            preds.append("IMPACT")
        else:
            preds.append("NORMAL_HANDLING")
    return preds


def generate_session_dataset(num_sessions=25, seq_per_class=20, noise_std=0.035, mounting_offset=0.0):
    X = []
    y = []
    groups = []

    for sess in range(num_sessions):
        op_scale = float(np.random.normal(1.0, 0.12)) if np is not None else random.gauss(1.0, 0.12)
        base_pitch = random.uniform(-15.0, 15.0) + mounting_offset
        base_roll = random.uniform(-15.0, 15.0) + mounting_offset

        for cls_label in CLASSES:
            for _ in range(seq_per_class):
                raw_window = simulate_raw_window(cls_label, op_scale, base_pitch, base_roll, noise_std)
                features = extract_window_features(raw_window, SAMPLE_RATE_HZ)
                X.append(features)
                y.append(cls_label)
                groups.append(f"session_{sess + 1}")

    if np is not None:
        return np.array(X), np.array(y), np.array(groups)
    return X, y, groups


def split_sessions_60_20_20(groups_all, seed: int = 42):
    """Splits whole sessions cleanly into 60% train, 20% val, 20% sealed test."""
    seen = []
    for g in groups_all:
        gs = str(g)
        if gs not in seen:
            seen.append(gs)
    rng = random.Random(seed)
    rng.shuffle(seen)
    n_total = len(seen)
    n_train = max(1, int(n_total * 0.60))
    n_val = max(1, int(n_total * 0.20))
    train_sessions = set(seen[:n_train])
    val_sessions = set(seen[n_train:n_train + n_val])
    test_sessions = set(seen[n_train + n_val:])
    return train_sessions, val_sessions, test_sessions


def train_and_evaluate(real_recording_paths: Optional[List[str]] = None):
    if sklearn is None or joblib is None or np is None:
        raise RuntimeError("scikit-learn, joblib, and numpy<2.0 are required to run train_d2.py")

    if real_recording_paths:
        data_source = "REAL_HARDWARE"
        X_list, y_list, g_list, _ = load_real_recordings(real_recording_paths)
        X_all, y_all, groups_all = np.array(X_list), np.array(y_list), np.array(g_list)
    else:
        data_source = "SYNTHETIC"
        np.random.seed(42)
        random.seed(42)
        X_all, y_all, groups_all = generate_session_dataset(num_sessions=25, seq_per_class=20, noise_std=0.035)

    train_sessions, val_sessions, test_sessions = split_sessions_60_20_20(groups_all, seed=42)
    train_mask = np.isin(groups_all, list(train_sessions))
    val_mask = np.isin(groups_all, list(val_sessions))
    test_mask = np.isin(groups_all, list(test_sessions))
    trainval_mask = train_mask | val_mask

    X_train, y_train = X_all[train_mask], y_all[train_mask]
    X_test, y_test = X_all[test_mask], y_all[test_mask]

    # GroupKFold cross-validation by session on train+val (test set stays sealed)
    unique_tv_sessions = np.unique(groups_all[trainval_mask])
    n_splits = min(5, len(unique_tv_sessions))
    gkf_scores = []
    if n_splits >= 2:
        gkf = GroupKFold(n_splits=n_splits)
        for tr_idx, va_idx in gkf.split(X_all[trainval_mask], y_all[trainval_mask], groups_all[trainval_mask]):
            fold_model = RandomForestClassifier(n_estimators=120, max_depth=9, random_state=42)
            fold_model.fit(X_all[trainval_mask][tr_idx], y_all[trainval_mask][tr_idx])
            gkf_scores.append(float(accuracy_score(y_all[trainval_mask][va_idx], fold_model.predict(X_all[trainval_mask][va_idx]))))

    model = RandomForestClassifier(n_estimators=120, max_depth=9, random_state=42)
    model.fit(X_train, y_train)

    latencies = []
    test_sample = X_test[0:1]
    for _ in range(1000):
        t0 = time.perf_counter()
        _ = model.predict_proba(test_sample)
        latencies.append((time.perf_counter() - t0) * 1000.0)
    avg_latency_ms = float(np.mean(latencies))

    y_test_pred = model.predict(X_test)
    y_test_proba = model.predict_proba(X_test)
    n_test = int(len(y_test))
    n_correct = int(np.sum(y_test_pred == y_test))
    cm_test = confusion_matrix(y_test, y_test_pred, labels=CLASSES)

    anomaly_mask = (y_test == "IMPACT") | (y_test == "REPEATED_ROUGH_HANDLING")
    n_anom = int(np.sum(anomaly_mask))
    n_anom_recalled = int(np.sum(((y_test_pred == "IMPACT") | (y_test_pred == "REPEATED_ROUGH_HANDLING")) & anomaly_mask))

    normal_mask = y_test == "NORMAL_HANDLING"
    n_norm = int(np.sum(normal_mask))
    n_false_insp = int(np.sum((y_test_pred != "NORMAL_HANDLING") & normal_mask))

    unknown_count = 0
    for pred_cls, proba_vec in zip(y_test_pred, y_test_proba):
        max_p = float(np.max(proba_vec))
        if pred_cls == "NORMAL_HANDLING" and max_p < 0.90:
            unknown_count += 1
        elif pred_cls in ("IMPACT", "REPEATED_ROUGH_HANDLING") and max_p < 0.80:
            unknown_count += 1

    base_preds = peak_jerk_baseline_predict(X_test.tolist())
    n_base_correct = int(sum(1 for a, b in zip(base_preds, y_test) if a == b))

    X_test_noise, y_test_noise, _ = generate_session_dataset(num_sessions=5, seq_per_class=20, noise_std=0.08)
    acc_noise_test = float(accuracy_score(y_test_noise, model.predict(X_test_noise)))
    X_test_mount, y_test_mount, _ = generate_session_dataset(num_sessions=5, seq_per_class=20, noise_std=0.035, mounting_offset=45.0)
    acc_mount_test = float(accuracy_score(y_test_mount, model.predict(X_test_mount)))

    os.makedirs("python/ml/artifacts", exist_ok=True)
    os.makedirs("config", exist_ok=True)
    model_path = "python/ml/artifacts/d2_model_bundle.joblib"
    bundle = {
        "model": model,
        "feature_names": FEATURE_NAMES,
        "classes": list(model.classes_),
        "version": "d2_rf_v2.0.0",
        "data_source": data_source,
        "sklearn_version": sklearn.__version__,
        "numpy_version": np.__version__,
        "sample_rate_hz": SAMPLE_RATE_HZ,
        "window_samples": WINDOW_SAMPLES,
        "uncalibrated": True,
    }
    joblib.dump(bundle, model_path)

    sha256_hash = hashlib.sha256()
    with open(model_path, "rb") as f:
        for byte_block in iter(lambda: f.read(4048), b""):
            sha256_hash.update(byte_block)
    model_hash = sha256_hash.hexdigest()

    model_meta = {
        "model_version": "d2_rf_v2.0.0",
        "sha256": model_hash,
        "sklearn_version": sklearn.__version__,
        "numpy_version": np.__version__,
        "data_source": data_source,
        "uncalibrated": True,
        "classes": list(model.classes_),
        "feature_names": FEATURE_NAMES,
        "sample_rate_hz": SAMPLE_RATE_HZ,
        "window_samples": WINDOW_SAMPLES,
        "accel_range_g": 16.0,
        "unit": "g",
    }
    with open("python/ml/artifacts/model_meta.json", "w", encoding="utf-8") as f:
        json.dump(model_meta, f, indent=2)

    test_ci = wilson_ci(n_correct, n_test)
    baseline_ci = wilson_ci(n_base_correct, n_test)
    recall_ci = wilson_ci(n_anom_recalled, n_anom)
    false_insp_ci = wilson_ci(n_false_insp, n_norm)
    unknown_ci = wilson_ci(unknown_count, n_test)

    evaluation_report = {
        "model_version": "d2_rf_v2.0.0",
        "data_source": data_source,
        "recommended_automation_mode": "LEARNED_ML" if test_ci["rate"] > baseline_ci["rate"] else "BASELINE_RULES",
        "disclaimer": "Demonstration design, not a certified aerospace inspection or safety system.",
        "evaluation_note": "Synthetic 400 Hz simulated session evaluation; not live hardware performance." if data_source == "SYNTHETIC" else "Recorded hardware run evaluation.",
        "sklearn_version": sklearn.__version__,
        "numpy_version": np.__version__,
        "group_kfold_mean_accuracy": round(float(np.mean(gkf_scores)), 6) if gkf_scores else None,
        "test_accuracy": test_ci["rate"],
        "baseline_accuracy": baseline_ci["rate"],
        "baseline_method": "peak_g_and_jerk_threshold_rule",
        "detection_rate_anomaly": recall_ci["rate"],
        "false_inspection_rate_normal": false_insp_ci["rate"],
        "unknown_review_rate": unknown_ci["rate"],
        "confidence_intervals": {
            "test_accuracy": test_ci,
            "baseline_accuracy": baseline_ci,
            "recall_impact_and_rough": recall_ci,
            "false_inspection_rate_normal": false_insp_ci,
            "unknown_review_rate": unknown_ci,
        },
        "second_test_high_noise_accuracy": acc_noise_test,
        "third_test_changed_mounting_accuracy": acc_mount_test,
        "latency_ms_avg": avg_latency_ms,
        "classes": CLASSES,
        "confusion_matrix": cm_test.tolist(),
        "classification_report": classification_report(y_test, y_test_pred, output_dict=True),
    }
    with open("config/evaluation_report.json", "w", encoding="utf-8") as f:
        json.dump(evaluation_report, f, indent=2)

    model_card = f"""# Model Card: D2 Aerospace Component Handling Inspection Classifier

## Model Overview
- **Model Name:** D2 Random Forest Handling Classifier
- **Version:** d2_rf_v2.0.0
- **Data Source:** `{data_source}`
- **scikit-learn Version:** {sklearn.__version__}
- **NumPy Version:** {np.__version__}
- **Architecture:** RandomForestClassifier (120 estimators, max_depth 9)
- **Task:** 3-class classification of D2 dummy aerospace case handling windows:
  1. `NORMAL_HANDLING` (routine carry and controlled rotation)
  2. `IMPACT` (controlled jolt on padded surface)
  3. `REPEATED_ROUGH_HANDLING` (repeated jolts, bumps, rattling)

## Honest Scope & Simulation Notice
- **Disclaimer:** Demonstration design, not a certified aerospace inspection or safety system.
- **Recommended Automation Mode:** `{"LEARNED_ML" if test_ci["rate"] > baseline_ci["rate"] else "BASELINE_RULES"}` (if learned model accuracy does not beat the peak-g/jerk baseline, automation remains in clearly labeled `BASELINE_RULES`).
- Acceleration indicates `"Unusual handling detected — inspection required."`, never proof of structural damage or airworthiness.
- Metrics below were measured on `data_source="{data_source}"` (not hardware field performance; hardware padded-jolt validation is still required).

## Synthetic Session Evaluation (60/20/20 Sealed Session Split, GroupKFold CV)
- **Primary Sealed Test Accuracy:** {test_ci['rate']*100:.2f}% ({test_ci['count']}/{test_ci['total']}, 95% CI [{test_ci['ci_95_low']*100:.2f}%, {test_ci['ci_95_high']*100:.2f}%])
- **Peak-g / Jerk Threshold Baseline Accuracy:** {baseline_ci['rate']*100:.2f}% ({baseline_ci['count']}/{baseline_ci['total']}, 95% CI [{baseline_ci['ci_95_low']*100:.2f}%, {baseline_ci['ci_95_high']*100:.2f}%])
- **Recall (IMPACT + REPEATED_ROUGH_HANDLING, target >= 95%):** {recall_ci['rate']*100:.2f}% ({recall_ci['count']}/{recall_ci['total']}, 95% CI [{recall_ci['ci_95_low']*100:.2f}%, {recall_ci['ci_95_high']*100:.2f}%])
- **False Inspection Rate on NORMAL_HANDLING (target <= 5%):** {false_insp_ci['rate']*100:.2f}% ({false_insp_ci['count']}/{false_insp_ci['total']}, 95% CI [{false_insp_ci['ci_95_low']*100:.2f}%, {false_insp_ci['ci_95_high']*100:.2f}%])
- **Unknown / Review Required Rate:** {unknown_ci['rate']*100:.2f}% ({unknown_ci['count']}/{unknown_ci['total']})
- **Changed Mounting (45 deg) Accuracy:** {acc_mount_test*100:.2f}%
- **High Noise Test Accuracy:** {acc_noise_test*100:.2f}%
- **Average Inference Latency:** {avg_latency_ms:.3f} ms
- **Scores:** Uncalibrated probabilities from Random Forest ensemble.
"""
    with open("config/model_card.md", "w", encoding="utf-8") as f:
        f.write(model_card)


if __name__ == "__main__":
    train_and_evaluate()
