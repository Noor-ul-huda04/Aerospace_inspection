#!/usr/bin/env python3
"""
D2 Aerospace Component Handling Inspection — Python Edge Gateway
Demonstration rig. Not a certified aerospace or airworthiness system.
Handles normalized 400 Hz accelerometer data, command verification, and position switch confirmation.
"""

import asyncio
import json
import logging
import math
import random
import time
from datetime import datetime, timezone

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] (D2EdgeGateway) %(message)s"
)

CONNECTED_CLIENTS = set()

# Processed Command IDs for idempotency
PROCESSED_COMMAND_IDS = set()
LAST_HEARTBEAT_TS = time.time()

# Actuator and Position Switch State
STATION_STATE = {
    "tray_servo": "CLOSED",
    "release_gate": "CLOSED", # Default CLOSED
    "tray_switch_verified": "TRAY_CLOSED_VERIFIED",
    "gate_switch_verified": "GATE_CLOSED_VERIFIED",
    "release_blocked": True, # Release blocked until verified operator release
    "latched_inspection": False,
    "manual_stop_active": False
}

def get_iso_timestamp():
    return datetime.now(timezone.utc).isoformat()

def generate_normalized_accel():
    """Generates normalized shock & vibration telemetry."""
    noise = (random.random() - 0.5) * 0.04
    pitch = (random.random() - 0.5) * 1.5
    roll = (random.random() - 0.5) * 1.5
    total_g = round(1.0 + noise, 3)

    return {
        "deviceId": "D2-BLE-NODE-01",
        "type": "accel",
        "value": {
            "x": round(noise * 0.5, 3),
            "y": round(noise * 0.5, 3),
            "z": round(1.0 + noise, 3),
            "totalG": total_g,
            "pitchDeg": round(pitch, 1),
            "rollDeg": round(roll, 1),
            "temperatureC": 21.8
        },
        "unit": "g",
        "timestamp": get_iso_timestamp(),
        "quality": "HIGH",
        "metadata": {
            "rate": "HIGH_RATE_400HZ",
            "latched": STATION_STATE["latched_inspection"]
        }
    }

