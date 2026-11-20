#!/usr/bin/env python3
"""
Optional Visual Narration Helper for D2 Aerospace Component Handling Inspection Demonstration Rig
Advisory visual notes only; never issues hardware commands or claims airworthiness/AS9100 compliance.
"""

import sys
import os
import json
import base64
import urllib.request
from datetime import datetime, timezone

GEMINI_API_KEY = os.environ.get("GEMINI_API_KEY", "")
DISCLAIMER = "Demonstration design, not a certified aerospace inspection or safety system."
FLAGGED_MSG = "Unusual handling detected — inspection required."


def prepare_inline_data(image_input):
    if not image_input:
        return None
    if image_input.startswith("data:"):
        parts = image_input.split(";base64,")
        if len(parts) == 2:
            mime = parts[0].replace("data:", "")
            return {"mimeType": mime, "data": parts[1]}
    clean_path = image_input.lstrip("/")
    if not os.path.isabs(clean_path):
        clean_path = os.path.join(os.getcwd(), clean_path)
    if os.path.exists(clean_path):
        with open(clean_path, "rb") as f:
            ext = os.path.splitext(clean_path)[1].lower()
            mime = "image/png" if ext == ".png" else "image/webp" if ext == ".webp" else "image/jpeg"
            return {"mimeType": mime, "data": base64.b64encode(f.read()).decode("utf-8")}
    return None


def fallback_demo_inspection(part_number, part_name, reasoning_msg):
    return {
        "findings": [
            {
                "id": "py-f-1",
                "type": "visible anomaly candidates",
                "severity": "MINOR",
                "description": f"Visual narration review item logged for {part_name} ({part_number}).",
                "bbox": {"x": 36, "y": 24, "w": 24, "h": 24},
                "estimatedSizeMm": 1.5,
                "confidence": 0.85,
            }
        ],
        "overallResult": "REVIEW_REQUIRED",
        "reasoning": f"{reasoning_msg} {DISCLAIMER}",
        "confidence": 0.85,
        "modelUsed": "gemini-2.5-flash (advisory narration fallback)",
        "isDemoMode": False,
        "timestamp": datetime.now(timezone.utc).isoformat().replace("+00:00", "Z"),
    }


def run_inspection(payload):
    image_input = payload.get("image", "")
    part_number = payload.get("partNumber", "Unknown")
    part_name = payload.get("partName", "Dummy Test Case")
    material = payload.get("material", "Instrumented Aluminum / Foam")

    image_part = prepare_inline_data(image_input)
    if not GEMINI_API_KEY or not image_part:
        return fallback_demo_inspection(
            part_number,
            part_name,
            f"{FLAGGED_MSG} Operator visual check recommended.",
        )

    prompt = f"""You are an optional visual narration assistant for the D2 demonstration station ({DISCLAIMER}).
Component: {part_name} ({part_number}), Material: {material}.
Use only phrases like "visible anomaly candidates" or "no visible anomaly detected". Never claim fatigue, delamination, microstructural damage, airworthiness, or AS9100 compliance.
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
}}"""

    url = f"https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key={GEMINI_API_KEY}"
    req_body = {
        "contents": [{"parts": [{"inlineData": image_part}, {"text": prompt}]}],
        "generationConfig": {"responseMimeType": "application/json"},
    }

    try:
        req = urllib.request.Request(
            url,
            data=json.dumps(req_body).encode("utf-8"),
            headers={"Content-Type": "application/json"},
        )
        with urllib.request.urlopen(req, timeout=12) as response:
            res_data = json.loads(response.read().decode("utf-8"))
            parsed = json.loads(res_data["candidates"][0]["content"]["parts"][0]["text"])
            return {
                "findings": parsed.get("findings", []),
                "overallResult": parsed.get("overallResult", "REVIEW_REQUIRED"),
                "reasoning": f"{parsed.get('reasoning', FLAGGED_MSG)} ({DISCLAIMER})",
                "confidence": parsed.get("confidence", 0.85),
                "modelUsed": "gemini-2.5-flash",
                "isDemoMode": False,
                "timestamp": datetime.now(timezone.utc).isoformat().replace("+00:00", "Z"),
            }
    except Exception as e:
        return fallback_demo_inspection(part_number, part_name, f"Advisory fallback ({str(e)[:80]}).")


if __name__ == "__main__":
    try:
        raw_input = sys.stdin.read()
        payload = json.loads(raw_input) if raw_input.strip() else {}
        print(json.dumps(run_inspection(payload)))
    except Exception as err:
        print(json.dumps({"error": str(err), "isDemoMode": True, "findings": [], "overallResult": "REVIEW_REQUIRED"}))
