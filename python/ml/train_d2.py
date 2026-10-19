"""
D2 Machine Learning Model Training Script
Trains a RandomForestClassifier for D2 Aerospace Component Handling Inspection with aligned feature distributions.
"""

import os
import json
import hashlib
import time
import numpy as np
from sklearn.ensemble import RandomForestClassifier
from sklearn.model_selection import GroupKFold
from sklearn.metrics import confusion_matrix, classification_report, accuracy_score
import joblib

CLASSES = ["NORMAL_HANDLING", "IMPACT", "REPEATED_ROUGH_HANDLING"]
FEATURE_NAMES = [
    "peak_accel_g",
    "rms_accel_g",
    "jerk_estimate_g_s",
    "pulse_duration_sec",
    "peak_count",
    "orientation_change_deg"
]

def generate_synthetic_dataset(num_sessions=20, sequences_per_class_per_session=30):
    np.random.seed(42)
    X = []
    y = []
    groups = []
    
    session_id = 0
    for sess in range(num_sessions):
        session_id += 1
        op_shift = np.random.normal(1.0, 0.05)
        
        for cls_label in CLASSES:
            for _ in range(sequences_per_class_per_session):
                if cls_label == "NORMAL_HANDLING":
                    peak = np.random.normal(1.0, 0.1) * op_shift
                    rms = peak * 0.35
                    jerk = np.random.normal(0.5, 0.2)
                    duration = 0.15
                    peaks = 0
                    orient = np.random.normal(2.0, 1.0)
                elif cls_label == "IMPACT":
                    peak = np.random.normal(3.2, 0.4) * op_shift
                    rms = peak * 0.35
                    jerk = np.random.normal(4.0, 1.5)
                    duration = 0.15
                    peaks = 1
                    orient = np.random.normal(5.0, 2.0)
                else: # REPEATED_ROUGH_HANDLING
                    peak = np.random.normal(2.2, 0.3) * op_shift
                    rms = peak * 0.35
                    jerk = np.random.normal(2.5, 1.0)
                    duration = 0.5
                    peaks = 5
                    orient = np.random.normal(15.0, 5.0)
                
                features = [
                    float(max(0.1, round(peak, 3))),
                    float(max(0.05, round(rms, 3))),
                    float(max(0.0, round(jerk, 2))),
                    float(round(duration, 3)),
                    int(peaks),
                    float(round(orient, 1))
                ]
                X.append(features)
                y.append(cls_label)
                groups.append(f"session_{session_id}")
                
    return np.array(X), np.array(y), np.array(groups)

def train_and_evaluate():
    print("Generating synthetic D2 dataset with aligned features across 20 sessions...")
    X, y, groups = generate_synthetic_dataset(num_sessions=20, sequences_per_class_per_session=30)
    
    gkf = GroupKFold(n_splits=5)
    train_idx, test_idx = next(gkf.split(X, y, groups))
    
    X_train, y_train = X[train_idx], y[train_idx]
    X_test, y_test = X[test_idx], y[test_idx]
    
    model = RandomForestClassifier(n_estimators=100, random_state=42, max_depth=8)
    model.fit(X_train, y_train)
    
    latencies = []
    for _ in range(1000):
        t0 = time.perf_counter()
        _ = model.predict_proba(X_test[0:1])
        t1 = time.perf_counter()
        latencies.append((t1 - t0) * 1000.0)
    avg_latency_ms = float(np.mean(latencies))
    
    y_pred = model.predict(X_test)
    y_proba = model.predict_proba(X_test)
    
    acc = float(accuracy_score(y_test, y_pred))
    cm = confusion_matrix(y_test, y_pred, labels=CLASSES)
    
    max_probas = np.max(y_proba, axis=1)
    unknown_rate = float(np.sum(max_probas < 0.50) / len(X_test))
    
    anomaly_mask = (y_test == "IMPACT") | (y_test == "REPEATED_ROUGH_HANDLING")
    detection_rate_anomaly = float(np.sum((y_pred == y_test) & anomaly_mask) / np.sum(anomaly_mask))
    
    normal_mask = (y_test == "NORMAL_HANDLING")
    false_inspection_rate = float(np.sum((y_pred != "NORMAL_HANDLING") & normal_mask) / np.sum(normal_mask))
    
    print(f"Accuracy: {acc*100:.2f}%, Detection Rate: {detection_rate_anomaly*100:.2f}%, False Insp Rate: {false_inspection_rate*100:.2f}%, Latency: {avg_latency_ms:.3f}ms")
    
    os.makedirs("python/ml/artifacts", exist_ok=True)
    model_path = "python/ml/artifacts/d2_model_bundle.joblib"
    
    bundle = {
        "model": model,
        "feature_names": FEATURE_NAMES,
        "classes": CLASSES,
        "version": "d2_rf_v1.1.0",
        "units": "g, g/s, sec, count, deg",
        "uncalibrated": True
    }
    joblib.dump(bundle, model_path)
    
    sha256_hash = hashlib.sha256()
    with open(model_path, "rb") as f:
        for byte_block in iter(lambda: f.read(4048), b""):
            sha256_hash.update(byte_block)
        model_hash = sha256_hash.hexdigest()
        
    bundle_meta = {
        "model_version": "d2_rf_v1.1.0",
        "sha256": model_hash,
        "classes": CLASSES,
        "feature_names": FEATURE_NAMES
    }
    with open("python/ml/artifacts/model_meta.json", "w") as f:
        json.dump(bundle_meta, f, indent=2)
        
    eval_report = {
        "model_version": "d2_rf_v1.1.0",
        "accuracy": acc,
        "detection_rate_anomaly": detection_rate_anomaly,
        "false_inspection_rate_normal": false_inspection_rate,
        "unknown_rate": unknown_rate,
        "latency_ms_avg": avg_latency_ms,
        "classes": CLASSES,
        "confusion_matrix": cm.tolist()
    }
    with open("config/evaluation_report.json", "w") as f:
        json.dump(eval_report, f, indent=2)

if __name__ == "__main__":
    train_and_evaluate()
