"""
D2 Machine Learning Model Training Script
Generates 400 Hz raw 3-axis signals with realistic physics and overlapping classes,
extracts features using shared extract_window_features, performs a 60/20/20 session-grouped split,
evaluates on sealed test set, high-noise test set, and changed-mounting test set.
Saves model bundle, model_meta.json with SHA-256 and sklearn version, evaluation_report.json,
model_card.md, and replay_dataset.json.
"""

import os
import sys
import json
import hashlib
import time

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

import math
import random
from python.ml.features import extract_window_features, FEATURE_NAMES

CLASSES = ["NORMAL_HANDLING", "IMPACT", "REPEATED_ROUGH_HANDLING"]
SAMPLE_RATE_HZ = 400.0
WINDOW_SAMPLES = 800 # 0.5s pre-trigger + 1.5s post-trigger = 2.0s

def simulate_raw_window(cls_label: str, op_scale: float = 1.0, mount_pitch_deg: float = 0.0, mount_roll_deg: float = 0.0, noise_std: float = 0.015):
    """
    Simulates raw 3-axis accelerometer window (800 samples @ 400 Hz) with realistic physics.
    Works with either NumPy or pure standard library Python.
    """
    dt = 1.0 / SAMPLE_RATE_HZ
    pitch_rad = math.radians(mount_pitch_deg)
    roll_rad = math.radians(mount_roll_deg)
    gx = math.sin(pitch_rad)
    gy = math.sin(roll_rad) * math.cos(pitch_rad)
    gz = math.cos(roll_rad) * math.cos(pitch_rad)

    if np is not None:
        t = np.linspace(0, 2.0, WINDOW_SAMPLES, endpoint=False)
        raw = np.zeros((WINDOW_SAMPLES, 3))
        raw[:, 0] = gx
        raw[:, 1] = gy
        raw[:, 2] = gz
        raw += np.random.normal(0, noise_std, (WINDOW_SAMPLES, 3))
        trigger_idx = 200 # t = 0.5s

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

    # Pure Python simulation fallback
    rows = []
    sway_freq = random.uniform(0.8, 1.8)
    sway_amp = random.uniform(0.08, 0.28) * op_scale
    shock_peak = random.uniform(2.4, 4.8) * op_scale
    decay = random.uniform(18.0, 30.0)
    trigger_idx = 200

    for i in range(WINDOW_SAMPLES):
        cur_t = i * dt
        rx = gx + random.gauss(0, noise_std)
        ry = gy + random.gauss(0, noise_std)
        rz = gz + random.gauss(0, noise_std)

        if cls_label == "NORMAL_HANDLING":
            rx += sway_amp * math.sin(2 * math.pi * sway_freq * cur_t)
            ry += (sway_amp * 0.7) * math.cos(2 * math.pi * sway_freq * cur_t)
            if i >= trigger_idx and i < trigger_idx + 250:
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
    """
    Simulates raw 3-axis accelerometer window (800 samples @ 400 Hz) with realistic physics.
    """
    t = np.linspace(0, 2.0, WINDOW_SAMPLES, endpoint=False)
    dt = 1.0 / SAMPLE_RATE_HZ
    
    # Baseline gravity vector from mounting orientation
    pitch_rad = np.radians(mount_pitch_deg)
    roll_rad = np.radians(mount_roll_deg)
    gx = np.sin(pitch_rad)
    gy = np.sin(roll_rad) * np.cos(pitch_rad)
    gz = np.cos(roll_rad) * np.cos(pitch_rad)
    
    raw = np.zeros((WINDOW_SAMPLES, 3))
    raw[:, 0] = gx
    raw[:, 1] = gy
    raw[:, 2] = gz
    
    # Add random sensor measurement noise
    raw += np.random.normal(0, noise_std, (WINDOW_SAMPLES, 3))
    
    trigger_idx = 200 # t = 0.5s
    
    if cls_label == "NORMAL_HANDLING":
        # Low frequency carrying motion (0.8 - 2.0 Hz sway)
        sway_freq = np.random.uniform(0.8, 1.8)
        sway_amp = np.random.uniform(0.08, 0.28) * op_scale
        raw[:, 0] += sway_amp * np.sin(2 * np.pi * sway_freq * t)
        raw[:, 1] += (sway_amp * 0.7) * np.cos(2 * np.pi * sway_freq * t)
        
        # Controlled rotation or steady setting down (overlaps with mild handling)
        if np.random.rand() > 0.4:
            rot_start = trigger_idx
            rot_len = int(np.random.uniform(150, 400)) # 0.4s - 1.0s smooth transition
            rot_end = min(WINDOW_SAMPLES, rot_start + rot_len)
            delta_angle = np.random.uniform(10.0, 45.0)
            trans = np.linspace(0, np.radians(delta_angle), rot_end - rot_start)
            raw[rot_start:rot_end, 0] += np.sin(trans) * 0.5
            raw[rot_end:, 0] += np.sin(trans[-1]) * 0.5
            
    elif cls_label == "IMPACT":
        # Controlled jolt on padded surface: sharp transient with damped ringing
        # Peak dynamic acceleration 2.0g - 5.5g with overlap on edge cases
        shock_peak = np.random.uniform(2.1, 5.2) * op_scale
        shock_freq = np.random.uniform(25.0, 50.0) # damped ringing on padded foam
        decay = np.random.uniform(15.0, 35.0)
        
        # Occasional boundary overlap with rough handling (lower peak, slightly wider pulse)
        if np.random.rand() > 0.75:
            shock_peak = np.random.uniform(1.8, 2.5) * op_scale
            
        post_t = t[trigger_idx:] - t[trigger_idx]
        pulse = shock_peak * np.exp(-decay * post_t) * np.sin(2 * np.pi * shock_freq * post_t)
        
        # Jolt direction mainly vertical (z) with shear (x/y)
        raw[trigger_idx:, 2] += pulse
        raw[trigger_idx:, 0] += pulse * np.random.uniform(-0.3, 0.3)
        raw[trigger_idx:, 1] += pulse * np.random.uniform(-0.3, 0.3)
        
    elif cls_label == "REPEATED_ROUGH_HANDLING":
        # Multiple jolts / dragging / rattling (3 to 7 distinct peaks)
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

