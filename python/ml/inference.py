"""
D2 Model Inference Runtime Engine
- Strictly removes any fake/hardcoded Python ML model fallback.
- If the trained bundle cannot load (missing joblib/sklearn, missing bundle/meta,
  SHA-256 mismatch, or sklearn version mismatch), returns REVIEW_REQUIRED with
  model_status="MODEL_UNAVAILABLE" and score=None.
- Threshold logic is exposed ONLY as BASELINE_RULES with score=None and labeled
  "baseline rule, not learned AI".
- Evaluates handling event windows strictly according to D2 policy hierarchy (a -> b -> c -> d).
"""

import os
import sys
import json
import hashlib
from typing import Dict, Any, List, Optional, Tuple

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
EVAL_REPORT_PATH = os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))), "config", "evaluation_report.json")
DISCLAIMER = "Demonstration design, not a certified aerospace inspection or safety system."

_LOADED_BUNDLE = None


def select_automation_mode(eval_report_path: Optional[str] = None) -> Dict[str, Any]:
    """
    Checks evaluation report: if trained model accuracy does not beat the
    peak-g/jerk baseline, baseline stays the clearly labeled automation mode.
    """
    path = eval_report_path or EVAL_REPORT_PATH
    if not os.path.exists(path):
        return {
            "recommended_automation_mode": "BASELINE_RULES",
            "reason": "Evaluation report missing; using clearly labeled baseline rules.",
            "test_accuracy": None,
            "baseline_accuracy": None,
        }
    with open(path, "r", encoding="utf-8") as f:
        report = json.load(f)
    test_acc = report.get("test_accuracy")
    base_acc = report.get("baseline_accuracy")
    explicit = report.get("recommended_automation_mode")
    beats_baseline = (
        isinstance(test_acc, (int, float))
        and isinstance(base_acc, (int, float))
        and float(test_acc) > float(base_acc)
    )
    if explicit == "BASELINE_RULES" or not beats_baseline:
        return {
            "recommended_automation_mode": "BASELINE_RULES",
            "reason": f"Learned model accuracy ({test_acc}) does not exceed baseline ({base_acc}); using BASELINE_RULES.",
            "test_accuracy": test_acc,
            "baseline_accuracy": base_acc,
        }
    return {
        "recommended_automation_mode": "LEARNED_ML",
        "reason": f"Learned model accuracy ({test_acc}) exceeds baseline ({base_acc}).",
        "test_accuracy": test_acc,
        "baseline_accuracy": base_acc,
    }


def reset_model_cache():
    global _LOADED_BUNDLE
    _LOADED_BUNDLE = None


def get_policy_config() -> Dict[str, Any]:
    if not os.path.exists(POLICY_PATH):
        raise FileNotFoundError(f"D2 policy config not found at {POLICY_PATH}")
    with open(POLICY_PATH, "r", encoding="utf-8") as f:
        return json.load(f)


def _load_meta() -> Dict[str, Any]:
    if os.path.exists(META_PATH):
        with open(META_PATH, "r", encoding="utf-8") as f:
            return json.load(f)
    return {}


def load_verified_model():
    """
    Loads the trained scikit-learn bundle after verifying:
    - joblib and scikit-learn runtime availability
    - exact scikit-learn version match against model_meta.json
    - compatible numpy version (<2.0 when recorded)
    - SHA-256 checksum integrity of d2_model_bundle.joblib
    Raises an informative exception if any check fails (never falls back to fake AI).
    """
    global _LOADED_BUNDLE
    if _LOADED_BUNDLE is not None:
        return _LOADED_BUNDLE

    if joblib is None or sklearn is None:
        raise RuntimeError("scikit-learn / joblib runtime unavailable; cannot load trained D2 model bundle.")

    if not os.path.exists(BUNDLE_PATH) or not os.path.exists(META_PATH):
        raise FileNotFoundError("Model bundle or metadata missing. Run python3 python/ml/train_d2.py first.")

    with open(META_PATH, "r", encoding="utf-8") as f:
        meta = json.load(f)

    recorded_sklearn_ver = meta.get("sklearn_version")
    current_sklearn_ver = sklearn.__version__
    if recorded_sklearn_ver and current_sklearn_ver != recorded_sklearn_ver:
        raise RuntimeError(
            f"scikit-learn version mismatch: model was trained with {recorded_sklearn_ver}, "
            f"but current runtime environment is {current_sklearn_ver}. Inference refused for safety."
        )

    if np is not None:
        major_ver = int(str(np.__version__).split(".")[0])
        if major_ver >= 2:
            raise RuntimeError(f"Incompatible NumPy {np.__version__}: D2 bundle requires numpy<2.0.")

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

    bundle = joblib.load(BUNDLE_PATH)
    _LOADED_BUNDLE = bundle
    return _LOADED_BUNDLE


