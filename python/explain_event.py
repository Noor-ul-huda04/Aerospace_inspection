#!/usr/bin/env python3
"""
Python Accelerometer Telemetry & Shock Specialist Reasoning
conforming to AS9100 Rev D Mechanical Stress Specifications
"""

import sys
import os
import json
import urllib.request
from datetime import datetime

GEMINI_API_KEY = os.environ.get("GEMINI_API_KEY", "")

def run_explain_event(payload):
    peak_g = payload.get("peakG", 1.0)
    peak_jerk = payload.get("peakJerk", 0.0)
    tilt_change_deg = payload.get("tiltChangeDeg", 0.0)
    duration_ms = payload.get("durationMs", 150)
    rms_vibration = payload.get("rmsVibration", 0.1)
    classification = payload.get("classification", "UNKNOWN")

    is_severe = peak_g > 2.5 or peak_jerk > 12.0 or tilt_change_deg > 45
    is_moderate = peak_g > 1.8 or peak_jerk > 7.0 or tilt_change_deg > 20

    rule_risk = "CRITICAL" if is_severe else "MODERATE" if is_moderate else "LOW"
    rule_action = (
        "Mandatory quarantine and ultrasonic non-destructive testing (NDT)."
        if is_severe else
        "Dimensional verification and superficial visual inspection recommended."
        if is_moderate else
        "Routine transport parameters. Flight component release permitted."
    )

    if not GEMINI_API_KEY:
        return {
            "summary": f"Python Physics Engine registered {peak_g:.2f}G peak acceleration shock with {peak_jerk:.1f} G/s jerk.",
            "riskLevel": rule_risk,
            "potentialDamage": "Risk of internal stress fracture or bearing raceway brinelling." if is_severe else "Vibration within design limit.",
            "recommendedAction": rule_action,
            "ruleFallbackUsed": True,
            "engine": "Python 3 Physics Engine",
            "timestamp": datetime.utcnow().isoformat() + "Z"
        }

    prompt = f"""You are an aerospace mechanical shock & vibration stress specialist.
Analyze this handling telemetry event recorded on flight hardware transport tray:
- Peak Acceleration: {peak_g} G
- Peak Jerk: {peak_jerk} G/s
- Tilt Delta: {tilt_change_deg} degrees
- Shock Duration: {duration_ms} ms
- RMS Vibration: {rms_vibration} G
- Heuristic Classifier: {classification}

Evaluate structural and calibration risk to flight-critical hardware.
Return STRICT JSON:
{{
  "summary": "one concise sentence explaining physical occurrence",
  "riskLevel": "LOW" | "MODERATE" | "CRITICAL",
  "potentialDamage": "technical description of potential microstructural risk",
  "recommendedAction": "clear quality inspector action"
}}"""

    url = f"https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent?key={GEMINI_API_KEY}"
    req_body = {
        "contents": [{"parts": [{"text": prompt}]}],
        "generationConfig": {"responseMimeType": "application/json"}
    }

    try:
        req = urllib.request.Request(
            url,
            data=json.dumps(req_body).encode("utf-8"),
            headers={"Content-Type": "application/json"}
        )
        with urllib.request.urlopen(req, timeout=8) as response:
            res_data = json.loads(response.read().decode("utf-8"))
            text = res_data["candidates"][0]["content"]["parts"][0]["text"]
            parsed = json.loads(text)
            return {
                "summary": parsed.get("summary", f"Registered {peak_g:.2f}G impact event."),
                "riskLevel": parsed.get("riskLevel", rule_risk),
                "potentialDamage": parsed.get("potentialDamage", "Impact shock event detected."),
                "recommendedAction": parsed.get("recommendedAction", rule_action),
                "ruleFallbackUsed": False,
                "engine": "Gemini 2.5 via Python 3",
                "timestamp": datetime.utcnow().isoformat() + "Z"
            }
    except Exception:
        return {
            "summary": f"Python Physics Fallback: {peak_g:.2f}G shock registered.",
            "riskLevel": rule_risk,
            "potentialDamage": "Impact envelope exceeded nominal transport parameter.",
            "recommendedAction": rule_action,
            "ruleFallbackUsed": True,
            "engine": "Python 3 Physics Engine",
            "timestamp": datetime.utcnow().isoformat() + "Z"
        }

if __name__ == "__main__":
    try:
        raw_input = sys.stdin.read()
        payload = json.loads(raw_input) if raw_input.strip() else {}
        result = run_explain_event(payload)
        print(json.dumps(result))
    except Exception as err:
        print(json.dumps({"error": str(err), "ruleFallbackUsed": True}))
