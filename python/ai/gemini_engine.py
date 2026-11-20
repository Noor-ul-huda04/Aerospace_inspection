"""
Optional Gemini Narration Engine for Logged D2 Handling Decisions
Strictly narrates already-logged telemetry & policy decisions for human operators.
Must NEVER issue hardware commands or make claims about microstructural damage,
fatigue, delamination, airworthiness, or AS9100 compliance.
"""

import os
import json
import urllib.request
from typing import Dict, Any, Optional
from datetime import datetime, timezone

GEMINI_API_KEY = os.environ.get("GEMINI_API_KEY", "")
DISCLAIMER = "Demonstration design, not a certified aerospace inspection or safety system."
FLAGGED_OPERATOR_MESSAGE = "Unusual handling detected — inspection required."


class GeminiHandlingEngine:
    """Optional operator narration of logged D2 handling decisions."""

    MODEL_NAME = "gemini-2.5-flash"

    def __init__(self, api_key: Optional[str] = None):
        self.api_key = api_key or GEMINI_API_KEY

    def analyze_handling_shock(
        self,
        component_id: str,
        component_name: str,
        material: str,
        part_number: str,
        peak_g: float,
        peak_jerk: float,
        tilt_deg: float,
        duration_ms: float = 120.0,
        rms_g: float = 1.45,
        heuristic_classification: str = "IMPACT",
        logged_decision: str = "INSPECTION_REQUIRED",
        event_id: str = "",
    ) -> Dict[str, Any]:
        is_severe = peak_g >= 2.5 or peak_jerk >= 12.0 or tilt_deg >= 45.0
        deterministic_risk = "CRITICAL" if is_severe else "MODERATE" if peak_g >= 1.8 else "LOW"
        deterministic_action = (
            f"{FLAGGED_OPERATOR_MESSAGE} Inspector sign-off is required before release."
            if (is_severe or peak_g >= 1.8 or logged_decision in ("INSPECTION_REQUIRED", "REVIEW_REQUIRED"))
            else "Handling metrics remained within nominal demonstration rig bounds. Release requires explicit operator request."
        )

        if not self.api_key:
            return self._build_deterministic_analysis(
                component_id,
                component_name,
                peak_g,
                peak_jerk,
                tilt_deg,
                deterministic_risk,
                deterministic_action,
                logged_decision,
                event_id,
            )

        prompt = f"""You are narrating a logged handling inspection decision on a tabletop engineering demonstration rig.
{DISCLAIMER}
Acceleration readings indicate whether inspection is required; NEVER claim microstructural damage, fatigue, delamination, bearing brinelling, airworthiness, or AS9100 compliance, and NEVER issue actuator commands.

[LOGGED EVENT RECORD]
- Event ID: {event_id or 'N/A'}
- Component ID: {component_id} ({component_name}, {part_number})
- Logged Policy Decision: {logged_decision}
- Handling Class: {heuristic_classification}
- Peak Acceleration Magnitude: {peak_g:.2f} g
- Peak Jerk Rate: {peak_jerk:.1f} g/s
- Tilt Change: {tilt_deg:.1f} deg
- Duration: {duration_ms} ms
- RMS Vibration: {rms_g} g

Return STRICT JSON matching this schema:
{{
  "summary": "Plain narration of the logged event metrics and policy state",
  "structuralRisk": "LOW" | "MODERATE" | "CRITICAL",
  "inspectionNote": "Brief note that acceleration indicates inspection required (not proof of damage)",
  "recommendedAction": "{FLAGGED_OPERATOR_MESSAGE}"
}}"""

        url = f"https://generativelanguage.googleapis.com/v1beta/models/{self.MODEL_NAME}:generateContent?key={self.api_key}"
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
            with urllib.request.urlopen(req, timeout=10) as response:
                res_data = json.loads(response.read().decode("utf-8"))
                text = res_data["candidates"][0]["content"]["parts"][0]["text"]
                parsed = json.loads(text)
                return {
                    "component_id": component_id,
                    "component_name": component_name,
                    "event_id": event_id,
                    "logged_decision": logged_decision,
                    "model_used": self.MODEL_NAME,
                    "narration_only": True,
                    "summary": parsed.get("summary", f"{FLAGGED_OPERATOR_MESSAGE} (Peak {peak_g:.2f}g, Jerk {peak_jerk:.1f}g/s)"),
                    "structuralRisk": parsed.get("structuralRisk", deterministic_risk),
                    "inspectionNote": parsed.get("inspectionNote", "Acceleration thresholds indicate inspection required, not proof of physical damage or airworthiness."),
                    "recommendedAction": deterministic_action,
                    "disclaimer": DISCLAIMER,
                    "is_live_ai": True,
                    "timestamp": datetime.now(timezone.utc).isoformat().replace("+00:00", "Z"),
                }
        except Exception:
            return self._build_deterministic_analysis(
                component_id,
                component_name,
                peak_g,
                peak_jerk,
                tilt_deg,
                deterministic_risk,
                deterministic_action,
                logged_decision,
                event_id,
            )

    def _build_deterministic_analysis(
        self,
        component_id: str,
        component_name: str,
        peak_g: float,
        peak_jerk: float,
        tilt_deg: float,
        risk: str,
        action: str,
        logged_decision: str,
        event_id: str,
    ) -> Dict[str, Any]:
        return {
            "component_id": component_id,
            "component_name": component_name,
            "event_id": event_id,
            "logged_decision": logged_decision,
            "model_used": f"{self.MODEL_NAME} (narration template fallback)",
            "narration_only": True,
            "summary": (
                f"{FLAGGED_OPERATOR_MESSAGE} Logged {peak_g:.2f} g peak acceleration, "
                f"{peak_jerk:.1f} g/s jerk, and {tilt_deg:.1f} deg tilt change. Decision: {logged_decision}."
            ),
            "structuralRisk": risk,
            "inspectionNote": "Measured acceleration indicates inspection is required on the dummy test case; it is not proof of physical damage or airworthiness.",
            "recommendedAction": action,
            "disclaimer": DISCLAIMER,
            "is_live_ai": False,
            "timestamp": datetime.now(timezone.utc).isoformat().replace("+00:00", "Z"),
        }


global_gemini_engine = GeminiHandlingEngine()