def try_load_verified_model() -> Tuple[Optional[Dict[str, Any]], str, Optional[str]]:
    """Non-raising wrapper returning (bundle, model_status, reason)."""
    try:
        bundle = load_verified_model()
        return bundle, "LOADED", None
    except Exception as exc:
        return None, "MODEL_UNAVAILABLE", str(exc)


def _format_response(
    *,
    classification: str,
    score: Optional[float],
    confidence_status: str,
    decision: str,
    requires_inspection: bool,
    tray_action: str,
    release_gate_action: str,
    explanation: str,
    model_version: str,
    model_status: str,
    data_source: str,
    features: Optional[Dict[str, Any]],
    window_id: Optional[str] = None,
    data_age_sec: Optional[float] = None,
    mode: str = "LEARNED_ML",
    latch_state: Optional[str] = None,
    baseline_label: Optional[str] = None,
) -> Dict[str, Any]:
    meta = _load_meta()
    resolved_data_source = data_source or meta.get("data_source", "SYNTHETIC")
    resolved_latch = latch_state or ("LATCHED" if decision in ("INSPECTION_REQUIRED", "REVIEW_REQUIRED") else "NONE")

    model_result = {
        "classification": classification,
        "score": score,
        "score_label": "uncalibrated score" if score is not None else (baseline_label or "score unavailable"),
        "uncalibrated": True,
        "confidence_status": confidence_status,
        "model_version": model_version,
        "model_status": model_status,
        "mode": mode,
        "data_source": resolved_data_source,
        "window_id": window_id,
        "data_age_sec": data_age_sec,
    }
    if baseline_label:
        model_result["label"] = baseline_label

    policy_decision = {
        "decision": decision,
        "requires_inspection": requires_inspection,
        "latch_state": resolved_latch,
        "tray_action": tray_action,
        "release_gate_action": release_gate_action,
        "auto_release_permitted": False,
        "flagged_message": "Unusual handling detected — inspection required." if requires_inspection and decision == "INSPECTION_REQUIRED" else None,
        "disclaimer": DISCLAIMER,
    }

    out: Dict[str, Any] = {
        "classification": classification,
        "score": score,
        "score_label": model_result["score_label"],
        "uncalibrated": True,
        "confidence_status": confidence_status,
        "decision": decision,
        "requires_inspection": requires_inspection,
        "tray_action": tray_action,
        "release_gate_action": release_gate_action,
        "latch_state": resolved_latch,
        "explanation": explanation,
        "model_version": model_version,
        "model_status": model_status,
        "mode": mode,
        "data_source": resolved_data_source,
        "window_id": window_id,
        "data_age_sec": data_age_sec,
        "features": features,
        "model_result": model_result,
        "policy_decision": policy_decision,
    }
    if baseline_label:
        out["baseline_label"] = baseline_label
    return out


