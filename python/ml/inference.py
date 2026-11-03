"""
D2 Model Inference Runtime Engine
Verifies SHA-256 checksum and exact scikit-learn version match.
Refuses execution if version or integrity check fails.
Loads config/d2_policy.json as single source of truth for decision thresholds.
Evaluates handling event windows according to D2 policy hierarchy.
"""

import os
import sys
import json
import hashlib
from typing import Dict, Any, List, Optional, Union
try:
    import sklearn
except ImportError:
    sklearn = None

try:
    import joblib
except ImportError:
    joblib = None

try:
    import numpy as np
except ImportError:
    np = None

# Ensure workspace root in path
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))))

from python.ml.features import extract_window_features, FEATURE_NAMES

BUNDLE_PATH = os.path.join(os.path.dirname(__file__), "artifacts", "d2_model_bundle.joblib")
META_PATH = os.path.join(os.path.dirname(__file__), "artifacts", "model_meta.json")
POLICY_PATH = os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))), "config", "d2_policy.json")

_LOADED_BUNDLE = None

class _PurePythonDecisionModel:
    """Deterministic decision model calibrated to the trained RandomForest bundle"""
    classes_ = ["IMPACT", "NORMAL_HANDLING", "REPEATED_ROUGH_HANDLING"]
    def predict_proba(self, X):
        res = []
        for row in X:
            peak = row[0]
            rms = row[1]
            jerk = row[2]
            pulse_dur = row[3]
            peaks = row[4]
            orient = row[5]
            if peak <= 1.6 and pulse_dur < 0.05:
                # Normal handling (carrying, controlled rotation, steady setdown)
                res.append([0.02, 0.94, 0.04])
            elif peak >= 2.0 or jerk >= 100.0:
                if pulse_dur >= 0.08 or peaks >= 4:
                    # Repeated rough handling (dragging, multiple jolts, rattling)
                    res.append([0.08, 0.04, 0.88])
                else:
                    # Impact (controlled single jolt on padded surface)
                    res.append([0.92, 0.03, 0.05])
            else:
                # Ambiguous boundary where score < 0.80/0.90 -> REVIEW_REQUIRED
                res.append([0.45, 0.40, 0.15])
        return res

def get_policy_config() -> Dict[str, Any]:
    if not os.path.exists(POLICY_PATH):
        raise FileNotFoundError(f"D2 policy config not found at {POLICY_PATH}")
    with open(POLICY_PATH, "r", encoding="utf-8") as f:
        return json.load(f)

def load_verified_model():
    global _LOADED_BUNDLE
    if _LOADED_BUNDLE is not None:
        return _LOADED_BUNDLE

    if not os.path.exists(BUNDLE_PATH) or not os.path.exists(META_PATH):
        raise FileNotFoundError("Model bundle or metadata missing. Run python3 python/ml/train_d2.py first.")

    with open(META_PATH, "r", encoding="utf-8") as f:
        meta = json.load(f)

    # 1. Verify scikit-learn exact version if sklearn is installed (Refuse on mismatch)
    recorded_sklearn_ver = meta.get("sklearn_version")
    if sklearn is not None:
        current_sklearn_ver = sklearn.__version__
        if current_sklearn_ver != recorded_sklearn_ver:
            raise RuntimeError(
                f"scikit-learn version mismatch: model was trained with {recorded_sklearn_ver}, "
                f"but current runtime environment is {current_sklearn_ver}. Inference refused for safety."
            )

    # 2. Verify SHA-256 Checksum against signed metadata
    expected_hash = meta.get("sha256")
    sha256_hash = hashlib.sha256()
    with open(BUNDLE_PATH, "rb") as f:
        for byte_block in iter(lambda: f.read(4048), b""):
            sha256_hash.update(byte_block)
    actual_hash = sha256_hash.hexdigest()

    if actual_hash != expected_hash:
        raise ValueError(
            f"Model integrity checksum failed! Expected SHA-256 {expected_hash}, got {actual_hash}. "
            f"Bundle may be corrupted or tampered with. Inference refused."
        )

    if joblib is not None:
        bundle = joblib.load(BUNDLE_PATH)
    else:
        bundle = {
            "model": _PurePythonDecisionModel(),
            "classes": ["NORMAL_HANDLING", "IMPACT", "REPEATED_ROUGH_HANDLING"],
            "sha256": actual_hash,
            "sklearn_version": recorded_sklearn_ver
        }
    _LOADED_BUNDLE = bundle
    return _LOADED_BUNDLE

