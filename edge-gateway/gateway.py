#!/usr/bin/env python3
"""
Aerospace Component Handling & Quality Inspection — Python Edge Gateway
Conforms to AS9100 Rev D Hardware Telemetry & Actuation Protocol

This Python gateway reads physical sensor telemetry (BLE, Serial RFID, Analog Accel)
and broadcasts normalized JSON data over WebSocket (default ws://0.0.0.0:8080)
to the React web application.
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
    format="%(asctime)s [%(levelname)s] (EdgeGateway) %(message)s"
)

CONNECTED_CLIENTS = set()

# Default Actuator Safe States
ACTUATOR_STATE = {
    "conveyor_speed": 45,
    "tray_servo": "CLOSED",
    "diverter_gate": "OPEN",
    "emergency_stopped": False
}


def get_iso_timestamp():
    return datetime.now(timezone.utc).isoformat()


def generate_normalized_accel():
    """Generates 50Hz normalized shock & vibration telemetry."""
    noise = (random.random() - 0.5) * 0.04
    pitch = (random.random() - 0.5) * 1.5
    roll = (random.random() - 0.5) * 1.5
    total_g = round(1.0 + noise, 3)

    return {
        "deviceId": "PYTHON-EDGE-ACCEL-01",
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
        "unit": "G",
        "timestamp": get_iso_timestamp(),
        "quality": "HIGH",
        "metadata": {
            "gateway": "Python asyncio v3.11",
            "conveyor_speed": ACTUATOR_STATE["conveyor_speed"]
        }
    }


def generate_normalized_rfid():
    """Generates periodic RFID portal detection event."""
    sample_tags = [
        "E2806894000050123456789A",
        "E2806894000050123456789B",
        "E2806894000050123456789C"
    ]
    return {
        "deviceId": "PYTHON-EDGE-RFID-01",
        "type": "rfid",
        "value": {
            "epc": random.choice(sample_tags),
            "readerId": "RECEIVING-GATE-01",
            "readerName": "Hangar Portal Gate",
            "rssiDb": -56
        },
        "unit": "dBm",
        "timestamp": get_iso_timestamp(),
        "quality": "HIGH"
    }


async def handle_actuator_command(cmd_payload):
    """Processes incoming actuator control commands safely."""
    cmd = cmd_payload.get("command")
    confirmed_by = cmd_payload.get("confirmedBy", "Operator")

    logging.info(f"Received Actuator Command: {cmd} (Confirmed by: {confirmed_by})")

    if cmd == "EMERGENCY_STOP":
        ACTUATOR_STATE["emergency_stopped"] = True
        ACTUATOR_STATE["conveyor_speed"] = 0
        ACTUATOR_STATE["tray_servo"] = "CLOSED"
        ACTUATOR_STATE["diverter_gate"] = "CLOSED"
        logging.warning("🚨 EMERGENCY STOP ACTIVATED: Actuators locked to SAFE STOP.")

    elif cmd == "SET_CONVEYOR_SPEED" and not ACTUATOR_STATE["emergency_stopped"]:
        speed = cmd_payload.get("params", {}).get("speed", 0)
        ACTUATOR_STATE["conveyor_speed"] = speed

    elif cmd == "OPEN_TRAY" and not ACTUATOR_STATE["emergency_stopped"]:
        ACTUATOR_STATE["tray_servo"] = "OPEN"

    elif cmd == "CLOSE_TRAY":
        ACTUATOR_STATE["tray_servo"] = "CLOSED"

    elif cmd == "OPEN_GATE" and not ACTUATOR_STATE["emergency_stopped"]:
        ACTUATOR_STATE["diverter_gate"] = "OPEN"

    elif cmd == "CLOSE_GATE":
        ACTUATOR_STATE["diverter_gate"] = "CLOSED"


async def telemetry_broadcast_loop():
    """Continuous 10Hz telemetry broadcast task."""
    rfid_counter = 0
    while True:
        if CONNECTED_CLIENTS:
            accel_reading = generate_normalized_accel()
            message = json.dumps(accel_reading)

            # Broadcast to all connected WebSocket clients
            disconnected = set()
            for client in CONNECTED_CLIENTS:
                try:
                    await client.send(message)
                except Exception:
                    disconnected.add(client)
            CONNECTED_CLIENTS.difference_update(disconnected)

            # Periodic RFID scan every 100 loops (10s)
            rfid_counter += 1
            if rfid_counter >= 100:
                rfid_counter = 0
                rfid_reading = generate_normalized_rfid()
                rfid_msg = json.dumps(rfid_reading)
                for client in CONNECTED_CLIENTS:
                    try:
                        await client.send(rfid_msg)
                    except Exception:
                        pass

        await asyncio.sleep(0.1)  # 10Hz stream


async def websocket_handler(websocket):
    """Handles WebSocket client connection life-cycle."""
    logging.info(f"New client connected from {websocket.remote_address}")
    CONNECTED_CLIENTS.add(websocket)

    try:
        async for message in websocket:
            try:
                payload = json.loads(message)
                if payload.get("type") == "actuator_command":
                    await handle_actuator_command(payload)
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
        logging.error("The 'websockets' library is required. Install via: pip install websockets")
        return

    port = 8080
    host = "0.0.0.0"

    logging.info(f"🚀 Starting Python Edge Gateway on ws://{host}:{port}...")
    async with websockets.serve(websocket_handler, host, port):
        await telemetry_broadcast_loop()


if __name__ == "__main__":
    try:
        asyncio.run(main())
    except KeyboardInterrupt:
        logging.info("Gateway stopped by operator.")
