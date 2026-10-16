"""
API Bridge between Express server.ts and Python Backend Engine
Integrates:
- GAO 217030 BLE Gateway & KKM S5 Beacons
- Modular Hardware Abstraction Layer (Simulator & Real Gateway)
- Gemini 3.8 Flash Multimodal AI Engine
- PostgreSQL Database & AS9100 Rev D Traceability Engine
"""

import sys
import json
import os

# Add workspace root to python path
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from python.handling_ai_engine import evaluate_acceleration_event, generate_synthetic_handling_telemetry
from python.devices.hardware_adapters import global_hardware_manager, BEACON_REGISTRY
from python.database.db_manager import global_db_manager
from python.ai.gemini_engine import global_gemini_engine
from python.data.aerospace_data import AEROSPACE_COMPONENTS, WORK_ORDERS, AUDIT_LOGS

def handle_get_components():
    return {"status": "SUCCESS", "data": AEROSPACE_COMPONENTS}

def handle_get_component_by_id(comp_id):
    comp = next((c for c in AEROSPACE_COMPONENTS if c.get("id") == comp_id), None)
    if comp:
        return {"status": "SUCCESS", "data": comp}
    return {"status": "ERROR", "message": "Component not found"}

def handle_get_gateway_status():
    return {"status": "SUCCESS", "data": global_hardware_manager.get_status()}

def handle_set_hardware_mode(payload):
    mode = payload.get("mode", "simulation")
    active_mode = global_hardware_manager.set_mode(mode)
    return {"status": "SUCCESS", "mode": active_mode}

def handle_simulation_control(payload):
    scenario = payload.get("scenario", "NORMAL")
    global_hardware_manager.sim_adapter.set_scenario(scenario)
    return {
        "status": "SUCCESS",
        "scenario": scenario,
        "message": f"Simulation scenario '{scenario}' active on KKM S5 beacons."
    }

def handle_gao_upload(payload):
    normalized = global_hardware_manager.real_adapter.parse_k_sensor_payload(payload)
    for record in normalized:
        global_db_manager.insert_telemetry(record.to_dict())
    return {
        "status": "SUCCESS",
        "gateway_mac": global_hardware_manager.real_adapter.gateway_mac,
        "records_processed": len(normalized),
        "beacons": [r.beacon_mac for r in normalized]
    }

def handle_get_devices():
    devices = []
    for mac, meta in BEACON_REGISTRY.items():
        latest = global_hardware_manager.latest_telemetry.get(mac)
        devices.append({
            "mac": mac,
            "component_id": meta["component_id"],
            "component_name": meta["component_name"],
            "part_number": meta["part_number"],
            "material": meta["material"],
            "spec": meta["spec"],
            "battery_pct": latest.battery_pct if latest else 95,
            "rssi": latest.rssi if latest else -64,
            "latest_magnitude_g": latest.magnitude_g if latest else 1.0,
            "latest_jerk": latest.jerk_g_per_sec if latest else 0.5,
            "quality": latest.quality if latest else "EXCELLENT",
            "is_simulated": latest.is_simulated if latest else True
        })
    return {"status": "SUCCESS", "devices": devices}

def handle_get_device_telemetry(payload):
    mac = payload.get("mac", "C3:44:88:A1:01:92")
    records = [r for r in global_hardware_manager.telemetry_history if r.get("beacon_mac") == mac]
    return {
        "status": "SUCCESS",
        "beacon_mac": mac,
        "count": len(records),
        "telemetry": records[-60:]
    }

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

def handle_post_inspection(payload):
    insp_id = f"INSP-{os.urandom(3).hex().upper()}"
    record = {
        "id": insp_id,
        "component_id": payload.get("component_id", "COMP-TB88-001"),
        "inspector_id": payload.get("inspector_id", "TECH-AS9100-44"),
        "disposition": payload.get("disposition", "PASSED_RELEASE_AUTHORIZED"),
        "findings": payload.get("findings", "Dimensional and ultrasonic checks nominal. Release authorized."),
        "as9100_signoff": True,
        "timestamp": payload.get("timestamp") or "2026-10-08T21:50:00Z"
    }
    global_db_manager.record_inspection_disposition(record)
    return {"status": "SUCCESS", "inspection": record}

def handle_get_db_status():
    return {"status": "SUCCESS", "db": global_db_manager.get_status()}

