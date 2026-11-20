#!/usr/bin/env python3
"""
Optional Narration Helper for Logged Handling Events on the D2 Demonstration Rig
Must never issue commands or claim microstructural damage, fatigue, delamination, or airworthiness.
"""

import sys
import os
import json
import urllib.request
from datetime import datetime, timezone

GEMINI_API_KEY = os.environ.get("GEMINI_API_KEY", "")
DISCLAIMER = "Demonstration design, not a certified aerospace inspection or safety system."
FLAGGED_MSG = "Unusual handling detected — inspection required."


def run_explain_event(payload):
    peak_g = float(payload.get("peakG", 1.0))
    peak_jerk = float(payload.get("peakJerk", 0.0))
    tilt_change_deg = float(payload.get("tiltChangeDeg", 0.0))
    duration_ms = float(payload.get("durationMs", 150))
    rms_vibration = float(payload.get("rmsVibration", 0.1))
    classification = str(payload.get("classification", "REVIEW_REQUIRED"))
    logged_decision = str(payload.get("decision", "INSPECTION_REQUIRED"))

    is_severe = peak_g >= 2.5 or peak_jerk >= 12.0 or tilt_change_deg >= 45.0
    is_moderate = peak_g >= 1.8 or peak_jerk >= 7.0 or tilt_change_deg >= 20.0

    rule_risk = "CRITICAL" if is_severe else "MODERATE" if is_moderate else "LOW"
    rule_action = (
        f"{FLAGGED_MSG} Case remains held until inspector sign-off."
        if (is_severe or is_moderate or logged_decision in ("INSPECTION_REQUIRED", "REVIEW_REQUIRED"))
        else "Handling window within nominal rig bounds; operator release requires explicit request."
    )

    if not GEMINI_API_KEY:
        return {
            "summary": f"{FLAGGED_MSG} Peak {peak_g:.2f} g, jerk {peak_jerk:.1f} g/s, tilt {tilt_change_deg:.1f} deg.",
            "riskLevel": rule_risk,
            "potentialDamage": "Acceleration indicates inspection required on the dummy test case, not proof of physical damage or airworthiness.",
            "recommendedAction": rule_action,
            "ruleFallbackUsed": True,
            "disclaimer": DISCLAIMER,
            "engine": "Logged Policy Narration Template",
            "timestamp": datetime.now(timezone.utc).isoformat().replace("+00:00", "Z"),
        }

    prompt = f"""Narrate this already-logged handling event on a tabletop demonstration rig ({DISCLAIMER}).
- Logged Policy Decision: {logged_decision}
- Classification: {classification}
- Peak Acceleration: {peak_g} g
- Peak Jerk: {peak_jerk} g/s
- Tilt Delta: {tilt_change_deg} deg
- Duration: {duration_ms} ms
- RMS Vibration: {rms_vibration} g

Do NOT claim microstructural damage, fatigue, delamination, bearing brinelling, airworthiness, or issue actuator commands.
Return STRICT JSON:
{{
  "summary": "one sentence summarizing the logged event metrics and decision",
  "riskLevel": "LOW" | "MODERATE" | "CRITICAL",
  "potentialDamage": "note that acceleration indicates inspection required rather than proof of damage",
  "recommendedAction": "{FLAGGED_MSG}"
}}"""

    url = f"https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key={GEMINI_API_KEY}"
    req_body = {
        "contents": [{"parts": [{"text": prompt}]}],
        "generationConfig": {"responseMimeType": "application/json"},
    }

    try:
        req = urllib.request.Request(
            url,
            data=json.dumps(req_body).encode("utf-8"),
            headers={"Content-Type": "application/json"},
        )
        with urllib.request.urlopen(req, timeout=8) as response:
            res_data = json.loads(response.read().decode("utf-8"))
            parsed = json.loads(res_data["candidates"][0]["content"]["parts"][0]["text"])
            return {
                "summary": parsed.get("summary", f"{FLAGGED_MSG} ({peak_g:.2f}g event)."),
                "riskLevel": parsed.get("riskLevel", rule_risk),
                "potentialDamage": "Acceleration indicates inspection required, not proof of damage or airworthiness.",
                "recommendedAction": rule_action,
                "ruleFallbackUsed": False,
                "disclaimer": DISCLAIMER,
                "engine": "gemini-2.5-flash",
                "timestamp": datetime.now(timezone.utc).isoformat().replace("+00:00", "Z"),
            }
    except Exception:
        return {
            "summary": f"{FLAGGED_MSG} Peak {peak_g:.2f} g logged.",
            "riskLevel": rule_risk,
            "potentialDamage": "Acceleration indicates inspection required, not proof of damage or airworthiness.",
            "recommendedAction": rule_action,
            "ruleFallbackUsed": True,
            "disclaimer": DISCLAIMER,
            "engine": "Logged Policy Narration Template",
            "timestamp": datetime.now(timezone.utc).isoformat().replace("+00:00", "Z"),
        }


if __name__ == "__main__":
    try:
        raw_input = sys.stdin.read()
        payload = json.loads(raw_input) if raw_input.strip() else {}
        print(json.dumps(run_explain_event(payload)))
    except Exception as err:
        print(json.dumps({"error": str(err), "ruleFallbackUsed": True}))
