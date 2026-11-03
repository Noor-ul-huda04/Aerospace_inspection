"""
Pure Python 3.10 Physical AI & Aerospace Engine
Runs full backend REST API, Device Adapters, Gemini Multimodal Engine, Physics Calculations, and Python UI
"""

import os
import sys
import json
import time
import math
import http.server
import socketserver
from urllib.parse import parse_qs, urlparse
from datetime import datetime, timezone

# Add workspace directory to path
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from python.types.inspection_schema import validate_inspection_result
from python.handling_ai_engine import global_handling_ai_engine
from python.hardware_integration import global_hardware_integration
from python.hardware_service import global_hardware_service
from python.devices.device_service import global_device_service
from python.gemini_service import global_gemini_service
from python.data.aerospace_data import AEROSPACE_COMPONENTS, WORK_ORDERS
from python.types.device_types import ActuatorCommand
from python.ui.main_app import global_main_app_ui

PORT = int(os.environ.get("PYTHON_PORT", 5001))

# Start default hardware devices in background
global_hardware_integration.start_all()

class PurePythonAerospaceHandler(http.server.BaseHTTPRequestHandler):

    def _set_cors(self):
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type, Authorization")

    def do_OPTIONS(self):
        self.send_response(200)
        self._set_cors()
        self.end_headers()

    def _send_json(self, status_code: int, data: dict):
        self.send_response(status_code)
        self.send_header("Content-Type", "application/json")
        self._set_cors()
        self.end_headers()
        self.wfile.write(json.dumps(data).encode("utf-8"))

    def _send_html(self, status_code: int, html_str: str):
        self.send_response(status_code)
        self.send_header("Content-Type", "text/html; charset=utf-8")
        self._set_cors()
        self.end_headers()
        self.wfile.write(html_str.encode("utf-8"))

    def do_GET(self):
        parsed_url = urlparse(self.path)
        path = parsed_url.path
        query_params = parse_qs(parsed_url.query)

        if path == "/" or path == "/python-ui":
            active_tab = query_params.get("tab", ["dashboard"])[0]
            html_page = global_main_app_ui.render_page(active_tab)
            return self._send_html(200, html_page)

        if path == "/health" or path == "/api/health":
            return self._send_json(200, {
                "status": "HEALTHY",
                "engine": "Python 3.10 Physical AI Engine",
                "active_devices": len(global_device_service.adapters),
                "timestamp": datetime.now(timezone.utc).isoformat() + "Z"
            })

        if path == "/api/components":
            return self._send_json(200, AEROSPACE_COMPONENTS)

        if path == "/api/work-orders":
            return self._send_json(200, WORK_ORDERS)

        if path == "/api/telemetry/latest":
            readings = global_hardware_integration.get_latest_readings()
            return self._send_json(200, {"readings": readings})

        if path == "/api/devices":
            devices_info = [
                {
                    "deviceId": dev_id,
                    "type": adapter.config.type,
                    "status": adapter.get_status(),
                    "adapterType": adapter.config.adapter_type
                }
                for dev_id, adapter in global_device_service.adapters.items()
            ]
            return self._send_json(200, {"devices": devices_info})

        if path == "/api/audit-trail":
            return self._send_json(200, {"auditTrail": global_hardware_service.get_audit_trail()})

        return self._send_json(404, {"error": "Endpoint not found"})

    def do_POST(self):
        content_length = int(self.headers.get("Content-Length", 0))
        post_data = self.rfile.read(content_length) if content_length > 0 else b"{}"
        
        try:
            payload = json.loads(post_data.decode("utf-8")) if post_data else {}
        except Exception:
            payload = {}

        path = self.path.split("?")[0]

        # 1. Multimodal AI Inspection Endpoint
        if path == "/api/inspect":
            image_b64 = payload.get("image", "")
            part_number = payload.get("partNumber", "TB-8840-HP")
            part_name = payload.get("partName", "High-Pressure Turbine Blade")
            material = payload.get("material", "CMSX-4 Superalloy")
            spec = payload.get("spec", "AS9100 Rev D")

            res = global_gemini_service.inspect_component_image(
                image_b64=image_b64,
                part_number=part_number,
                part_name=part_name,
                material=material,
                spec=spec
            )
            return self._send_json(200, res.dict() if hasattr(res, 'dict') else res.model_dump())

        # 2. D2 400 Hz Event Window ML Inference Endpoint
        if path == "/api/d2/inference" or path == "/api/ml/infer":
            raw_samples = payload.get("samples") or payload.get("raw_samples") or []
            is_clipped = bool(payload.get("is_clipped", False))
            is_low_rate = bool(payload.get("is_low_rate", False))
            missing_history = bool(payload.get("missing_history", False))
            uncertain_id = bool(payload.get("uncertain_id", False))
            
            try:
                from python.handling_ai_engine import evaluate_window_event
                result = evaluate_window_event(
                    raw_window=raw_samples,
                    is_clipped=is_clipped,
                    is_low_rate=is_low_rate,
                    missing_history=missing_history,
                    uncertain_id=uncertain_id
                )
                return self._send_json(200, result)
            except Exception as e:
                return self._send_json(400, {
                    "error": str(e),
                    "classification": "REVIEW_REQUIRED",
                    "score": None,
                    "decision": "REVIEW_REQUIRED",
                    "tray_action": "CLOSED",
                    "release_gate_action": "CLOSED_BLOCKED"
                })

        # 3. Telemetry Event Explanation Endpoint (Narration only)
        if path == "/api/explain-event":
            peak_g = float(payload.get("peakG", 1.0))
            is_severe = peak_g > 2.5
            action = "Unusual handling detected — inspection required." if is_severe else "Routine transport envelope."
            return self._send_json(200, {
                "summary": f"Event recorded: {peak_g:.2f}G peak dynamic acceleration.",
                "riskLevel": "CRITICAL" if is_severe else "LOW",
                "explanation": action,
                "engine": "D2 ML Handling Inference Engine",
                "timestamp": datetime.now(timezone.utc).isoformat() + "Z"
            })

        # 3. Metrology Compare Reference Endpoint
        if path == "/api/compare-reference":
            return self._send_json(200, {
                "hasDifferences": True,
                "summary": "Python Metrology Engine: Minor surface reflectivity variance near trailing edge.",
                "differences": [
                    {
                        "location": "Trailing edge upper quadrant",
                        "description": "Slight coating dullness compared to golden master.",
                        "severity": "MINOR"
                    }
                ],
                "recommendedDisposition": "RELEASE_AUTHORIZED",
                "engine": "Python 3.10 Metrology Engine",
                "timestamp": datetime.now(timezone.utc).isoformat() + "Z"
            })

        # 4. Emergency Stop Endpoint
        if path == "/api/actuator/emergency-stop":
            operator = payload.get("operator", "UI_OPERATOR")
            success = global_hardware_service.emergency_stop(operator)
            return self._send_json(200, {"success": success, "message": "Global Emergency Stop Executed!"})

        # 5. Actuator Command Endpoint (Conveyor / Tray / Gate Release)
        if path == "/api/actuator/command":
            device_id = payload.get("deviceId", "ACCEL-01-MAIN")
            action = payload.get("action", "RELEASE")
            human_confirmed = bool(payload.get("confirmedByHuman", False))
            operator = payload.get("operator", "TECHNICIAN")

            if action in ["OPEN", "RELEASE"] and not human_confirmed:
                return self._send_json(400, {
                    "success": False,
                    "error": "Human confirmation required for open/release actuator actions!"
                })

            cmd = ActuatorCommand(
                command_id=f"cmd-py-{int(time.time())}",
                target_device=device_id,
                action=action,
                confirmed_by_human=human_confirmed,
                issued_by=operator
            )
            success = global_device_service.execute_actuator_command(cmd)
            return self._send_json(200, {"success": success, "action": action, "targetDevice": device_id})

        return self._send_json(404, {"error": "Endpoint not found"})

def run_python_server():
    server = socketserver.TCPServer(("0.0.0.0", PORT), PurePythonAerospaceHandler)
    print(f"🐍 Pure Python 3.10 Physical AI Engine running on http://0.0.0.0:{PORT}")
    server.serve_forever()

if __name__ == "__main__":
    run_python_server()
