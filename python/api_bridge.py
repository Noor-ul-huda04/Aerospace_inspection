"""
API Bridge between Express server.ts and Python Backend Engine
Exposes D2 Hardware & Policy capabilities:
- 400 Hz event-window ingestion (ingest_event_window)
- ESP32-WROOM-32 explicit set-state Controller Commands & Limit Switch Verification
- GAO 217030 BLE Gateway Ingestion & KKM S5 Telemetry (low-rate identity/battery/tilt only)
- Deterministic Rules Engine & Role-Gated Quarantine Clearance / Session Reset
- Single Active Component-to-Beacon Mapping Registry
- Gemini Advisory Narration of Logged Decisions (never issues commands)
"""

import sys
import json
import os
import base64

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from python.devices.hardware_adapters import global_hardware_manager, LOW_RATE_WARNING
from python.ai.gemini_engine import global_gemini_engine
from python.ml.collection import (
    save_collection_run,
    list_collection_runs,
    retrain_from_collections,
)
from python.ml.inference import (
    get_policy_config,
    infer_event_window,
    run_ml_inference,
    run_baseline_rules,
    select_automation_mode,
)


def handle_get_station_hardware_status():
    return {"status": "SUCCESS", "station": global_hardware_manager.get_status()}


def handle_esp32_command(payload):
    action = payload.get("action", "HEARTBEAT")
    target = payload.get("target", "BOTH")
    operator_id = payload.get("operator_id", "OPERATOR")
    command_id = payload.get("command_id")
    target_state = payload.get("target_state")
    expires_at = payload.get("expires_at")
    issued_at_utc = payload.get("issued_at_utc")
    ttl_sec = payload.get("ttl_sec")
    res = global_hardware_manager.controller.send_command(
        action,
        target,
        operator_id=operator_id,
        command_id=command_id,
        target_state=target_state,
        expires_at=expires_at,
        issued_at_utc=issued_at_utc,
        ttl_sec=ttl_sec,
        quarantine_latched=global_hardware_manager.quarantine_latched,
    )
    return {"status": "SUCCESS" if res.get("success") else "ERROR", **res}


def handle_trigger_physical_estop(payload):
    pressed = bool(payload.get("pressed", True))
    global_hardware_manager.controller.trigger_physical_estop(pressed=pressed)
    global_hardware_manager._persist_state()
    return {
        "status": "SUCCESS",
        "physical_estop_active": global_hardware_manager.controller.physical_estop_active,
        "message": "Physical Emergency Stop triggered." if pressed else "Physical Emergency Stop released.",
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
        reason_notes=reason_notes,
    )
    return {"status": "SUCCESS" if res.get("success") else "ERROR", **res}


def handle_request_release(payload):
    operator_id = payload.get("operator_id", "OPERATOR")
    command_id = payload.get("command_id")
    res = global_hardware_manager.request_component_release(operator_id=operator_id, command_id=command_id)
    return {"status": "SUCCESS" if res.get("success") else "ERROR", **res}


def handle_get_beacon_mappings():
    return {"status": "SUCCESS", "mappings": global_hardware_manager.get_beacon_mappings()}


def handle_assign_beacon(payload):
    beacon_mac = payload.get("beacon_mac", "")
    component_id = payload.get("component_id", "")
    component_name = payload.get("component_name", "Aerospace Dummy Case")
    part_number = payload.get("part_number", "PN-D2")
    res = global_hardware_manager.assign_beacon_to_component(beacon_mac, component_id, component_name, part_number)
    return {"status": "SUCCESS" if res.get("success") else "ERROR", **res}


def handle_unassign_beacon(payload):
    beacon_mac = payload.get("beacon_mac", "")
    res = global_hardware_manager.unassign_beacon(beacon_mac)
    return {"status": "SUCCESS" if res.get("success") else "ERROR", **res}


def handle_gao_upload(payload):
    return global_hardware_manager.ingest_gao_upload(payload)


def handle_ingest_event_window(payload):
    return global_hardware_manager.ingest_event_window(payload)


def handle_simulation_control(payload):
    scenario = payload.get("scenario", "NORMAL")
    global_hardware_manager.sim_adapter.set_scenario(scenario)
    return {
        "status": "SUCCESS",
        "scenario": scenario,
        "message": f"Simulation scenario '{scenario}' active on KKM S5 ({LOW_RATE_WARNING}).",
    }


def handle_set_hardware_mode(payload):
    mode = payload.get("mode", "simulation")
    active_mode = global_hardware_manager.set_mode(mode)
    return {"status": "SUCCESS", "mode": active_mode}


def handle_get_hardware_bom():
    return {"status": "SUCCESS", "bom": global_hardware_manager.get_hardware_bom()}