def run_baseline_rules(
    raw_or_features: Any,
    *,
    window_id: Optional[str] = None,
    data_age_sec: Optional[float] = None,
    data_source: str = "BASELINE_RULES",
) -> Dict[str, Any]:
    """
    Simple deterministic peak-g / jerk baseline rule.
    Explicitly labeled BASELINE_RULES ("baseline rule, not learned AI") with score=None.
    """
    policy = get_policy_config()
    thresholds = policy.get("decision_thresholds", {})
    critical_g = float(thresholds.get("critical_impact_threshold_g", 2.5))
    jerk_limit = float(thresholds.get("jerk_threshold_g_per_sec", 12.0))
    model_ver = policy.get("model_version", "d2_rf_v2.0.0")

    if isinstance(raw_or_features, list) and len(raw_or_features) > 0 and isinstance(raw_or_features[0], dict):
        feat_list = extract_window_features(raw_or_features, sample_rate_hz=400.0)
    else:
        feat_list = list(raw_or_features) if raw_or_features is not None else []

    if len(feat_list) < 6:
        return _format_response(
            classification="REVIEW_REQUIRED",
            score=None,
            confidence_status="baseline_rule",
            decision="REVIEW_REQUIRED",
            requires_inspection=True,
            tray_action="CLOSED",
            release_gate_action="CLOSED_BLOCKED",
            explanation="baseline rule, not learned AI: insufficient features for baseline evaluation.",
            model_version=model_ver,
            model_status="BASELINE_RULES",
            data_source=data_source,
            features=None,
            window_id=window_id,
            data_age_sec=data_age_sec,
            mode="BASELINE_RULES",
            baseline_label="baseline rule, not learned AI",
        )

    peak_g, rms_g, jerk_gs, pulse_dur, peak_count, orient_deg = feat_list[:6]
    feature_dict = dict(zip(FEATURE_NAMES, feat_list[:6]))

    if peak_count >= 3 and (peak_g >= 1.6 or rms_g >= float(thresholds.get("rms_vibration_threshold_g", 0.85))):
        cls_name = "REPEATED_ROUGH_HANDLING"
        decision = "INSPECTION_REQUIRED"
        req_insp = True
        tray = "OPEN_INSPECTION_TRAY"
        gate = "CLOSED_BLOCKED"
        expl = "Unusual handling detected — inspection required. (baseline rule, not learned AI)"
    elif peak_g >= critical_g or jerk_gs >= jerk_limit:
        cls_name = "IMPACT"
        decision = "INSPECTION_REQUIRED"
        req_insp = True
        tray = "OPEN_INSPECTION_TRAY"
        gate = "CLOSED_BLOCKED"
        expl = "Unusual handling detected — inspection required. (baseline rule, not learned AI)"
    else:
        cls_name = "NORMAL_HANDLING"
        decision = "ELIGIBLE_FOR_RELEASE"
        req_insp = False
        tray = "CLOSED"
        gate = "CLOSED_LOCKED"
        expl = "Baseline thresholds not exceeded (baseline rule, not learned AI)."

    return _format_response(
        classification=cls_name,
        score=None,
        confidence_status="baseline_rule",
        decision=decision,
        requires_inspection=req_insp,
        tray_action=tray,
        release_gate_action=gate,
        explanation=expl,
        model_version=model_ver,
        model_status="BASELINE_RULES",
        data_source=data_source,
        features=feature_dict,
        window_id=window_id,
        data_age_sec=data_age_sec,
        mode="BASELINE_RULES",
        baseline_label="baseline rule, not learned AI",
    )