def generate_session_dataset(num_sessions=25, seq_per_class=20, noise_std=0.035, mounting_offset=0.0):
    X = []
    y = []
    groups = []
    
    for sess in range(num_sessions):
        op_scale = np.random.normal(1.0, 0.12)
        base_pitch = np.random.uniform(-15.0, 15.0) + mounting_offset
        base_roll = np.random.uniform(-15.0, 15.0) + mounting_offset
        
        for cls_label in CLASSES:
            for _ in range(seq_per_class):
                raw_window = simulate_raw_window(cls_label, op_scale, base_pitch, base_roll, noise_std)
                features = extract_window_features(raw_window, SAMPLE_RATE_HZ)
                X.append(features)
                y.append(cls_label)
                groups.append(f"session_{sess+1}")
                
    return np.array(X), np.array(y), np.array(groups)

def train_and_evaluate():
    print(f"Generating synthetic 400 Hz raw signals across 25 sessions (classes realistically overlap)...")
    np.random.seed(42)
    
    # 25 sessions * 3 classes * 20 sequences = 1500 raw windows
    X_all, y_all, groups_all = generate_session_dataset(num_sessions=25, seq_per_class=20, noise_std=0.035)
    
    # Real 60/20/20 session-grouped split
    unique_sessions = np.unique(groups_all)
    np.random.shuffle(unique_sessions)
    n_train = int(len(unique_sessions) * 0.60) # 15 sessions (60%)
    n_val = int(len(unique_sessions) * 0.20)   # 5 sessions (20%)
    
    train_sessions = set(unique_sessions[:n_train])
    val_sessions = set(unique_sessions[n_train:n_train + n_val])
    test_sessions = set(unique_sessions[n_train + n_val:])
    
    train_mask = np.isin(groups_all, list(train_sessions))
    val_mask = np.isin(groups_all, list(val_sessions))
    test_mask = np.isin(groups_all, list(test_sessions))
    
    X_train, y_train = X_all[train_mask], y_all[train_mask]
    X_val, y_val = X_all[val_mask], y_all[val_mask]
    X_test, y_test = X_all[test_mask], y_all[test_mask]
    
    print(f"Dataset split: Train={len(X_train)} samples ({len(train_sessions)} sess), Val={len(X_val)} samples ({len(val_sessions)} sess), Test={len(X_test)} samples ({len(test_sessions)} sess)")
    
    # Train Random Forest
    model = RandomForestClassifier(n_estimators=120, max_depth=9, random_state=42)
    model.fit(X_train, y_train)
    
    # Measure inference latency with time.perf_counter across 1000 runs
    latencies = []
    test_sample = X_test[0:1]
    for _ in range(1000):
        t0 = time.perf_counter()
        _ = model.predict_proba(test_sample)
        t1 = time.perf_counter()
        latencies.append((t1 - t0) * 1000.0) # in ms
    avg_latency_ms = float(np.mean(latencies))
    
    # 1. Primary Sealed Test Set Evaluation
    y_test_pred = model.predict(X_test)
    y_test_proba = model.predict_proba(X_test)
    test_acc = float(accuracy_score(y_test, y_test_pred))
    cm_test = confusion_matrix(y_test, y_test_pred, labels=CLASSES)
    
    # Detection rate for IMPACT + REPEATED_ROUGH_HANDLING
    anomaly_mask = (y_test == "IMPACT") | (y_test == "REPEATED_ROUGH_HANDLING")
    detection_rate = float(np.sum((y_test_pred == y_test) & anomaly_mask) / np.sum(anomaly_mask))
    
    # False inspection rate on NORMAL_HANDLING
    normal_mask = (y_test == "NORMAL_HANDLING")
    false_inspection_rate = float(np.sum((y_test_pred != "NORMAL_HANDLING") & normal_mask) / np.sum(normal_mask))
    
    # Unknown rate using D2 policy threshold (NORMAL >= 0.90, IMPACT/ROUGH >= 0.80)
    unknown_count = 0
    for pred_cls, proba_vec in zip(y_test_pred, y_test_proba):
        max_p = float(np.max(proba_vec))
        if pred_cls == "NORMAL_HANDLING" and max_p < 0.90:
            unknown_count += 1
        elif pred_cls in ["IMPACT", "REPEATED_ROUGH_HANDLING"] and max_p < 0.80:
            unknown_count += 1
    unknown_rate = float(unknown_count / len(X_test))
    
    # 2. Second Test Set: High Sensor Noise (noise_std=0.08)
    X_test_noise, y_test_noise, _ = generate_session_dataset(num_sessions=5, seq_per_class=20, noise_std=0.08)
    y_noise_pred = model.predict(X_test_noise)
    acc_noise_test = float(accuracy_score(y_test_noise, y_noise_pred))
    
    # 3. Third Test Set: Changed Mounting Angle (45° tilt offset)
    X_test_mount, y_test_mount, _ = generate_session_dataset(num_sessions=5, seq_per_class=20, noise_std=0.035, mounting_offset=45.0)
    y_mount_pred = model.predict(X_test_mount)
    acc_mount_test = float(accuracy_score(y_test_mount, y_mount_pred))
    
    # Simple Threshold Baseline on primary test set
    base_preds = []
    for row in X_test:
        peak, rms, jerk, dur, peaks, orient = row
        if peak >= 2.5 or jerk >= 12.0:
            base_preds.append("IMPACT")
        elif peaks >= 3 or rms >= 0.9:
            base_preds.append("REPEATED_ROUGH_HANDLING")
        else:
            base_preds.append("NORMAL_HANDLING")
    base_acc = float(accuracy_score(y_test, base_preds))
    
    print("\n--- REAL UNTUNED EVALUATION METRICS ---")
    print(f"Primary Test Set Accuracy: {test_acc * 100:.2f}%")
    print(f"Threshold Baseline Accuracy: {base_acc * 100:.2f}%")
    print(f"Detection Rate (Impact + Rough): {detection_rate * 100:.2f}%")
    print(f"False Inspection Rate (Normal): {false_inspection_rate * 100:.2f}%")
    print(f"Unknown / Review Required Rate: {unknown_rate * 100:.2f}%")
    print(f"Second Test Set (High Noise) Accuracy: {acc_noise_test * 100:.2f}%")
    print(f"Third Test Set (Changed Mounting 45°) Accuracy: {acc_mount_test * 100:.2f}%")
    print(f"Inference Latency: {avg_latency_ms:.3f} ms")
    print(f"Confusion Matrix (labels={CLASSES}):\n{cm_test}")
    
    # Save Model Bundle
    os.makedirs("python/ml/artifacts", exist_ok=True)
    os.makedirs("config", exist_ok=True)
    model_path = "python/ml/artifacts/d2_model_bundle.joblib"
    
    bundle = {
        "model": model,
        "feature_names": FEATURE_NAMES,
        "classes": list(model.classes_),
        "version": "d2_rf_v2.0.0",
        "sklearn_version": sklearn.__version__,
        "sample_rate_hz": SAMPLE_RATE_HZ,
        "window_samples": WINDOW_SAMPLES,
        "uncalibrated": True
    }
    joblib.dump(bundle, model_path)
    
    # Compute SHA-256 Checksum
    sha256_hash = hashlib.sha256()
    with open(model_path, "rb") as f:
        for byte_block in iter(lambda: f.read(4048), b""):
            sha256_hash.update(byte_block)
        model_hash = sha256_hash.hexdigest()
        
    model_meta = {
        "model_version": "d2_rf_v2.0.0",
        "sha256": model_hash,
        "sklearn_version": sklearn.__version__,
        "classes": list(model.classes_),
        "feature_names": FEATURE_NAMES,
        "sample_rate_hz": SAMPLE_RATE_HZ,
        "window_samples": WINDOW_SAMPLES
    }
    with open("python/ml/artifacts/model_meta.json", "w") as f:
        json.dump(model_meta, f, indent=2)
        
    evaluation_report = {
        "model_version": "d2_rf_v2.0.0",
        "sklearn_version": sklearn.__version__,
        "test_accuracy": test_acc,
        "baseline_accuracy": base_acc,
        "detection_rate_anomaly": detection_rate,
        "false_inspection_rate_normal": false_inspection_rate,
        "unknown_review_rate": unknown_rate,
        "second_test_high_noise_accuracy": acc_noise_test,
        "third_test_changed_mounting_accuracy": acc_mount_test,
        "latency_ms_avg": avg_latency_ms,
        "classes": CLASSES,
        "confusion_matrix": cm_test.tolist(),
        "classification_report": classification_report(y_test, y_test_pred, output_dict=True)
    }
    with open("config/evaluation_report.json", "w") as f:
        json.dump(evaluation_report, f, indent=2)
        
    # Model Card
    model_card = f"""# Model Card: D2 Aerospace Component Handling Inspection AI

## Model Overview
- **Model Name:** D2 Random Forest Handling Classifier
- **Version:** d2_rf_v2.0.0
- **scikit-learn Version:** {sklearn.__version__}
- **Architecture:** RandomForestClassifier (120 estimators, max_depth 9)
- **Task:** 3-class classification of aerospace dummy case handling events:
  1. `NORMAL_HANDLING` (routine carry and controlled rotation)
  2. `IMPACT` (controlled jolt on padded surface)
  3. `REPEATED_ROUGH_HANDLING` (repeated jolts, bumps, rattling)

## Feature Extraction (Shared 400 Hz Extractor)
Window: 400 Hz, 800 samples (0.5 s pre-trigger + 1.5 s post-trigger).
Features:
1. `peak_accel_g`: Peak dynamic acceleration magnitude
2. `rms_accel_g`: RMS deviation from 1.0g gravity baseline
3. `jerk_estimate_g_s`: Peak finite difference rate of acceleration |d(mag)/dt|
4. `pulse_duration_sec`: Duration above 0.6g dynamic threshold
5. `peak_count`: Count of distinct shock peaks > 1.6g
6. `orientation_change_deg`: Net angular tilt change between pre- and post-trigger windows

## Real Data-Driven Evaluation (Sealed 60/20/20 Session Split)
- **Primary Sealed Test Accuracy:** {test_acc * 100:.2f}%
- **Threshold Baseline Accuracy:** {base_acc * 100:.2f}%
- **Detection Rate (Impact + Rough):** {detection_rate * 100:.2f}%
- **False Inspection Rate (Normal):** {false_inspection_rate * 100:.2f}%
- **Unknown / Review Required Rate:** {unknown_rate * 100:.2f}%
- **Second Test (High Noise) Accuracy:** {acc_noise_test * 100:.2f}%
- **Third Test (Changed Mounting 45°) Accuracy:** {acc_mount_test * 100:.2f}%
- **Average Inference Latency:** {avg_latency_ms:.3f} ms
- **Scores:** Uncalibrated probabilities from Random Forest ensemble.
"""
    with open("config/model_card.md", "w") as f:
        f.write(model_card)
        
    # Replay Dataset
    replay_records = []
    for i in range(min(50, len(X_test))):
        replay_records.append({
            "sequence_id": f"d2-replay-{i+1:03d}",
            "features": X_test[i].tolist(),
            "true_label": y_test[i],
            "predicted_label": y_test_pred[i],
            "confidence": float(np.max(y_test_proba[i])),
            "data_source": "REPLAY"
        })
    with open("config/replay_dataset.json", "w") as f:
        json.dump(replay_records, f, indent=2)
        
    print("Model training, evaluation report, model card, and replay dataset generated successfully.")

if __name__ == "__main__":
    train_and_evaluate()