def handle_gemini_analyze_event(payload):
    comp_id = payload.get("component_id", "COMP-TB88-001")
    comp_name = payload.get("component_name", "High-Pressure Turbine Blade Dummy Case")
    material = payload.get("material", "Instrumented Aluminum / Foam-Lined Dummy Case")
    part_number = payload.get("part_number", "TB-8840-HP")
    peak_g = float(payload.get("peak_g", 3.82))
    peak_jerk = float(payload.get("peak_jerk", 14.2))
    tilt_deg = float(payload.get("tilt_deg", 18.5))
    logged_decision = str(payload.get("logged_decision", "INSPECTION_REQUIRED"))
    event_id = str(payload.get("event_id", ""))

    analysis = global_gemini_engine.analyze_handling_shock(
        component_id=comp_id,
        component_name=comp_name,
        material=material,
        part_number=part_number,
        peak_g=peak_g,
        peak_jerk=peak_jerk,
        tilt_deg=tilt_deg,
        logged_decision=logged_decision,
        event_id=event_id,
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
        elif action == "clear_quarantine" or action == "reset_session":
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
        elif action == "ingest_event_window":
            result = handle_ingest_event_window(payload)
        elif action == "get_event_logs":
            result = {"status": "SUCCESS", "event_logs": list(global_hardware_manager.event_logs)}
        elif action == "get_policy_config":
            result = {
                "status": "SUCCESS",
                "policy": get_policy_config(),
                "automation_mode": select_automation_mode(),
            }
        elif action == "camera_status":
            result = {"status": "SUCCESS", "camera": global_hardware_manager.camera_service.get_status()}
        elif action == "camera_configure":
            cam_status = global_hardware_manager.camera_service.configure(
                source=payload.get("source"),
                usb_device_index=payload.get("usb_device_index"),
                stream_url=payload.get("stream_url"),
                simulated_scenario=payload.get("simulated_scenario"),
                camera_online=payload.get("camera_online"),
            )
            global_hardware_manager._persist_state()
            result = {"status": "SUCCESS", "camera": cam_status}
        elif action == "camera_capture_reference":
            comp_id = payload.get("component_id", "COMP-TB88-001")
            sess_id = payload.get("session_id") or global_hardware_manager.session_id
            ref = global_hardware_manager.camera_service.capture_reference_frame(comp_id, sess_id)
            global_hardware_manager._persist_state()
            result = {"status": "SUCCESS", "reference_frame": ref}
        elif action == "camera_inspect":
            result = {
                "status": "SUCCESS",
                **global_hardware_manager.run_automatic_camera_inspection(
                    event_id=payload.get("event_id"),
                    component_id=payload.get("component_id"),
                    interval_sec=float(payload.get("interval_sec", 0.15)),
                    operator_confirmed=bool(payload.get("operator_confirmed", False)),
                    scenario_override=payload.get("scenario_override"),
                ),
            }
        elif action == "collection_record":
            result = save_collection_run(payload)
        elif action == "collection_list":
            result = {"status": "SUCCESS", "runs": list_collection_runs()}
        elif action == "collection_retrain":
            result = retrain_from_collections(version_tag=payload.get("version_tag"))
        elif action == "get_event_report":
            event_id = str(payload.get("event_id", ""))
            fmt = str(payload.get("format", "json")).lower()
            out = global_hardware_manager.get_event_report(event_id, fmt=fmt)
            if fmt == "pdf":
                result = {"status": "SUCCESS", "format": "pdf", "pdf_base64": base64.b64encode(out).decode("ascii")}
            else:
                result = {"status": "SUCCESS", "format": "json", "report": out}
        elif action == "run_scripted_cycles":
            cycles = int(payload.get("cycles", 1))
            interval_sec = float(payload.get("interval_sec", 0.0))
            result = global_hardware_manager.run_scripted_cycles(cycles=cycles, interval_sec=interval_sec)
        elif action == "run_fault_injection":
            fault_id = payload.get("fault_id")
            result = global_hardware_manager.run_fault_injection_suite(fault_id=fault_id)
        elif action == "baseline_rules_infer":
            raw_or_feats = payload.get("samples") or payload.get("features") or []
            res = run_baseline_rules(
                raw_or_feats,
                window_id=payload.get("window_id"),
                data_age_sec=payload.get("data_age_sec"),
            )
            result = {"status": "SUCCESS", "data": res, "result": res}
        elif action == "simulation_control":
            result = handle_simulation_control(payload)
        elif action == "set_hardware_mode":
            result = handle_set_hardware_mode(payload)
        elif action == "get_hardware_bom":
            result = handle_get_hardware_bom()
        elif action == "gemini_analyze_event":
            result = handle_gemini_analyze_event(payload)
        elif action in ("ml_infer", "infer_handling"):
            samples = payload.get("samples")
            features = payload.get("features")
            is_clipped = bool(payload.get("is_clipped", False))
            is_low_rate = bool(payload.get("is_low_rate", False))
            missing_history = bool(payload.get("missing_history", False))
            uncertain_id = bool(payload.get("uncertain_id", False))
            window_id = payload.get("window_id")
            data_age_sec = payload.get("data_age_sec")
            if samples:
                res = infer_event_window(
                    samples,
                    is_clipped=is_clipped,
                    is_low_rate=is_low_rate,
                    missing_history=missing_history,
                    uncertain_id=uncertain_id,
                    window_id=window_id,
                    data_age_sec=data_age_sec,
                )
            elif features:
                res = run_ml_inference(
                    features,
                    is_clipped=is_clipped,
                    is_low_rate=is_low_rate,
                    missing_history=missing_history,
                    uncertain_id=uncertain_id,
                    window_id=window_id,
                    data_age_sec=data_age_sec,
                )
            else:
                res = run_ml_inference(
                    [],
                    is_clipped=is_clipped,
                    is_low_rate=is_low_rate,
                    missing_history=missing_history if not (is_clipped or is_low_rate) else False,
                    uncertain_id=uncertain_id,
                    window_id=window_id,
                    data_age_sec=data_age_sec,
                )
            result = {"status": "SUCCESS", "data": res, "result": res}
        elif action in ("vision_inspect", "inspect_component"):
            from python.gemini_inspection import run_inspection

            result = run_inspection(payload)
            if isinstance(result, dict) and "status" not in result:
                result["status"] = "SUCCESS"
        elif action in ("vision_detect", "compare_reference"):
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