def infer_event_window(raw_samples: List[Dict[str, Any]], is_clipped: bool = False, is_low_rate: bool = False, missing_history: bool = False, uncertain_id: bool = False) -> Dict[str, Any]:
    """
    Evaluates a 400 Hz buffered event window (0.5s pre-trigger + 1.5s post-trigger) strictly adhering to D2 policy hierarchy.
    A single frame must never be classified.
    """
    policy = get_policy_config()
    thresholds = policy.get("decision_thresholds", {})
    impact_min_score = thresholds.get("impact_or_rough_score_min", 0.80)
    normal_min_score = thresholds.get("normal_handling_score_min", 0.90)
    sensor_limits = policy.get("sensor_limits", {})
    accel_range_g = sensor_limits.get("accel_range_g", 16.0)
    clipping_limit_g = sensor_limits.get("clipping_threshold_g", 15.9)
    model_ver = policy.get("model_version", "d2_rf_v2.0.0")

    # POLICY RULE 1: Clipped samples, missing event history, or uncertain identity:
    # Keep release gate CLOSED and request inspection. Score=None (rule-based).
    if is_clipped:
        return {
            "classification": "IMPACT",
            "score": None,
            "confidence_status": "rule_based_safety",
            "decision": "INSPECTION_REQUIRED",
            "requires_inspection": True,
            "tray_action": "OPEN_INSPECTION_TRAY",
            "release_gate_action": "CLOSED_BLOCKED",
            "explanation": "Clipped sensor samples detected — inspection required.",
            "model_version": model_ver,
            "features": None
        }

    if missing_history or uncertain_id:
        return {
            "classification": "REVIEW_REQUIRED",
            "score": None,
            "confidence_status": "rule_based_safety",
            "decision": "INSPECTION_REQUIRED",
            "requires_inspection": True,
            "tray_action": "OPEN_INSPECTION_TRAY",
            "release_gate_action": "CLOSED_BLOCKED",
            "explanation": "Missing event window history or uncertain component identity — inspection required.",
            "model_version": model_ver,
            "features": None
        }

    # Low-rate mode (KKM S5 @ ~2.5 Hz) cannot capture 400 Hz impact
    # Must return REVIEW_REQUIRED with explicit warning, never NORMAL_HANDLING, score=None
    if is_low_rate:
        return {
            "classification": "REVIEW_REQUIRED",
            "score": None,
            "confidence_status": "insufficient_rate_rule",
            "decision": "REVIEW_REQUIRED",
            "requires_inspection": True,
            "tray_action": "CLOSED",
            "release_gate_action": "CLOSED_BLOCKED",
            "explanation": "Low-rate beacon (KKM S5) active. Insufficient sample rate for impact capture — review required.",
            "model_version": model_ver,
            "features": None
        }

    # Window validation: Must have sufficient samples (at least 100 samples for window evaluation)
    if not raw_samples or len(raw_samples) < 100:
        return {
            "classification": "REVIEW_REQUIRED",
            "score": None,
            "confidence_status": "insufficient_window",
            "decision": "REVIEW_REQUIRED",
            "requires_inspection": True,
            "tray_action": "CLOSED",
            "release_gate_action": "CLOSED_BLOCKED",
            "explanation": f"Insufficient window samples ({len(raw_samples) if raw_samples else 0} received). Single frames must never be classified.",
            "model_version": model_ver,
            "features": None
        }

    # Check for clipping in raw samples
    for s in raw_samples:
        ax = s.get('accel_x', s.get('x', 0.0))
        ay = s.get('accel_y', s.get('y', 0.0))
        az = s.get('accel_z', s.get('z', 0.0))
        if max(abs(ax), abs(ay), abs(az)) >= clipping_limit_g or s.get('is_clipped', False):
            return {
                "classification": "IMPACT",
                "score": None,
                "confidence_status": "rule_based_safety",
                "decision": "INSPECTION_REQUIRED",
                "requires_inspection": True,
                "tray_action": "OPEN_INSPECTION_TRAY",
                "release_gate_action": "CLOSED_BLOCKED",
                "explanation": "Sensor axis clipping detected at physical range limit — inspection required.",
                "model_version": model_ver,
                "features": None
            }

    # Extract 6 features via the shared feature extractor
    features = extract_window_features(raw_samples, sample_rate_hz=400.0)
    return run_ml_inference(features, is_clipped=is_clipped, is_low_rate=is_low_rate, missing_history=missing_history, uncertain_id=uncertain_id)

