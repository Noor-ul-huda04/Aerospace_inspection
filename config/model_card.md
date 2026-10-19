# Model Card: D2 Aerospace Component Handling Inspection AI

## Model Overview
- **Model Name:** D2 Random Forest Handling Classifier
- **Version:** d2_rf_v1.1.0
- **Architecture:** scikit-learn RandomForestClassifier (120 estimators)
- **Task:** Multi-class classification of aerospace component handling events into `NORMAL_HANDLING`, `IMPACT`, `REPEATED_ROUGH_HANDLING`.
- **Status:** Demonstration rig. Not a certified aerospace or airworthiness system. Scores are uncalibrated.

## Input Features (400 Hz event window: 0.5s before, 1.5s after trigger)
1. Peak acceleration (g)
2. RMS acceleration (g)
3. Jerk estimate (g/s)
4. Pulse duration (sec)
5. Peak count
6. Orientation change (deg)

## Quantitative Performance Metrics (Computed dynamically)
- **Test Accuracy:** 100.00%
- **Baseline Accuracy:** 71.67%
- **Anomaly Detection Rate (Impact + Rough):** 100.00%
- **False Inspection Rate (Normal):** 0.00%
- **Unknown Rate:** 0.00%
- **Average Latency:** 6.382 ms
