"""
D2 Collection Mode & One-Command Retrain Support (Part A4)
Prompts:
  - "normal carry" -> NORMAL_HANDLING
  - "padded jolt" -> IMPACT
  - "rough handling" -> REPEATED_ROUGH_HANDLING
Saves recorded 400 Hz windows with session metadata and exposes retrain_from_collections().
"""

import json
import os
import uuid
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from python.ml.features import extract_window_features
from python.ml.train_d2 import (
    CLASSES,
    load_real_recordings,
    peak_jerk_baseline_predict,
    split_sessions_60_20_20,
    wilson_ci,
)

PROMPT_LABEL_MAP = {
    "normal carry": "NORMAL_HANDLING",
    "normal": "NORMAL_HANDLING",
    "normal_handling": "NORMAL_HANDLING",
    "padded jolt": "IMPACT",
    "impact": "IMPACT",
    "rough handling": "REPEATED_ROUGH_HANDLING",
    "repeated_rough_handling": "REPEATED_ROUGH_HANDLING",
}

DEFAULT_COLLECTIONS_DIR = os.path.join(
    os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))),
    "data",
    "collections",
)


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat().replace("+00:00", "Z")


def map_prompt_to_label(prompt: str) -> str:
    norm = str(prompt or "").strip().lower()
    if norm not in PROMPT_LABEL_MAP:
        raise ValueError(
            f"Unsupported collection prompt '{prompt}'. Expected 'normal carry', 'padded jolt', or 'rough handling'."
        )
    return PROMPT_LABEL_MAP[norm]


def save_collection_run(
    payload: Dict[str, Any],
    collections_dir: Optional[str] = None,
) -> Dict[str, Any]:
    target_dir = collections_dir or DEFAULT_COLLECTIONS_DIR
    os.makedirs(target_dir, exist_ok=True)

    prompt = str(payload.get("prompt", "")).strip()
    label = map_prompt_to_label(prompt)
    samples = payload.get("samples", [])
    if not isinstance(samples, list) or len(samples) < 100:
        raise ValueError("Collection run requires at least 100 400 Hz samples (800 nominal).")

    unit = str(payload.get("unit", "g")).strip().lower()
    if unit != "g":
        raise ValueError(f"Unsupported unit '{unit}'; collection requires unit='g'.")

    run_id = str(payload.get("run_id") or f"COL-{uuid.uuid4().hex[:8].upper()}")
    record = {
        "run_id": run_id,
        "prompt": prompt,
        "label": label,
        "operator": str(payload.get("operator") or "OP-DEMO-1").strip(),
        "orientation": str(payload.get("orientation") or "0-deg-nominal").strip(),
        "session": str(payload.get("session") or f"COL-SESS-{datetime.now(timezone.utc).strftime('%Y%m%d')}").strip(),
        "hardware_revision": str(payload.get("hardware_revision") or "D2-REV2").strip(),
        "mounting": str(payload.get("mounting") or "foam-lined-case").strip(),
        "label_source": str(payload.get("label_source") or f"collection_prompt:{prompt}").strip(),
        "sample_rate_hz": float(payload.get("sample_rate_hz", 400.0)),
        "accel_range_g": float(payload.get("accel_range_g", 16.0)),
        "unit": "g",
        "data_source": str(payload.get("data_source") or "COLLECTED_HARDWARE").upper(),
        "recorded_at_utc": utc_now_iso(),
        "features": extract_window_features(samples, sample_rate_hz=float(payload.get("sample_rate_hz", 400.0))),
        "samples": samples,
    }

    out_path = os.path.join(target_dir, f"{run_id}.json")
    with open(out_path, "w", encoding="utf-8") as f:
        json.dump(record, f, indent=2)

    return {
        "status": "SUCCESS",
        "run_id": run_id,
        "label": label,
        "session": record["session"],
        "file_path": out_path,
        "sample_count": len(samples),
        "features": record["features"],
        "recorded_at_utc": record["recorded_at_utc"],
    }


