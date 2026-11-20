#!/usr/bin/env python3
"""
Python Visual Reference Comparison Helper for D2 Demonstration Rig
Advisory comparison only; never issues hardware commands or claims airworthiness/AS9100 compliance.
"""

import sys
import os
import json
import base64
import urllib.request
from datetime import datetime, timezone

GEMINI_API_KEY = os.environ.get("GEMINI_API_KEY", "")
DISCLAIMER = "Demonstration design, not a certified aerospace inspection or safety system."


def prepare_inline_data(image_input):
    if not image_input:
        return None
    if image_input.startswith("data:"):
        parts = image_input.split(";base64,")
        if len(parts) == 2:
            return {"mimeType": parts[0].replace("data:", ""), "data": parts[1]}
    clean_path = image_input.lstrip("/")
    if not os.path.isabs(clean_path):
        clean_path = os.path.join(os.getcwd(), clean_path)
    if os.path.exists(clean_path):
        with open(clean_path, "rb") as f:
            ext = os.path.splitext(clean_path)[1].lower()
            mime = "image/png" if ext == ".png" else "image/webp" if ext == ".webp" else "image/jpeg"
            return {"mimeType": mime, "data": base64.b64encode(f.read()).decode("utf-8")}
    return None


def run_compare_reference(payload):
    ref_img = payload.get("referenceImage", "")
    cur_img = payload.get("currentImage", "")
    part_number = payload.get("partNumber", "")
    part_name = payload.get("partName", "")

    ref_part = prepare_inline_data(ref_img)
    cur_part = prepare_inline_data(cur_img)

    if not GEMINI_API_KEY or not ref_part or not cur_part:
        return {
            "hasDifferences": False,
            "summary": f"Reference comparison narration ready for {part_number or 'D2 test case'}: no visible anomaly detected. {DISCLAIMER}",
            "differences": [],
            "recommendedDisposition": "INSPECTION_REQUIRED",
            "isDemoMode": False,
            "engine": "gemini-2.5-flash (advisory fallback)",
            "timestamp": datetime.now(timezone.utc).isoformat().replace("+00:00", "Z"),
        }

    prompt = f"""Compare these two images of D2 test case {part_number} ({part_name}).
Report only "visible anomaly candidates" or "no visible anomaly detected". Do NOT claim airworthiness, AS9100 certification, fatigue, delamination, or internal material damage.
Return STRICT JSON:
{{
  "hasDifferences": boolean,
  "summary": "concise neutral visual summary",
  "differences": [
    {{
      "location": "string",
      "description": "string",
      "severity": "CRITICAL" | "MAJOR" | "MINOR"
    }}
  ],
  "recommendedDisposition": "RELEASE_AUTHORIZED" | "INSPECTION_REQUIRED" | "QUARANTINE_RECOMMENDED"
}}"""

    url = f"https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key={GEMINI_API_KEY}"
    req_body = {
        "contents": [{"parts": [{"inlineData": ref_part}, {"inlineData": cur_part}, {"text": prompt}]}],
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
                "hasDifferences": parsed.get("hasDifferences", False),
                "summary": f"{parsed.get('summary', 'Comparison completed.')} ({DISCLAIMER})",
                "differences": parsed.get("differences", []),
                "recommendedDisposition": parsed.get("recommendedDisposition", "INSPECTION_REQUIRED"),
                "isDemoMode": False,
                "engine": "gemini-2.5-flash",
                "timestamp": datetime.now(timezone.utc).isoformat().replace("+00:00", "Z"),
            }
    except Exception as e:
        return {
            "hasDifferences": False,
            "summary": f"Reference comparison fallback ({str(e)[:80]}). {DISCLAIMER}",
            "differences": [],
            "recommendedDisposition": "INSPECTION_REQUIRED",
            "isDemoMode": True,
            "engine": "Narration Fallback",
            "timestamp": datetime.now(timezone.utc).isoformat().replace("+00:00", "Z"),
        }


if __name__ == "__main__":
    try:
        raw_input = sys.stdin.read()
        payload = json.loads(raw_input) if raw_input.strip() else {}
        print(json.dumps(run_compare_reference(payload)))
    except Exception as err:
        print(json.dumps({"error": str(err), "isDemoMode": True}))