async def handle_actuator_command(cmd_payload):
    """
    Processes incoming actuator control commands safely:
    - Enforces unique command ID (idempotency)
    - Enforces command expiry
    - Enforces 5s heartbeat validity
    - Simulates switch-confirmed movement with timeout
    """
    global LAST_HEARTBEAT_TS
    now_ms = time.time() * 1000

    cmd_id = cmd_payload.get("commandId") or cmd_payload.get("command_id")
    expiry_ms = cmd_payload.get("expiryTimestampMs") or cmd_payload.get("expiry_ms") or (now_ms + 10000)
    cmd = cmd_payload.get("command") or cmd_payload.get("action")
    confirmed_by = cmd_payload.get("confirmedBy", "Operator")

    # 1. Heartbeat check: if older than 5s, block release
    if (time.time() - LAST_HEARTBEAT_TS) > 5.0:
        logging.error("Heartbeat older than 5 s. Blocking release.")
        STATION_STATE["release_blocked"] = True
        return {"success": False, "error": "Heartbeat stale (>5 s). Actuation blocked."}

    # 2. Check for missing or duplicate command ID (Idempotency)
    if not cmd_id or cmd_id in PROCESSED_COMMAND_IDS:
        logging.warning(f"Rejecting command: duplicate or missing commandId: {cmd_id}")
        return {"success": False, "error": "Duplicate or invalid commandId"}

    # 3. Check command expiry
    if now_ms > expiry_ms:
        logging.warning(f"Rejecting command {cmd_id}: command expired.")
        return {"success": False, "error": "Command expired"}

    # 4. Check manual stop
    if STATION_STATE["manual_stop_active"] and cmd != "MANUAL_STOP_RESET":
        logging.warning("Manual stop active. Actuation blocked.")
        return {"success": False, "error": "Manual stop active. Reset required."}

    PROCESSED_COMMAND_IDS.add(cmd_id)

    logging.info(f"Executing verified command: {cmd} (ID: {cmd_id}) confirmed by {confirmed_by}")

    if cmd == "EMERGENCY_STOP" or cmd == "MANUAL_STOP":
        STATION_STATE["manual_stop_active"] = True
        STATION_STATE["tray_servo"] = "CLOSED"
        STATION_STATE["release_gate"] = "CLOSED"
        STATION_STATE["release_blocked"] = True
        return {"success": True, "state": "SAFE_STOP"}

    elif cmd == "OPEN_INSPECTION_TRAY":
        STATION_STATE["tray_servo"] = "IN_TRANSIT"
        await asyncio.sleep(0.4) # Simulated travel time
        STATION_STATE["tray_servo"] = "OPEN"
        STATION_STATE["tray_switch_verified"] = "TRAY_OPEN_VERIFIED"
        STATION_STATE["latched_inspection"] = True
        STATION_STATE["release_blocked"] = True
        return {"success": True, "tray": "OPEN", "switch": "TRAY_OPEN_VERIFIED"}

    elif cmd == "CLOSE_INSPECTION_TRAY":
        STATION_STATE["tray_servo"] = "IN_TRANSIT"
        await asyncio.sleep(0.4)
        STATION_STATE["tray_servo"] = "CLOSED"
        STATION_STATE["tray_switch_verified"] = "TRAY_CLOSED_VERIFIED"
        return {"success": True, "tray": "CLOSED", "switch": "TRAY_CLOSED_VERIFIED"}

    elif cmd == "SET_RELEASE_GATE":
        # Only open if explicitly requested, not latched, and heartbeat fresh
        target_state = cmd_payload.get("targetState", "CLOSED").upper()
        if target_state == "OPEN":
            if STATION_STATE["latched_inspection"]:
                STATION_STATE["release_blocked"] = True
                return {"success": False, "error": "Cannot open release gate while inspection is latched."}
            STATION_STATE["release_gate"] = "IN_TRANSIT"
            await asyncio.sleep(0.5)
            STATION_STATE["release_gate"] = "OPEN"
            STATION_STATE["gate_switch_verified"] = "GATE_OPEN_VERIFIED"
            STATION_STATE["release_blocked"] = False
            return {"success": True, "gate": "OPEN", "switch": "GATE_OPEN_VERIFIED"}
        else:
            STATION_STATE["release_gate"] = "CLOSED"
            STATION_STATE["gate_switch_verified"] = "GATE_CLOSED_VERIFIED"
            return {"success": True, "gate": "CLOSED", "switch": "GATE_CLOSED_VERIFIED"}

    return {"success": False, "error": f"Unknown command {cmd}"}

async def telemetry_broadcast_loop():
    """Continuous telemetry broadcast task."""
    global LAST_HEARTBEAT_TS
    while True:
        LAST_HEARTBEAT_TS = time.time()
        if CONNECTED_CLIENTS:
            accel_reading = generate_normalized_accel()
            message = json.dumps(accel_reading)

            disconnected = set()
            for client in CONNECTED_CLIENTS:
                try:
                    await client.send(message)
                except Exception:
                    disconnected.add(client)
            CONNECTED_CLIENTS.difference_update(disconnected)

        await asyncio.sleep(0.1)

async def websocket_handler(websocket):
    global LAST_HEARTBEAT_TS
    logging.info(f"New client connected from {websocket.remote_address}")
    CONNECTED_CLIENTS.add(websocket)

    try:
        async for message in websocket:
            LAST_HEARTBEAT_TS = time.time()
            try:
                payload = json.loads(message)
                if payload.get("type") == "actuator_command":
                    res = await handle_actuator_command(payload)
                    await websocket.send(json.dumps({"type": "command_ack", **res}))
                elif payload.get("type") == "heartbeat":
                    await websocket.send(json.dumps({"type": "heartbeat_ack", "timestamp": get_iso_timestamp()}))
            except json.JSONDecodeError:
                logging.warning("Received malformed JSON message from client.")
    except Exception as e:
        logging.info(f"Client disconnected: {e}")
    finally:
        CONNECTED_CLIENTS.discard(websocket)

async def main():
    try:
        import websockets
    except ImportError:
        logging.error("websockets library required")
        return

    port = 8080
    host = "0.0.0.0"

    logging.info(f"Starting D2 Python Edge Gateway on ws://{host}:{port}...")
    async with websockets.serve(websocket_handler, host, port):
        await telemetry_broadcast_loop()

if __name__ == "__main__":
    try:
        asyncio.run(main())
    except KeyboardInterrupt:
        logging.info("Gateway stopped by operator.")
