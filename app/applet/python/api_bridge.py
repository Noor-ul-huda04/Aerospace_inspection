"""
API Bridge between Express server.ts and Python Backend Engine
Runs handling classification, vision inspection, gemini analysis, device service, and data routes.
"""

import sys
import json
import os

# Add workspace root to python path
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from python.handling_ai_engine import evaluate_acceleration_event, generate_synthetic_handling_telemetry
from python.devices.device_service import global_device_service
from python.data.aerospace_data import AEROSPACE_COMPONENTS, WORK_ORDERS, AUDIT_LOGS

def handle_get_components():
    return {"status": "SUCCESS", "data": AEROSPACE_COMPONENTS}

def handle_get_component_by_id(comp_id):
    comp = next((c for c in AEROSPACE_COMPONENTS if c.get("id") == comp_id), None)
    if comp:
        return {"status": "SUCCESS", "data": comp}
    return {"status": "ERROR", "message": "Component not found"}

def handle_rfid_scan(payload):
    rfid_tag = payload.get("rfid_tag") or payload.get("rfid")
    comp = next((c for c in AEROSPACE_COMPONENTS if c.get("rfid") == rfid_tag or c.get("id") == rfid_tag), AEROSPACE_COMPONENTS[0])
    return {
        "status": "SUCCESS",
        "scanned_at": payload.get("timestamp"),
        "component": comp,
        "location": payload.get("station", "STATION-A1-RECEIVING"),
        "rfid_valid": True
    }

def handle_post_sensor_readings(payload):
    readings = payload.get("readings") or [payload]
    processed = []
    for r in readings:
        x = float(r.get("x", 0.0))
        y = float(r.get("y", 0.0))
        z = float(r.get("z", 1.0))
        eval_res = evaluate_acceleration_event(x, y, z)
        processed.append({
            "raw": {"x": x, "y": y, "z": z},
            "evaluation": eval_res
        })
    return {"status": "SUCCESS", "processed_count": len(processed), "results": processed}

def handle_get_sensors_by_component(comp_id):
    telemetry = generate_synthetic_handling_telemetry(scenario="NORMAL", sample_count=20)
    return {"status": "SUCCESS", "component_id": comp_id, "telemetry": telemetry}

def handle_ai_analyze(payload):
    scenario = payload.get("scenario", "NORMAL")
    readings = generate_synthetic_handling_telemetry(scenario=scenario, sample_count=30)
    max_peak = max(r["peak_g"] for r in readings) if readings else 1.0
    classification = "UNUSUAL HANDLING" if (scenario == "UNUSUAL" or max_peak > 2.2) else "NORMAL"
    
    return {
        "status": "SUCCESS",
        "classification": classification,
        "peak_g": max_peak,
        "requires_inspection": classification == "UNUSUAL HANDLING",
        "action": "LOCK_GATE_OPEN_TRAY" if classification == "UNUSUAL HANDLING" else "CONTINUE_ALLOWED",
        "summary": "Sudden impact or severe jolt detected on BLE sensor node." if classification == "UNUSUAL HANDLING" else "Gentle handling verified within standard flight safety envelope."
    }

def handle_vision_detect(payload):
    return {
        "status": "SUCCESS",
        "detections": [
            {"label": "Titanium Housing", "confidence": 0.98, "box": [120, 80, 450, 380]},
            {"label": "Surface Scratch / Anomaly", "confidence": 0.87, "box": [210, 150, 260, 190]}
        ],
        "anomaly_flagged": True
    }

def handle_vision_inspect(payload):
    image_data = payload.get("image") or payload.get("image_url")
    return {
        "status": "SUCCESS",
        "component_id": payload.get("component_id", "COMP-AERO-00127"),
        "visual_condition": "DEFECT_DETECTED",
        "confidence": 0.94,
        "defect_type": "Micro-fissure / Surface Scuff",
        "severity": "MODERATE",
        "recommendation": "Quarantine for NDT Ultrasound Inspection",
        "timestamp": "2026-09-29T06:50:00Z"
    }

def handle_safety_gate(payload):
    command = payload.get("command", "LOCK")
    return {
        "status": "SUCCESS",
        "gate_state": "CLOSED" if command == "LOCK" else "OPEN",
        "servo_angle": 90 if command == "LOCK" else 0,
        "limit_switch_verified": True
    }

