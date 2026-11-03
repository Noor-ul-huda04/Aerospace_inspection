# Model Card: D2 Aerospace Component Handling Inspection AI

## Model Overview
- **Model Name:** D2 Random Forest Handling Classifier
- **Version:** d2_rf_v2.0.0
- **scikit-learn Version:** 1.2.1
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
- **Primary Sealed Test Accuracy:** 98.67%
- **Threshold Baseline Accuracy:** 33.33%
- **Detection Rate (Impact + Rough):** 98.00%
- **False Inspection Rate (Normal):** 0.00%
- **Unknown / Review Required Rate:** 3.67%
- **Second Test (High Noise) Accuracy:** 99.33%
- **Third Test (Changed Mounting 45°) Accuracy:** 96.00%
- **Average Inference Latency:** 8.681 ms
- **Scores:** Uncalibrated probabilities from Random Forest ensemble.