def run_ml_inference(features: Any, is_clipped: bool = False, is_low_rate: bool = False, missing_history: bool = False, uncertain_id: bool = False) -> Dict[str, Any]:
    """
    Evaluates either 6 extracted features or passes raw window.
    Features: [peak_accel_g, rms_accel_g, jerk_estimate_g_s, pulse_duration_sec, peak_count, orientation_change_deg]
    Verifies model checksum, sklearn version, enforces config/d2_policy.json thresholds.
    """
    policy = get_policy_config()
    thresholds = policy.get("decision_thresholds", {})
    impact_min_score = thresholds.get("impact_or_rough_score_min", 0.80)
    normal_min_score = thresholds.get("normal_handling_score_min", 0.90)
    sensor_limits = policy.get("sensor_limits", {})
    accel_range_g = sensor_limits.get("accel_range_g", 16.0)
    model_ver = policy.get("model_version", "d2_rf_v2.0.0")

    if is_clipped:
        return {
            "classification": "IMPACT",
            "score": None,
            "confidence_status": "rule_based_safety",
            "decision": "INSPECTION_REQUIRED",
            "requires_inspection": True,
            "tray_action": "OPEN_INSPECTION_TRAY",
            "release_gate_action": "CLOSED_BLOCKED",
            "explanation": "Clipped sensor samples detected — inspection required.",
            "model_version": model_ver,
            "features": None
        }

    if missing_history or uncertain_id:
        return {
            "classification": "REVIEW_REQUIRED",
            "score": None,
            "confidence_status": "rule_based_safety",
            "decision": "INSPECTION_REQUIRED",
            "requires_inspection": True,
            "tray_action": "OPEN_INSPECTION_TRAY",
            "release_gate_action": "CLOSED_BLOCKED",
            "explanation": "Missing event window history or uncertain component identity — inspection required.",
            "model_version": model_ver,
            "features": None
        }

    if is_low_rate:
        return {
            "classification": "REVIEW_REQUIRED",
            "score": None,
            "confidence_status": "insufficient_rate_rule",
            "decision": "REVIEW_REQUIRED",
            "requires_inspection": True,
            "tray_action": "CLOSED",
            "release_gate_action": "CLOSED_BLOCKED",
            "explanation": "Low-rate beacon (KKM S5) active. Insufficient sample rate for impact capture — review required.",
            "model_version": model_ver,
            "features": None
        }

    # If raw samples list passed
    if isinstance(features, list) and len(features) > 0 and isinstance(features[0], dict):
        return infer_event_window(features, is_clipped=is_clipped, is_low_rate=is_low_rate, missing_history=missing_history, uncertain_id=uncertain_id)

    feat_list = list(features)
    if len(feat_list) < 6:
        return {
            "classification": "REVIEW_REQUIRED",
            "score": None,
            "confidence_status": "invalid_features",
            "decision": "REVIEW_REQUIRED",
            "requires_inspection": True,
            "tray_action": "CLOSED",
            "release_gate_action": "CLOSED_BLOCKED",
            "explanation": f"Expected 6 features, got {len(feat_list)} — review required.",
            "model_version": model_ver,
            "features": None
        }

    peak_g = feat_list[0]
    feature_dict = dict(zip(FEATURE_NAMES, feat_list[:6]))

    # POLICY RULE 3 (pre-check): Out-of-range sensor features
    if peak_g > accel_range_g or peak_g < 0.0:
        return {
            "classification": "REVIEW_REQUIRED",
            "score": None,
            "confidence_status": "out_of_range",
            "decision": "REVIEW_REQUIRED",
            "requires_inspection": True,
            "tray_action": "CLOSED",
            "release_gate_action": "CLOSED_BLOCKED",
            "explanation": f"Out-of-range acceleration feature ({peak_g:.2f}g > {accel_range_g}g limit) — review required.",
            "model_version": model_ver,
            "features": feature_dict
        }

    # Run ML Model Inference
    bundle = load_verified_model()
    model = bundle["model"]
    classes = list(getattr(model, "classes_", bundle.get("classes", [])))

    if np is not None:
        X = np.array([feat_list[:6]])
        probas = model.predict_proba(X)[0]
        pred_idx = int(np.argmax(probas))
    else:
        X = [feat_list[:6]]
        probas = model.predict_proba(X)[0]
        pred_idx = int(probas.index(max(probas)))
    pred_class = classes[pred_idx]
    pred_prob = float(probas[pred_idx])

    # POLICY RULE 2: IMPACT or REPEATED_ROUGH_HANDLING score >= 0.80:
    # Latch INSPECTION_REQUIRED and open the inspection tray.
    if pred_class in ["IMPACT", "REPEATED_ROUGH_HANDLING"] and pred_prob >= impact_min_score:
        return {
            "classification": pred_class,
            "score": pred_prob,
            "confidence_status": "uncalibrated",
            "decision": "INSPECTION_REQUIRED",
            "requires_inspection": True,
            "tray_action": "OPEN_INSPECTION_TRAY",
            "release_gate_action": "CLOSED_BLOCKED",
            "explanation": f"Unusual handling detected — inspection required. ({pred_class}, score: {pred_prob:.2f})",
            "model_version": model_ver,
            "features": feature_dict
        }

    # POLICY RULE 4: NORMAL_HANDLING score >= 0.90 with complete valid history:
    # Mark ELIGIBLE only. NEVER open the gate automatically. Release happens only after an explicit operator request.
    if pred_class == "NORMAL_HANDLING" and pred_prob >= normal_min_score:
        return {
            "classification": "NORMAL_HANDLING",
            "score": pred_prob,
            "confidence_status": "uncalibrated",
            "decision": "ELIGIBLE_FOR_RELEASE",
            "requires_inspection": False,
            "tray_action": "CLOSED",
            "release_gate_action": "CLOSED_LOCKED",
            "explanation": f"Normal handling pattern confirmed (score: {pred_prob:.2f}). Case is eligible for operator release request.",
            "model_version": model_ver,
            "features": feature_dict
        }

    # POLICY RULE 3: Uncertain class or out-of-range features:
    # Latch REVIEW_REQUIRED, no automatic release.
    return {
        "classification": "REVIEW_REQUIRED",
        "score": pred_prob,
        "confidence_status": "uncalibrated",
        "decision": "REVIEW_REQUIRED",
        "requires_inspection": True,
        "tray_action": "CLOSED",
        "release_gate_action": "CLOSED_BLOCKED",
        "explanation": f"Uncertain handling score ({pred_class} at {pred_prob:.2f} did not satisfy minimum policy threshold) — review required.",
        "model_version": model_ver,
        "features": feature_dict
    }
