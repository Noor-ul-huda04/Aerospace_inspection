"""
API Bridge between Express server.ts and Python Backend Engine
Exposes real D2 Hardware capabilities:
- ESP32-WROOM-32 Controller Commands & Limit Switch Verification
- GAO 217030 BLE Gateway Ingestion & KKM S5 Telemetry
- Deterministic Rules Engine & Role-Gated Quarantine Clearance
- First-Class Component-to-Beacon Mapping Registry
- Gemini 3.8 Flash Multimodal Advisory Inspections
"""

import sys
import json
import os

# Add workspace root to python path
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from python.devices.hardware_adapters import global_hardware_manager, BEACON_REGISTRY
from python.database.db_manager import global_db_manager
from python.ai.gemini_engine import global_gemini_engine
from python.data.aerospace_data import AEROSPACE_COMPONENTS

def handle_get_station_hardware_status():
    return {"status": "SUCCESS", "station": global_hardware_manager.get_status()}

def handle_esp32_command(payload):
    action = payload.get("action", "HEARTBEAT")
    target = payload.get("target", "BOTH")
    operator_id = payload.get("operator_id", "OPERATOR")
    command_id = payload.get("command_id")
    res = global_hardware_manager.controller.send_command(action, target, operator_id=operator_id, command_id=command_id)
    return {"status": "SUCCESS" if res.get("success") else "ERROR", **res}

def handle_trigger_physical_estop(payload):
    pressed = bool(payload.get("pressed", True))
    global_hardware_manager.controller.trigger_physical_estop(pressed=pressed)
    return {
        "status": "SUCCESS",
        "physical_estop_active": global_hardware_manager.controller.physical_estop_active,
        "message": "Physical Emergency Stop triggered." if pressed else "Physical Emergency Stop released."
    }

def handle_clear_quarantine(payload):
    inspector_name = payload.get("inspector_name", "")
    badge_number = payload.get("badge_number", "")
    disposition = payload.get("disposition", "RELEASE_AUTHORIZED")
    reason_notes = payload.get("reason_notes", "")
    res = global_hardware_manager.clear_quarantine_by_inspector(
        inspector_name=inspector_name,
        badge_number=badge_number,
        disposition=disposition,
        reason_notes=reason_notes
    )
    return {"status": "SUCCESS" if res.get("success") else "ERROR", **res}

def handle_request_release(payload):
    operator_id = payload.get("operator_id", "OPERATOR")
    res = global_hardware_manager.request_component_release(operator_id=operator_id)
    return {"status": "SUCCESS" if res.get("success") else "ERROR", **res}

def handle_get_beacon_mappings():
    return {"status": "SUCCESS", "mappings": global_hardware_manager.get_beacon_mappings()}

def handle_assign_beacon(payload):
    beacon_mac = payload.get("beacon_mac", "")
    component_id = payload.get("component_id", "")
    component_name = payload.get("component_name", "Aerospace Component")
    part_number = payload.get("part_number", "PN-D2")
    res = global_hardware_manager.assign_beacon_to_component(beacon_mac, component_id, component_name, part_number)
    return {"status": "SUCCESS" if res.get("success") else "ERROR", **res}

def handle_unassign_beacon(payload):
    beacon_mac = payload.get("beacon_mac", "")
    res = global_hardware_manager.unassign_beacon(beacon_mac)
    return {"status": "SUCCESS" if res.get("success") else "ERROR", **res}

def handle_gao_upload(payload):
    res = global_hardware_manager.ingest_gao_upload(payload)
    return res

def handle_simulation_control(payload):
    scenario = payload.get("scenario", "NORMAL")
    global_hardware_manager.sim_adapter.set_scenario(scenario)
    return {
        "status": "SUCCESS",
        "scenario": scenario,
        "message": f"Simulation scenario '{scenario}' active on KKM S5."
    }

def handle_set_hardware_mode(payload):
    mode = payload.get("mode", "simulation")
    active_mode = global_hardware_manager.set_mode(mode)
    return {"status": "SUCCESS", "mode": active_mode}