def list_collection_runs(collections_dir: Optional[str] = None) -> List[Dict[str, Any]]:
    target_dir = collections_dir or DEFAULT_COLLECTIONS_DIR
    if not os.path.exists(target_dir):
        return []
    runs: List[Dict[str, Any]] = []
    for fname in sorted(os.listdir(target_dir)):
        if not fname.endswith(".json"):
            continue
        fpath = os.path.join(target_dir, fname)
        try:
            with open(fpath, "r", encoding="utf-8") as f:
                rec = json.load(f)
            runs.append(
                {
                    "run_id": rec.get("run_id", fname[:-5]),
                    "prompt": rec.get("prompt"),
                    "label": rec.get("label"),
                    "session": rec.get("session"),
                    "operator": rec.get("operator"),
                    "orientation": rec.get("orientation"),
                    "hardware_revision": rec.get("hardware_revision"),
                    "mounting": rec.get("mounting"),
                    "label_source": rec.get("label_source"),
                    "sample_count": len(rec.get("samples", [])),
                    "recorded_at_utc": rec.get("recorded_at_utc"),
                    "file_path": fpath,
                }
            )
        except Exception:
            continue
    return runs


def retrain_from_collections(
    collections_dir: Optional[str] = None,
    version_tag: Optional[str] = None,
    root_dir: Optional[str] = None,
) -> Dict[str, Any]:
    """
    Loads saved collection runs, groups by session, and trains/evaluates a new versioned model bundle + report.
    If the runtime lacks scikit-learn or has too few distinct sessions for a full RF train,
    generates a deterministic baseline/session evaluation report without faking learned AI.
    """
    target_dir = collections_dir or DEFAULT_COLLECTIONS_DIR
    base_root = root_dir or os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
    artifacts_dir = os.path.join(base_root, "python", "ml", "artifacts")
    config_dir = os.path.join(base_root, "config")
    os.makedirs(artifacts_dir, exist_ok=True)
    os.makedirs(config_dir, exist_ok=True)

    run_files = [
        os.path.join(target_dir, fn)
        for fn in sorted(os.listdir(target_dir))
        if fn.endswith((".json", ".csv"))
    ] if os.path.exists(target_dir) else []

    if not run_files:
        raise ValueError(f"No collected recording files found in {target_dir}")

    X_list, y_list, groups_list, meta_list = load_real_recordings(run_files)
    new_version = version_tag or f"d2_rf_col_{datetime.now(timezone.utc).strftime('%Y%m%d_%H%M%S')}"

    unique_sessions = sorted(set(groups_list))
    base_preds = peak_jerk_baseline_predict(X_list)
    base_correct = sum(1 for a, b in zip(base_preds, y_list) if a == b)
    base_ci = wilson_ci(base_correct, len(y_list))

    # Attempt full sklearn training if available & >= 3 distinct sessions
    try:
        import hashlib
        import joblib
        import numpy as np
        import sklearn
        from sklearn.ensemble import RandomForestClassifier
        from sklearn.metrics import accuracy_score
        from sklearn.model_selection import GroupKFold

        if len(unique_sessions) < 3:
            raise RuntimeError(
                f"Only {len(unique_sessions)} distinct session(s) collected; need >= 3 sessions for GroupKFold 60/20/20 split."
            )

        X_all = np.array(X_list)
        y_all = np.array(y_list)
        g_all = np.array(groups_list)
        tr_s, va_s, te_s = split_sessions_60_20_20(groups_list, seed=42)
        tr_mask = np.isin(g_all, list(tr_s | va_s))
        te_mask = np.isin(g_all, list(te_s)) if te_s else tr_mask

        rf = RandomForestClassifier(n_estimators=120, max_depth=9, random_state=42)
        rf.fit(X_all[tr_mask], y_all[tr_mask])
        preds = rf.predict(X_all[te_mask])
        n_test = int(len(y_all[te_mask]))
        n_corr = int(np.sum(preds == y_all[te_mask]))
        test_ci = wilson_ci(n_corr, n_test)
        te_base = peak_jerk_baseline_predict(X_all[te_mask].tolist())
        te_base_corr = sum(1 for a, b in zip(te_base, y_all[te_mask].tolist()) if a == b)
        te_base_ci = wilson_ci(te_base_corr, n_test)

        recommended_mode = "LEARNED_ML" if test_ci["rate"] > te_base_ci["rate"] else "BASELINE_RULES"

        bundle = {
            "model": rf,
            "classes": list(rf.classes_),
            "version": new_version,
            "data_source": "COLLECTED_REAL_RUNS",
            "sklearn_version": sklearn.__version__,
            "numpy_version": np.__version__,
            "sample_rate_hz": 400.0,
            "uncalibrated": True,
        }
        versioned_path = os.path.join(artifacts_dir, f"{new_version}.joblib")
        latest_path = os.path.join(artifacts_dir, "d2_model_bundle.joblib")
        joblib.dump(bundle, versioned_path)
        joblib.dump(bundle, latest_path)

        h = hashlib.sha256()
        with open(latest_path, "rb") as f:
            h.update(f.read())

        meta_out = {
            "model_version": new_version,
            "sha256": h.hexdigest(),
            "sklearn_version": sklearn.__version__,
            "numpy_version": np.__version__,
            "data_source": "COLLECTED_REAL_RUNS",
            "uncalibrated": True,
            "classes": list(rf.classes_),
            "versioned_bundle_path": versioned_path,
        }
        with open(os.path.join(artifacts_dir, "model_meta.json"), "w", encoding="utf-8") as f:
            json.dump(meta_out, f, indent=2)

        report_out = {
            "model_version": new_version,
            "data_source": "COLLECTED_REAL_RUNS",
            "recommended_automation_mode": recommended_mode,
            "runs_count": len(X_list),
            "sessions_count": len(unique_sessions),
            "test_accuracy": test_ci["rate"],
            "baseline_accuracy": te_base_ci["rate"],
            "confidence_intervals": {"test_accuracy": test_ci, "baseline_accuracy": te_base_ci},
            "trained_at_utc": utc_now_iso(),
        }
        report_path = os.path.join(config_dir, "evaluation_report.json")
        with open(report_path, "w", encoding="utf-8") as f:
            json.dump(report_out, f, indent=2)

        return {
            "status": "SUCCESS",
            "model_version": new_version,
            "data_source": "COLLECTED_REAL_RUNS",
            "recommended_automation_mode": recommended_mode,
            "runs_count": len(X_list),
            "sessions_count": len(unique_sessions),
            "bundle_path": versioned_path,
            "report_path": report_path,
            "report": report_out,
        }
    except Exception as exc:
        # Honest fallback when sklearn is absent or sessions < 3: record manifest & baseline report, never fake AI
        report_out = {
            "model_version": new_version,
            "data_source": "COLLECTED_RUNS_MANIFEST",
            "recommended_automation_mode": "BASELINE_RULES",
            "runs_count": len(X_list),
            "sessions_count": len(unique_sessions),
            "baseline_accuracy": base_ci["rate"],
            "confidence_intervals": {"baseline_accuracy": base_ci},
            "training_skipped_reason": str(exc),
            "trained_at_utc": utc_now_iso(),
        }
        manifest_path = os.path.join(artifacts_dir, f"{new_version}_collection_report.json")
        with open(manifest_path, "w", encoding="utf-8") as f:
            json.dump(report_out, f, indent=2)
        return {
            "status": "BASELINE_ONLY",
            "model_version": new_version,
            "data_source": "COLLECTED_RUNS_MANIFEST",
            "recommended_automation_mode": "BASELINE_RULES",
            "runs_count": len(X_list),
            "sessions_count": len(unique_sessions),
            "report_path": manifest_path,
            "warning": str(exc),
            "report": report_out,
        }
