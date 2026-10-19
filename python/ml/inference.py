"""
D2 Model Inference Module
Verifies model bundle SHA-256 checksum, loads RandomForest model, and evaluates incoming 400Hz event windows.
"""

import os
import json
import hashlib
import joblib
from typing import Dict, Any, List

BUNDLE_PATH = os.path.join(os.path.dirname(__file__), "artifacts", "d2_model_bundle.joblib")
META_PATH = os.path.join(os.path.dirname(__file__), "artifacts", "model_meta.json")
POLICY_PATH = os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(__file__))), "config", "d2_policy.json")

def verify_and_load_model():
    if not os.path.exists(BUNDLE_PATH) or not os.path.exists(META_PATH):
        raise FileNotFoundError("Model bundle or metadata not found. Run train_d2.py first.")
        
    with open(META_PATH, "r") as f:
        meta = json.load(f)
        expected_hash = meta.get("sha256")
        
    sha256_hash = hashlib.sha256()
    with open(BUNDLE_PATH, "rb") as f:
        for byte_block in iter(lambda: f.read(4048), b""):
            sha256_hash.update(byte_block)
        actual_hash = sha256_hash.hexdigest()
        
    if actual_hash != expected_hash:
        raise ValueError(f"Model integrity check failed! SHA-256 mismatch: expected {expected_hash}, got {actual_hash}")
        
    bundle = joblib.load(BUNDLE_PATH)
    return bundle

def run_ml_inference(features: List[float]) -> Dict[str, Any]:
    """
    Features: [peak_accel_g, rms_accel_g, jerk_estimate_g_s, pulse_duration_sec, peak_count, orientation_change_deg]
    """
    try:
        bundle = verify_and_load_model()
        model = bundle["model"]
        classes = bundle["classes"]
        
        # Load policy config for thresholds
        if os.path.exists(POLICY_PATH):
            with open(POLICY_PATH, "r") as f:
                policy = json.load(f)
                min_score = policy.get("decision_thresholds", {}).get("impact_or_rough_score_min", 0.80)
                sensor_limit = policy.get("sensor_limits", {}).get("accel_range_g", 16.0)
        else:
            min_score = 0.80
            sensor_limit = 16.0
            
        # Check out of range features
        peak_g = features[0]
        if peak_g > sensor_limit or peak_g < 0.0:
            return {
                "classification": "REVIEW_REQUIRED",
                "score": 0.0,
                "confidence_status": "uncalibrated",
                "requires_inspection": True,
                "tray_action": "CLOSED",
                "release_gate_action": "CLOSED_BLOCKED",
                "explanation": "Out-of-range sensor features detected — review required.",
                "model_version": bundle.get("version", "d2_rf_v1.1.0")
            }
            
        X = [features]
        probas = model.predict_proba(X)[0]
        max_idx = int(model.predict(X)[0] == classes) if hasattr(model, "classes_") else 0
        
        # Find predicted class and probability
        pred_class = model.predict(X)[0]
        max_prob = float(max(probas))
        
        if max_prob < min_score:
            classification = "REVIEW_REQUIRED"
            requires_inspection = True
            tray_action = "CLOSED"
            gate_action = "CLOSED_BLOCKED"
            explanation = f"Uncertain model classification (confidence {max_prob:.2f} < {min_score}) — review required."
        elif pred_class in ["IMPACT", "REPEATED_ROUGH_HANDLING"]:
            classification = pred_class
            requires_inspection = True
            tray_action = "OPEN_INSPECTION_TRAY"
            gate_action = "CLOSED_BLOCKED"
            explanation = f"Unusual handling detected — inspection required. ({pred_class}, prob: {max_prob:.2f})"
        else:
            classification = "NORMAL_HANDLING"
            requires_inspection = False
            tray_action = "CLOSED"
            gate_action = "CLOSED_LOCKED"
            explanation = f"Normal handling trajectory observed (prob: {max_prob:.2f}). Eligible for explicit release request."
            
        return {
            "classification": classification,
            "score": max_prob,
            "confidence_status": "uncalibrated",
            "peak_g": peak_g,
            "requires_inspection": requires_inspection,
            "tray_action": tray_action,
            "release_gate_action": gate_action,
            "explanation": explanation,
            "model_version": bundle.get("version", "d2_rf_v1.1.0"),
            "disclaimer": "Demonstration rig. Not a certified aerospace or airworthiness system."
        }
    except Exception as e:
        return {
            "classification": "REVIEW_REQUIRED",
            "score": 0.0,
            "confidence_status": "uncalibrated",
            "requires_inspection": True,
            "tray_action": "CLOSED",
            "release_gate_action": "CLOSED_BLOCKED",
            "explanation": f"Inference error: {str(e)} — review required.",
            "model_version": "d2_rf_v1.1.0"
        }