def handle_get_hardware_bom():
    return {"status": "SUCCESS", "bom": global_hardware_manager.get_hardware_bom()}

def handle_gemini_analyze_event(payload):
    comp_id = payload.get("component_id", "COMP-TB88-001")
    comp_name = payload.get("component_name", "High-Pressure Turbine Blade")
    material = payload.get("material", "CMSX-4 Single-Crystal Superalloy")
    part_number = payload.get("part_number", "TB-8840-HP")
    peak_g = float(payload.get("peak_g", 3.82))
    peak_jerk = float(payload.get("peak_jerk", 14.2))
    tilt_deg = float(payload.get("tilt_deg", 18.5))

    analysis = global_gemini_engine.analyze_handling_shock(
        component_id=comp_id,
        component_name=comp_name,
        material=material,
        part_number=part_number,
        peak_g=peak_g,
        peak_jerk=peak_jerk,
        tilt_deg=tilt_deg
    )
    return {"status": "SUCCESS", "analysis": analysis}

def main():
    try:
        raw_input = sys.stdin.read().strip()
        payload = json.loads(raw_input) if raw_input else {}
        action = payload.get("bridge_action") or payload.get("action", "")

        if action == "get_station_hardware_status":
            result = handle_get_station_hardware_status()
        elif action == "esp32_command":
            result = handle_esp32_command(payload)
        elif action == "trigger_physical_estop":
            result = handle_trigger_physical_estop(payload)
        elif action == "clear_quarantine":
            result = handle_clear_quarantine(payload)
        elif action == "request_release":
            result = handle_request_release(payload)
        elif action == "get_beacon_mappings":
            result = handle_get_beacon_mappings()
        elif action == "assign_beacon":
            result = handle_assign_beacon(payload)
        elif action == "unassign_beacon":
            result = handle_unassign_beacon(payload)
        elif action == "gao_upload":
            result = handle_gao_upload(payload)
        elif action == "simulation_control":
            result = handle_simulation_control(payload)
        elif action == "set_hardware_mode":
            result = handle_set_hardware_mode(payload)
        elif action == "get_hardware_bom":
            result = handle_get_hardware_bom()
        elif action == "gemini_analyze_event":
            result = handle_gemini_analyze_event(payload)
        elif action in ["ml_infer", "infer_handling"]:
            from python.ml.inference import infer_event_window, run_ml_inference
            samples = payload.get("samples")
            features = payload.get("features")
            is_clipped = bool(payload.get("is_clipped", False))
            is_low_rate = bool(payload.get("is_low_rate", False))
            missing_history = bool(payload.get("missing_history", False))
            uncertain_id = bool(payload.get("uncertain_id", False))
            if samples:
                res = infer_event_window(samples, is_clipped=is_clipped, is_low_rate=is_low_rate, missing_history=missing_history, uncertain_id=uncertain_id)
            elif features:
                res = run_ml_inference(features, is_clipped=is_clipped, is_low_rate=is_low_rate, missing_history=missing_history, uncertain_id=uncertain_id)
            else:
                res = run_ml_inference([], is_clipped=is_clipped, is_low_rate=is_low_rate, missing_history=missing_history if not (is_clipped or is_low_rate) else False, uncertain_id=uncertain_id)
            result = {"status": "SUCCESS", "data": res, "result": res}
        elif action in ["vision_inspect", "inspect_component"]:
            from python.gemini_inspection import run_inspection
            result = run_inspection(payload)
            if isinstance(result, dict) and "status" not in result:
                result["status"] = "SUCCESS"
        elif action in ["vision_detect", "compare_reference"]:
            from python.compare_reference import run_compare_reference
            result = run_compare_reference(payload)
            if isinstance(result, dict) and "status" not in result:
                result["status"] = "SUCCESS"
        else:
            result = handle_get_station_hardware_status()

        print(json.dumps(result))
    except Exception as e:
        print(json.dumps({"error": str(e), "status": "ERROR"}))

if __name__ == "__main__":
    main()