def handle_get_db_schema():
    schema_path = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "schema.sql")
    if os.path.exists(schema_path):
        with open(schema_path, "r", encoding="utf-8") as f:
            content = f.read()
    else:
        content = "-- Schema file not found"
    return {"status": "SUCCESS", "schema": content}

def handle_safety_tray(payload):
    action = payload.get("action", "CLOSE").upper()
    operator_id = payload.get("operator_id", "OPERATOR")
    open_tray = (action in ["OPEN", "ACTUATE"])
    res = global_hardware_manager.actuate_tray(open_tray=open_tray, operator_id=operator_id)
    return {"status": "SUCCESS", **res}

def handle_safety_gate(payload):
    action = payload.get("action", "LOCK").upper()
    operator_id = payload.get("operator_id", "OPERATOR")
    human_confirmed = payload.get("human_confirmed", True)
    open_gate = (action in ["OPEN", "UNLOCK", "RELEASE"])
    res = global_hardware_manager.actuate_gate(open_gate=open_gate, operator_id=operator_id, human_confirmed=human_confirmed)
    return {"status": "SUCCESS" if res.get("success") else "ERROR", **res}

def handle_get_hardware_bom():
    return {"status": "SUCCESS", "bom": global_hardware_manager.get_hardware_bom()}

def handle_get_station_hardware_status():
    return {"status": "SUCCESS", "station": global_hardware_manager.get_status()}

def handle_execute_sequence(payload):
    scenario = payload.get("scenario", "UNUSUAL")
    res = global_hardware_manager.execute_live_sequence(scenario)
    return {"status": "SUCCESS", **res}

def handle_run_demo(payload):
    scenario = payload.get("scenario", "UNUSUAL").upper()
    return handle_execute_sequence({"scenario": scenario})

def main():
    try:
        raw_input = sys.stdin.read().strip()
        payload = json.loads(raw_input) if raw_input else {}
        action = payload.get("bridge_action") or payload.get("action", "")

        if action == "get_components":
            result = handle_get_components()
        elif action == "get_component":
            result = handle_get_component_by_id(payload.get("id"))
        elif action == "get_gateway_status":
            result = handle_get_gateway_status()
        elif action == "get_station_hardware_status":
            result = handle_get_station_hardware_status()
        elif action == "get_hardware_bom":
            result = handle_get_hardware_bom()
        elif action == "set_hardware_mode":
            result = handle_set_hardware_mode(payload)
        elif action == "simulation_control":
            result = handle_simulation_control(payload)
        elif action == "gao_upload":
            result = handle_gao_upload(payload)
        elif action == "safety_tray":
            result = handle_safety_tray(payload)
        elif action == "safety_gate":
            result = handle_safety_gate(payload)
        elif action == "execute_handling_sequence":
            result = handle_execute_sequence(payload)
        elif action == "get_devices":
            result = handle_get_devices()
        elif action == "get_device_telemetry":
            result = handle_get_device_telemetry(payload)
        elif action == "gemini_analyze_event":
            result = handle_gemini_analyze_event(payload)
        elif action == "post_inspection":
            result = handle_post_inspection(payload)
        elif action == "get_db_status":
            result = handle_get_db_status()
        elif action == "get_db_schema":
            result = handle_get_db_schema()
        elif action == "get_alerts":
            result = {"status": "SUCCESS", "alerts": [
                {
                    "id": "ALT-102",
                    "severity": "CRITICAL",
                    "component_id": "COMP-TB88-001",
                    "title": "Impact Shock Limit Exceeded (3.82G)",
                    "beacon_mac": "C3:44:88:A1:01:92",
                    "acknowledged": False,
                    "timestamp": "2026-10-08T21:45:00Z"
                }
            ]}
        elif action == "get_events":
            result = {"status": "SUCCESS", "events": global_db_manager.audit_logs}
        elif action == "run_demo":
            result = handle_run_demo(payload)
        else:
            result = {
                "status": "HEALTHY",
                "service": "FastAPI Aerospace Hardware & AI Platform",
                "hardware_mode": global_hardware_manager.mode,
                "gateway": "GAO 217030 BLE Gateway"
            }

        print(json.dumps(result))
    except Exception as e:
        print(json.dumps({"error": str(e), "status": "ERROR"}))

if __name__ == "__main__":
    main()