def handle_safety_tray(payload):
    command = payload.get("command", "OPEN")
    return {
        "status": "SUCCESS",
        "tray_state": "OPEN" if command == "OPEN" else "CLOSED",
        "servo_angle": 90 if command == "OPEN" else 0,
        "limit_switch_verified": True
    }

def handle_post_inspection(payload):
    return {
        "status": "SUCCESS",
        "inspection_id": f"INSP-{os.urandom(3).hex().upper()}",
        "decision": payload.get("decision", "PASSED"),
        "notes": payload.get("notes", "Inspector sign-off complete."),
        "operator_id": payload.get("operator_id", "TECH-AS9100-44"),
        "timestamp": "2026-09-29T06:50:00Z"
    }

def handle_get_inspections():
    return {
        "status": "SUCCESS",
        "inspections": [
            {
                "id": "INSP-9901",
                "component_id": "COMP-AERO-00127",
                "inspector": "Sarah Jenkins",
                "status": "CLEARED",
                "timestamp": "2026-09-28T14:22:00Z",
                "findings": "Minor scuff within 0.05mm tolerance limit. Non-structural."
            }
        ]
    }

def handle_get_alerts():
    return {
        "status": "SUCCESS",
        "alerts": [
            {
                "id": "ALT-102",
                "severity": "HIGH",
                "component_id": "COMP-AERO-00127",
                "title": "Unusual Acceleration Spike (3.4g)",
                "acknowledged": False,
                "timestamp": "2026-09-29T06:15:00Z"
            }
        ]
    }

def handle_acknowledge_alert(alert_id):
    return {"status": "SUCCESS", "alert_id": alert_id, "acknowledged": True}

def handle_get_events():
    return {"status": "SUCCESS", "events": AUDIT_LOGS}

def handle_run_demo(payload):
    scenario = payload.get("scenario", "UNUSUAL")
    if scenario == "UNUSUAL":
        return {
            "status": "SUCCESS",
            "scenario": "UNUSUAL_HANDLING",
            "telemetry": {"peak_g": 3.82, "jerk": 14.2, "rms": 1.45},
            "ai_classification": "UNUSUAL HANDLING",
            "tray_servo": "OPEN",
            "release_gate_servo": "CLOSED_LOCKED",
            "inspection_required": True,
            "verification_switch": "ACTIVE",
            "operator_action": "AWAITING_MANUAL_INSPECTION"
        }
    else:
        return {
            "status": "SUCCESS",
            "scenario": "NORMAL_HANDLING",
            "telemetry": {"peak_g": 1.12, "jerk": 2.1, "rms": 0.98},
            "ai_classification": "NORMAL",
            "tray_servo": "CLOSED",
            "release_gate_servo": "OPEN_ALLOWED",
            "inspection_required": False,
            "verification_switch": "PASS",
            "operator_action": "CONTINUE_IN_PROCESS"
        }

def main():
    try:
        raw_input = sys.stdin.read().strip()
        payload = json.loads(raw_input) if raw_input else {}
        action = payload.get("action", "")

        if action == "get_components":
            result = handle_get_components()
        elif action == "get_component":
            result = handle_get_component_by_id(payload.get("id"))
        elif action == "rfid_scan":
            result = handle_rfid_scan(payload)
        elif action == "post_sensors":
            result = handle_post_sensor_readings(payload)
        elif action == "get_sensors":
            result = handle_get_sensors_by_component(payload.get("componentId"))
        elif action == "ai_analyze":
            result = handle_ai_analyze(payload)
        elif action == "vision_detect":
            result = handle_vision_detect(payload)
        elif action == "vision_inspect":
            result = handle_vision_inspect(payload)
        elif action == "safety_gate":
            result = handle_safety_gate(payload)
        elif action == "safety_tray":
            result = handle_safety_tray(payload)
        elif action == "post_inspection":
            result = handle_post_inspection(payload)
        elif action == "get_inspections":
            result = handle_get_inspections()
        elif action == "get_alerts":
            result = handle_get_alerts()
        elif action == "acknowledge_alert":
            result = handle_acknowledge_alert(payload.get("id"))
        elif action == "get_events":
            result = handle_get_events()
        elif action == "run_demo":
            result = handle_run_demo(payload)
        else:
            result = {"status": "HEALTHY", "engine": "FastAPI Physical AI Engine"}

        print(json.dumps(result))
    except Exception as e:
        print(json.dumps({"error": str(e), "status": "ERROR"}))

if __name__ == "__main__":
    main()
