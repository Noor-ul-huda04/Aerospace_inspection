# Model Card: D2 Aerospace Component Handling Inspection Classifier

## Model Overview
- **Model Name:** D2 Random Forest Handling Classifier
- **Version:** `d2_rf_v2.0.0`
- **Data Source:** `SYNTHETIC`
- **scikit-learn Version:** `1.2.1`
- **NumPy Version:** `<2.0.0` (`1.26.4`)
- **Architecture:** `RandomForestClassifier` (120 estimators, `max_depth=9`)
- **Task:** 3-class classification of D2 dummy aerospace case handling windows:
  1. `NORMAL_HANDLING` (routine carry and controlled rotation)
  2. `IMPACT` (controlled jolt on padded surface)
  3. `REPEATED_ROUGH_HANDLING` (repeated jolts, bumps, rattling)

## Feature Extraction (Shared 400 Hz Extractor)
Window: 400 Hz, 800 samples (`0.5 s` pre-trigger + `1.5 s` post-trigger), acceleration unit strictly `g`.
Features:
1. `peak_accel_g`: Peak dynamic acceleration magnitude (`g`)
2. `rms_accel_g`: RMS deviation from `1.0 g` gravity baseline (`g`)
3. `jerk_estimate_g_s`: Peak finite difference rate of acceleration `|d(mag)/dt|` (`g/s`)
4. `pulse_duration_sec`: Duration above `0.6 g` dynamic threshold (`s`)
5. `peak_count`: Count of distinct shock peaks `> 1.6 g`
6. `orientation_change_deg`: Net angular tilt change between pre- and post-trigger windows (`deg`)

## Synthetic Evaluation (Sealed 60/20/20 Whole-Session Split)
> **Notice (`data_source="SYNTHETIC"`):** The metrics below come from simulated 400 Hz synthetic waveforms and **must not be interpreted as physical hardware performance**. Sensor range, sample rate, and classifier recall/false-inspection rates must be validated with real padded-jolt hardware recordings via `GroupKFold` by session.

- **Primary Sealed Synthetic Test Accuracy:** 98.67% (296/300, 95% CI [96.62%, 99.48%])
- **Peak-g / Jerk Threshold Baseline Accuracy:** 78.33% (235/300, 95% CI [73.33%, 82.63%])
- **Recall (`IMPACT + REPEATED_ROUGH_HANDLING`, target >= 95%):** 98.00% (196/200, 95% CI [94.96%, 99.22%])
- **False Inspection Rate on `NORMAL_HANDLING` (target <= 5%):** 0.00% (0/100, 95% CI [0.00%, 3.70%])
- **Unknown / Review Required Rate:** 3.67% (11/300, 95% CI [2.06%, 6.44%])
- **High-Noise Synthetic Test Accuracy:** 99.33%
- **Changed Sensor Mounting (45°) Accuracy:** 96.00%
- **Average Inference Latency:** 8.681 ms
- **Scores:** Uncalibrated probabilities from Random Forest ensemble.
- **Automation Mode Selection (`select_automation_mode`):** If learned model test accuracy does not strictly exceed the peak-g/jerk baseline accuracy (or when collected runs have `< 3` sessions / runtime lacks `scikit-learn`), the station defaults to `BASELINE_RULES` (`score=null`, labeled `"baseline rule, not learned AI"`).
- **Collection Mode & Retrain:** Real 400 Hz runs recorded via Collection Mode (`"normal carry"`, `"padded jolt"`, `"rough handling"`) can be grouped and retrained with `npm run retrain` (`python3 scripts/retrain_from_collections.py`).
- **Disclaimer:** Demonstration design, not a certified aerospace inspection or safety system.

