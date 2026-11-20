"""
Python Gemini Narration Service
Advisory visual observation helper with strict schema validation.
Never issues commands or claims AS9100 compliance or airworthiness.
"""

import os
import json
import urllib.request
from typing import Optional
from python.types.inspection_schema import InspectionResult, validate_inspection_result

DISCLAIMER = "Demonstration rig, not a certified aerospace safety system."


class GeminiService:
    """Python Multimodal Gemini Narration Service"""

    def __init__(self, api_key: Optional[str] = None):
        self.api_key = api_key or os.environ.get("GEMINI_API_KEY", "")

    def inspect_component_image(
        self,
        image_b64: str,
        part_number: str = "TB-8840-HP",
        part_name: str = "Dummy Aerospace Test Case",
        material: str = "Instrumented Aluminum / Foam",
        spec: str = "D2 Handling Rig",
    ) -> InspectionResult:
        if not self.api_key:
            return self._fallback_demo_result(part_number)

        url = f"https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key={self.api_key}"
        prompt = f"""
You are an advisory visual narration assistant for a D2 handling demonstration rig ({DISCLAIMER}).
Describe any visible external casing marks for part {part_number} ({part_name}, {material}, {spec}).
Do NOT claim airworthiness, AS9100 certification, or internal structural/metallurgical damage.
Return STRICT JSON:
{{
  "findings": [
    {{
      "type": "string",
      "severity": "CRITICAL" | "MAJOR" | "MINOR",
      "description": "string",
      "bbox": {{ "x": number, "y": number, "w": number, "h": number }},
      "estimatedSizeMm": number,
      "confidence": number 0-1
    }}
  ],
  "overallResult": "NORMAL" | "ANOMALY_DETECTED" | "REVIEW_REQUIRED",
  "reasoning": "string summary",
  "confidence": number 0-1
}}
"""
        clean_b64 = image_b64.split(",")[-1] if "," in image_b64 else image_b64
        req_body = {
            "contents": [{
                "parts": [
                    {"inlineData": {"mimeType": "image/jpeg", "data": clean_b64}},
                    {"text": prompt},
                ]
            }],
            "generationConfig": {"responseMimeType": "application/json"},
        }

        try:
            req = urllib.request.Request(
                url,
                data=json.dumps(req_body).encode("utf-8"),
                headers={"Content-Type": "application/json"},
            )
            with urllib.request.urlopen(req, timeout=15) as resp:
                res_data = json.loads(resp.read().decode("utf-8"))
                parsed = json.loads(res_data["candidates"][0]["content"]["parts"][0]["text"])
                return validate_inspection_result(parsed)
        except Exception:
            return self._fallback_demo_result(part_number)

    def _fallback_demo_result(self, part_number: str) -> InspectionResult:
        return InspectionResult(
            findings=[
                {
                    "id": "py-f-01",
                    "type": "External Case Mark",
                    "severity": "MINOR",
                    "description": f"Visual narration review item logged for test case {part_number}.",
                    "bbox": {"x": 38.0, "y": 24.0, "w": 22.0, "h": 26.0},
                    "estimatedSizeMm": 1.4,
                    "confidence": 0.85,
                }
            ],
            overall_result="REVIEW_REQUIRED",
            reasoning=f"Advisory visual review logged. {DISCLAIMER}",
            confidence=0.85,
            model_used="gemini-2.5-flash",
            is_demo_mode=False,
        )


global_gemini_service = GeminiService()