def infer_event_window(
    raw_samples: List[Dict[str, Any]],
    is_clipped: bool = False,
    is_low_rate: bool = False,
    missing_history: bool = False,
    uncertain_id: bool = False,
    *,
    sample_rate_hz: float = 400.0,
    window_id: Optional[str] = None,
    data_age_sec: Optional[float] = None,
    data_source: str = "SYNTHETIC",
) -> Dict[str, Any]:
    """
    Evaluates a buffered event window strictly adhering to D2 policy hierarchy:
      a. clipped samples, missing history, or uncertain identity -> gate closed, INSPECTION_REQUIRED
      b. impact/rough score >= 0.80 -> latch INSPECTION_REQUIRED, OPEN_INSPECTION_TRAY, gate blocked
      c. uncertain class or out-of-range features -> latch REVIEW_REQUIRED, no auto release
      d. normal score >= 0.90 and complete valid history -> ELIGIBLE_FOR_RELEASE
    """
    policy = get_policy_config()
    sensor_limits = policy.get("sensor_limits", {})
    high_rate_cfg = policy.get("high_rate_capture", {})
    clipping_limit_g = float(high_rate_cfg.get("clipping_threshold_g", sensor_limits.get("clipping_threshold_g", 15.9)))
    min_valid_samples = int(high_rate_cfg.get("min_valid_samples", 100))
    model_ver = policy.get("model_version", "d2_rf_v2.0.0")
    low_rate_msg = policy.get("messages", {}).get("low_rate_mode", "short impact peaks may be missed; inspection-grade decision unavailable")

    # POLICY RULE a: Clipped samples, missing event history, or uncertain identity
    if is_clipped:
        return _format_response(
            classification="IMPACT",
            score=None,
            confidence_status="rule_based_safety",
            decision="INSPECTION_REQUIRED",
            requires_inspection=True,
            tray_action="OPEN_INSPECTION_TRAY",
            release_gate_action="CLOSED_BLOCKED",
            explanation="Unusual handling detected — inspection required. Clipped sensor samples (>= 15.9 g) detected.",
            model_version=model_ver,
            model_status="POLICY_OVERRIDE",
            data_source=data_source,
            features=None,
            window_id=window_id,
            data_age_sec=data_age_sec,
            latch_state="LATCHED",
        )

    if missing_history or uncertain_id:
        return _format_response(
            classification="REVIEW_REQUIRED",
            score=None,
            confidence_status="rule_based_safety",
            decision="INSPECTION_REQUIRED",
            requires_inspection=True,
            tray_action="OPEN_INSPECTION_TRAY",
            release_gate_action="CLOSED_BLOCKED",
            explanation="Unusual handling detected — inspection required. Missing event window history or uncertain component identity.",
            model_version=model_ver,
            model_status="POLICY_OVERRIDE",
            data_source=data_source,
            features=None,
            window_id=window_id,
            data_age_sec=data_age_sec,
            latch_state="LATCHED",
        )

    # Low-rate mode (KKM S5 @ ~2.5 Hz) cannot capture 400 Hz impact
    if is_low_rate or sample_rate_hz < 50.0:
        return _format_response(
            classification="REVIEW_REQUIRED",
            score=None,
            confidence_status="insufficient_rate_rule",
            decision="REVIEW_REQUIRED",
            requires_inspection=True,
            tray_action="CLOSED",
            release_gate_action="CLOSED_BLOCKED",
            explanation=f"{low_rate_msg} (KKM S5 ~2.5 Hz telemetry only for identity, battery, tilt; review required).",
            model_version=model_ver,
            model_status="LOW_RATE_ONLY",
            data_source=data_source,
            features=None,
            window_id=window_id,
            data_age_sec=data_age_sec,
            latch_state="LATCHED",
        )

    # Policy check a (sample completeness): Must have >= 100 samples
    if not raw_samples or len(raw_samples) < min_valid_samples:
        return _format_response(
            classification="REVIEW_REQUIRED",
            score=None,
            confidence_status="rule_based_safety",
            decision="INSPECTION_REQUIRED",
            requires_inspection=True,
            tray_action="OPEN_INSPECTION_TRAY",
            release_gate_action="CLOSED_BLOCKED",
            explanation=(
                f"Unusual handling detected — inspection required. Missing window history "
                f"({len(raw_samples) if raw_samples else 0} samples received < {min_valid_samples} required). "
                f"Single frames must never be classified."
            ),
            model_version=model_ver,
            model_status="POLICY_OVERRIDE",
            data_source=data_source,
            features=None,
            window_id=window_id,
            data_age_sec=data_age_sec,
            latch_state="LATCHED",
        )

    # Check raw samples for axis clipping
    for s in raw_samples:
        ax = float(s.get("accel_x", s.get("ax", s.get("x", 0.0))))
        ay = float(s.get("accel_y", s.get("ay", s.get("y", 0.0))))
        az = float(s.get("accel_z", s.get("az", s.get("z", 0.0))))
        if max(abs(ax), abs(ay), abs(az)) >= clipping_limit_g or bool(s.get("is_clipped", False)):
            return _format_response(
                classification="IMPACT",
                score=None,
                confidence_status="rule_based_safety",
                decision="INSPECTION_REQUIRED",
                requires_inspection=True,
                tray_action="OPEN_INSPECTION_TRAY",
                release_gate_action="CLOSED_BLOCKED",
                explanation="Unusual handling detected — inspection required. Sensor axis clipping detected at >= 15.9 g range limit.",
                model_version=model_ver,
                model_status="POLICY_OVERRIDE",
                data_source=data_source,
                features=None,
                window_id=window_id,
                data_age_sec=data_age_sec,
                latch_state="LATCHED",
            )

    features = extract_window_features(raw_samples, sample_rate_hz=sample_rate_hz)
    return run_ml_inference(
        features,
        is_clipped=False,
        is_low_rate=False,
        missing_history=False,
        uncertain_id=False,
        window_id=window_id,
        data_age_sec=data_age_sec,
        data_source=data_source,
    )


def run_ml_inference(
    features: Any,
    is_clipped: bool = False,
    is_low_rate: bool = False,
    missing_history: bool = False,
    uncertain_id: bool = False,
    *,
    window_id: Optional[str] = None,
    data_age_sec: Optional[float] = None,
    data_source: str = "SYNTHETIC",
) -> Dict[str, Any]:
    """
    Evaluates 6 extracted features (or forwards raw sample windows).
    Never uses fake probabilities when the trained bundle cannot load.
    """
    policy = get_policy_config()
    thresholds = policy.get("decision_thresholds", {})
    impact_min_score = float(thresholds.get("impact_or_rough_score_min", 0.80))
    normal_min_score = float(thresholds.get("normal_handling_score_min", 0.90))
    sensor_limits = policy.get("sensor_limits", {})
    accel_range_g = float(sensor_limits.get("accel_range_g", 16.0))
    model_ver = policy.get("model_version", "d2_rf_v2.0.0")
    low_rate_msg = policy.get("messages", {}).get("low_rate_mode", "short impact peaks may be missed; inspection-grade decision unavailable")

    if is_clipped:
        return _format_response(
            classification="IMPACT",
            score=None,
            confidence_status="rule_based_safety",
            decision="INSPECTION_REQUIRED",
            requires_inspection=True,
            tray_action="OPEN_INSPECTION_TRAY",
            release_gate_action="CLOSED_BLOCKED",
            explanation="Unusual handling detected — inspection required. Clipped sensor samples detected.",
            model_version=model_ver,
            model_status="POLICY_OVERRIDE",
            data_source=data_source,
            features=None,
            window_id=window_id,
            data_age_sec=data_age_sec,
            latch_state="LATCHED",
        )

    if missing_history or uncertain_id:
        return _format_response(
            classification="REVIEW_REQUIRED",
            score=None,
            confidence_status="rule_based_safety",
            decision="INSPECTION_REQUIRED",
            requires_inspection=True,
            tray_action="OPEN_INSPECTION_TRAY",
            release_gate_action="CLOSED_BLOCKED",
            explanation="Unusual handling detected — inspection required. Missing event window history or uncertain component identity.",
            model_version=model_ver,
            model_status="POLICY_OVERRIDE",
            data_source=data_source,
            features=None,
            window_id=window_id,
            data_age_sec=data_age_sec,
            latch_state="LATCHED",
        )

    if is_low_rate:
        return _format_response(
            classification="REVIEW_REQUIRED",
            score=None,
            confidence_status="insufficient_rate_rule",
            decision="REVIEW_REQUIRED",
            requires_inspection=True,
            tray_action="CLOSED",
            release_gate_action="CLOSED_BLOCKED",
            explanation=f"{low_rate_msg} (KKM S5 low-rate stream; review required).",
            model_version=model_ver,
            model_status="LOW_RATE_ONLY",
            data_source=data_source,
            features=None,
            window_id=window_id,
            data_age_sec=data_age_sec,
            latch_state="LATCHED",
        )

    if isinstance(features, list) and len(features) > 0 and isinstance(features[0], dict):
        return infer_event_window(
            features,
            is_clipped=is_clipped,
            is_low_rate=is_low_rate,
            missing_history=missing_history,
            uncertain_id=uncertain_id,
            window_id=window_id,
            data_age_sec=data_age_sec,
            data_source=data_source,
        )

    feat_list = list(features) if features is not None else []
    if len(feat_list) < 6:
        return _format_response(
            classification="REVIEW_REQUIRED",
            score=None,
            confidence_status="invalid_features",
            decision="INSPECTION_REQUIRED",
            requires_inspection=True,
            tray_action="OPEN_INSPECTION_TRAY",
            release_gate_action="CLOSED_BLOCKED",
            explanation=f"Unusual handling detected — inspection required. Expected 6 features, got {len(feat_list)}.",
            model_version=model_ver,
            model_status="POLICY_OVERRIDE",
            data_source=data_source,
            features=None,
            window_id=window_id,
            data_age_sec=data_age_sec,
            latch_state="LATCHED",
        )

    peak_g = float(feat_list[0])
    feature_dict = dict(zip(FEATURE_NAMES, [float(v) for v in feat_list[:6]]))

    # Policy check c (out-of-range features)
    if peak_g > accel_range_g or peak_g < 0.0:
        return _format_response(
            classification="REVIEW_REQUIRED",
            score=None,
            confidence_status="out_of_range",
            decision="REVIEW_REQUIRED",
            requires_inspection=True,
            tray_action="CLOSED",
            release_gate_action="CLOSED_BLOCKED",
            explanation=f"Out-of-range acceleration feature ({peak_g:.2f}g outside 0..{accel_range_g}g range) — review required.",
            model_version=model_ver,
            model_status="OUT_OF_RANGE",
            data_source=data_source,
            features=feature_dict,
            window_id=window_id,
            data_age_sec=data_age_sec,
            latch_state="LATCHED",
        )

    # If evaluation report shows learned model does not beat baseline, stay on clearly labeled BASELINE_RULES
    mode_info = select_automation_mode()
    if mode_info["recommended_automation_mode"] == "BASELINE_RULES":
        return run_baseline_rules(
            feat_list[:6],
            window_id=window_id,
            data_age_sec=data_age_sec,
            data_source=data_source,
        )

    # Load real trained bundle — NO fake fallback if unavailable
    bundle, model_status, load_error = try_load_verified_model()
    if bundle is None:
        return _format_response(
            classification="REVIEW_REQUIRED",
            score=None,
            confidence_status="model_unavailable",
            decision="REVIEW_REQUIRED",
            requires_inspection=True,
            tray_action="CLOSED",
            release_gate_action="CLOSED_BLOCKED",
            explanation=f"Trained model bundle unavailable ({load_error}) — review required.",
            model_version=model_ver,
            model_status="MODEL_UNAVAILABLE",
            data_source=data_source,
            features=feature_dict,
            window_id=window_id,
            data_age_sec=data_age_sec,
            latch_state="LATCHED",
        )

    model = bundle["model"]
    classes = list(getattr(model, "classes_", bundle.get("classes", [])))
    bundle_version = str(bundle.get("version", model_ver))

    if np is not None:
        X = np.array([feat_list[:6]])
        probas = model.predict_proba(X)[0]
        pred_idx = int(np.argmax(probas))
    else:
        X = [feat_list[:6]]
        probas = list(model.predict_proba(X)[0])
        pred_idx = int(probas.index(max(probas)))

    pred_class = str(classes[pred_idx])
    pred_prob = float(probas[pred_idx])

    # POLICY RULE b: impact / rough score >= 0.80 -> latch INSPECTION_REQUIRED, OPEN_INSPECTION_TRAY, gate blocked
    if pred_class in ("IMPACT", "REPEATED_ROUGH_HANDLING") and pred_prob >= impact_min_score:
        return _format_response(
            classification=pred_class,
            score=pred_prob,
            confidence_status="uncalibrated",
            decision="INSPECTION_REQUIRED",
            requires_inspection=True,
            tray_action="OPEN_INSPECTION_TRAY",
            release_gate_action="CLOSED_BLOCKED",
            explanation=f"Unusual handling detected — inspection required. ({pred_class}, uncalibrated score: {pred_prob:.2f})",
            model_version=bundle_version,
            model_status=model_status,
            data_source=data_source,
            features=feature_dict,
            window_id=window_id,
            data_age_sec=data_age_sec,
            latch_state="LATCHED",
        )

    # POLICY RULE d: normal score >= 0.90 & complete valid history -> ELIGIBLE_FOR_RELEASE (no auto gate open)
    if pred_class == "NORMAL_HANDLING" and pred_prob >= normal_min_score:
        return _format_response(
            classification="NORMAL_HANDLING",
            score=pred_prob,
            confidence_status="uncalibrated",
            decision="ELIGIBLE_FOR_RELEASE",
            requires_inspection=False,
            tray_action="CLOSED",
            release_gate_action="CLOSED_LOCKED",
            explanation=f"Normal handling pattern observed (uncalibrated score: {pred_prob:.2f}). Eligible for release only upon explicit operator request.",
            model_version=bundle_version,
            model_status=model_status,
            data_source=data_source,
            features=feature_dict,
            window_id=window_id,
            data_age_sec=data_age_sec,
            latch_state="NONE",
        )

    # POLICY RULE c: uncertain class -> latch REVIEW_REQUIRED, no auto release
    return _format_response(
        classification="REVIEW_REQUIRED",
        score=pred_prob,
        confidence_status="uncalibrated",
        decision="REVIEW_REQUIRED",
        requires_inspection=True,
        tray_action="CLOSED",
        release_gate_action="CLOSED_BLOCKED",
        explanation=f"Uncertain handling class ({pred_class}, uncalibrated score: {pred_prob:.2f}) — review required.",
        model_version=bundle_version,
        model_status=model_status,
        data_source=data_source,
        features=feature_dict,
        window_id=window_id,
        data_age_sec=data_age_sec,
        latch_state="LATCHED",
    )
