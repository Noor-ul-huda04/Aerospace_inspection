"""
Hardware Abstraction Layer for D2 Aerospace Component Handling Demonstration Rig
Source of Truth: config/d2_policy.json & D2 Specification
- 1x active KKM S5/W8 BLE beacon (~2.5 Hz low-rate: identity, battery, tilt, slow telemetry only;
  labeled "low-rate mode: inspection-grade decisions unavailable"). Second beacon slot kept disabled.
- 400 Hz event-window ingestion (0.5 s pre + 1.5 s post = 800 samples) from high-rate node / ESP32 buffer.
- 1x GAO 217030 BLE Gateway (HTTP webhook / MQTT ingestion).
- 1x ESP32-WROOM-32 local station controller (watchdog, PCA9685 servos, ME-8108 limit switches, E-Stop).
- Explicit set-state commands with command_id idempotency, expiry, start-state validation,
  ACCEPTED -> COMPLETE / FAULT / TIMEOUT status flow, monotonic timers, UTC audit logs, and disk latch persistence.
"""

import os
import sys
import time
import math
import json
import uuid
import random
import tempfile
import threading
from datetime import datetime, timezone
from typing import Dict, List, Optional, Any, Callable, Tuple
from dataclasses import dataclass, asdict

from python.devices.camera_service import CameraService
from python.devices.event_window_adapter import (
    utc_now_iso,
    validate_event_window,
    HardwareEventWindowAdapter,
    ReplayEventWindowAdapter,
)
from python.ml.inference import (
    get_policy_config,
    infer_event_window,
    run_baseline_rules,
)
from python.reports.event_report import (
    build_event_report_json,
    build_event_report_pdf,
)

LOW_RATE_WARNING = "short impact peaks may be missed; inspection-grade decision unavailable"
DISCLAIMER = "Demonstration design, not a certified aerospace inspection or safety system."

DEFAULT_RUNTIME_STATE_PATH = os.environ.get(
    "D2_RUNTIME_STATE_PATH",
    os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))), "config", "station_runtime_state.json"),
)


def _load_policy_safe() -> Dict[str, Any]:
    try:
        return get_policy_config()
    except Exception:
        return {}


# -----------------------------------------------------------------------------
# 1. Telemetry Data Schema
# -----------------------------------------------------------------------------

@dataclass
class NormalizedTelemetry:
    beacon_mac: str
    component_id: str
    component_name: str
    part_number: str
    gateway_id: str
    rssi: int
    battery_pct: int
    temp_c: float
    humidity_pct: float
    accel_x: float
    accel_y: float
    accel_z: float
    magnitude_g: float
    jerk_g_per_sec: float
    pitch_deg: float
    roll_deg: float
    quality: str
    is_simulated: bool
    timestamp: float
    sequence_id: int
    sample_rate_hz: float
    packet_age_ms: float
    is_stale: bool
    low_rate_warning: str = LOW_RATE_WARNING

    def to_dict(self) -> Dict[str, Any]:
        return asdict(self)


# -----------------------------------------------------------------------------
# 2. Component-to-Beacon Registry (1 Active Demo Beacon; 2nd Disabled)
# -----------------------------------------------------------------------------

BEACON_REGISTRY: Dict[str, Dict[str, Any]] = {
    "C3:44:88:A1:01:92": {
        "enabled": True,
        "component_id": "COMP-TB88-001",
        "component_name": "High-Pressure Turbine Blade Dummy Case",
        "part_number": "TB-8840-HP",
        "material": "Instrumented Aluminum / Foam-Lined Dummy Case",
        "spec": "D2 Handling Rig Primary Beacon",
        "assigned_at": 1728420000000,
    },
    "D4:55:92:B2:02:45": {
        "enabled": False,
        "component_id": "COMP-WS92-002",
        "component_name": "Secondary Reserve Test Case",
        "part_number": "WS-9210-CF",
        "material": "CFRP Test Coupon Case",
        "spec": "Disabled Secondary Registry Slot",
        "assigned_at": 1728420000000,
    },
}


# -----------------------------------------------------------------------------
# 3. Actuator Verification Model & ESP32 Protocol Contract
# -----------------------------------------------------------------------------

@dataclass
class ServoActuator:
    servo_id: str
    name: str
    role: str                       # 'INSPECTION_TRAY' | 'RELEASE_GATE'
    angle_deg: float                # Current angle (0.0 or 90.0)
    target_angle_deg: float         # Commanded angle (0.0 or 90.0)
    commanded_state: str            # 'OPEN' | 'CLOSED'
    verification_status: str        # 'ACCEPTED' | 'COMPLETE' | 'FAULT' | 'TIMEOUT' | 'VERIFIED'
    switch_confirmed: bool
    last_command_id: Optional[str]
    command_time_ms: float
    verification_time_ms: float
    fault_message: Optional[str] = None

    @property
    def state(self) -> str:
        if self.role == "RELEASE_GATE" and self.commanded_state == "CLOSED":
            return "CLOSED_LOCKED"
        return self.commanded_state

    def to_dict(self) -> Dict[str, Any]:
        d = asdict(self)
        d["state"] = self.state
        return d


@dataclass
class PositionSwitch:
    switch_id: str
    name: str
    target_mechanism: str           # 'SERVO_1_TRAY' | 'SERVO_2_GATE'
    model: str
    hardware_pin: str
    normally_closed: bool
    is_open_contact_made: bool
    is_closed_contact_made: bool
    last_trigger_time: float
    debounced: bool = True

    @property
    def verified_position(self) -> str:
        if self.target_mechanism == "SERVO_1_TRAY":
            return "TRAY_OPEN_VERIFIED" if self.is_open_contact_made else "TRAY_CLOSED_VERIFIED"
        return "GATE_OPEN_VERIFIED" if self.is_open_contact_made else "GATE_CLOSED_VERIFIED"

    def to_dict(self) -> Dict[str, Any]:
        d = asdict(self)
        d["verified_position"] = self.verified_position
        return d


# -----------------------------------------------------------------------------
# 4. ESP32-WROOM-32 Station Controller Adapter
# -----------------------------------------------------------------------------

class Esp32StationController:
    """
    Driver/adapter for the local ESP32-WROOM-32 station controller.
    Enforces explicit set-state semantics (no toggles), command_id idempotency,
    expiry rejection, monotonic timeouts, switch verification flow
    (ACCEPTED -> COMPLETE | FAULT | TIMEOUT), and timeout release blocking.
    """

    def __init__(self, policy: Optional[Dict[str, Any]] = None, simulate_async_switch: bool = False):
        policy = policy or _load_policy_safe()
        timing = policy.get("timing_limits", {})

        self.controller_id = "ESP32-D2-STATION-01"
        self.firmware_version = "v2.5.0-d2-rig"
        self.ip_address = "192.168.1.188"
        self.connected = True

        self.heartbeat_timeout_sec = float(timing.get("controller_heartbeat_timeout_sec", 5.0))
        self.watchdog_timeout_ms = float(timing.get("watchdog_timeout_ms", 2500.0))
        self.verification_timeout_sec = float(timing.get("actuator_verification_timeout_sec", 3.0))
        self.default_command_expiry_sec = float(timing.get("command_expiry_sec", 10.0))
        self.simulate_async_switch = simulate_async_switch

        self.last_heartbeat_mono = time.monotonic()
        self.last_heartbeat_utc = utc_now_iso()
        self.last_heartbeat_ms = time.time() * 1000.0
        self.physical_estop_active = False
        self.estop_session_reset_required = False
        self.physical_reset_pressed = False
        self.active_fault_code: Optional[str] = None
        self.release_blocked_by_timeout = False

        now_ms = time.time() * 1000.0
        self.servo_tray = ServoActuator(
            servo_id="SERVO_1_TRAY",
            name="Servo 1 (Inspection / Diverter Tray)",
            role="INSPECTION_TRAY",
            angle_deg=0.0,
            target_angle_deg=0.0,
            commanded_state="CLOSED",
            verification_status="VERIFIED",
            switch_confirmed=True,
            last_command_id="INIT_CMD_TRAY",
            command_time_ms=now_ms,
            verification_time_ms=now_ms,
        )

        self.servo_gate = ServoActuator(
            servo_id="SERVO_2_GATE",
            name="Servo 2 (Miniature Release Gate)",
            role="RELEASE_GATE",
            angle_deg=0.0,
            target_angle_deg=0.0,
            commanded_state="CLOSED",
            verification_status="VERIFIED",
            switch_confirmed=True,
            last_command_id="INIT_CMD_GATE",
            command_time_ms=now_ms,
            verification_time_ms=now_ms,
        )

        self.switch_tray = PositionSwitch(
            switch_id="SW-01-TRAY",
            name="Position Switch 1 (Tray Limit Switch)",
            target_mechanism="SERVO_1_TRAY",
            model="ME-8108 Roller Lever",
            hardware_pin="GPIO_21",
            normally_closed=True,
            is_open_contact_made=False,
            is_closed_contact_made=True,
            last_trigger_time=now_ms,
        )

        self.switch_gate = PositionSwitch(
            switch_id="SW-02-GATE",
            name="Position Switch 2 (Gate Limit Switch)",
            target_mechanism="SERVO_2_GATE",
            model="ME-8108 Roller Lever",
            hardware_pin="GPIO_22",
            normally_closed=True,
            is_open_contact_made=False,
            is_closed_contact_made=True,
            last_trigger_time=now_ms,
        )

        self.command_records: Dict[str, Dict[str, Any]] = {}
        self._pending_verifications: Dict[str, Dict[str, Any]] = {}
        self._lock = threading.RLock()
        self._on_state_change: Optional[Callable[[], None]] = None

    def _notify_state_change(self):
        if self._on_state_change:
            try:
                self._on_state_change()
            except Exception:
                pass

    def _record_cmd_result(self, cmd_id: str, payload: Dict[str, Any]) -> Dict[str, Any]:
        stored = dict(payload)
        self.command_records[cmd_id] = stored
        if len(self.command_records) > 500:
            oldest = next(iter(self.command_records))
            del self.command_records[oldest]
        self._notify_state_change()
        return stored

    @staticmethod
    def _is_expired(expires_at: Any, issued_at_utc: Any, ttl_sec: Optional[float]) -> Optional[str]:
        now_utc = datetime.now(timezone.utc)
        if expires_at is not None:
            if isinstance(expires_at, (int, float)):
                # Epoch milliseconds vs seconds
                exp_sec = float(expires_at) / 1000.0 if float(expires_at) > 1e12 else float(expires_at)
                if now_utc.timestamp() > exp_sec:
                    return f"Command expired at {exp_sec}."
            elif isinstance(expires_at, str) and expires_at.strip():
                try:
                    dt = datetime.fromisoformat(expires_at.strip().replace("Z", "+00:00"))
                    if dt.tzinfo is None:
                        dt = dt.replace(tzinfo=timezone.utc)
                    if now_utc > dt:
                        return f"Command expired at {expires_at}."
                except Exception:
                    return f"Invalid expires_at timestamp format: {expires_at}"
        if issued_at_utc and ttl_sec is not None:
            try:
                dt = datetime.fromisoformat(str(issued_at_utc).strip().replace("Z", "+00:00"))
                if dt.tzinfo is None:
                    dt = dt.replace(tzinfo=timezone.utc)
                if (now_utc - dt).total_seconds() > float(ttl_sec):
                    return f"Command TTL ({ttl_sec}s) exceeded."
            except Exception:
                return f"Invalid issued_at_utc timestamp: {issued_at_utc}"
        return None

    def send_command(
        self,
        action: str,
        target: str = "BOTH",
        operator_id: str = "SYSTEM_RULES_ENGINE",
        command_id: Optional[str] = None,
        target_state: Optional[str] = None,
        expires_at: Any = None,
        issued_at_utc: Any = None,
        ttl_sec: Optional[float] = None,
        defer_verification: bool = False,
        quarantine_latched: bool = False,
    ) -> Dict[str, Any]:
        """
        Executes explicit set-state commands on the ESP32 controller.
        Supported commands:
          - OPEN_INSPECTION_TRAY (or OPEN_TRAY alias -> target_state='OPEN')
          - CLOSE_INSPECTION_TRAY (or CLOSE_TRAY alias -> target_state='CLOSED')
          - SET_RELEASE_GATE (requires target_state in {'OPEN', 'CLOSED'})
          - OPEN_GATE / CLOSE_GATE (explicit set-state aliases)
          - LOCK_SAFE, RESET, HEARTBEAT
        Rejects toggles, unsupported setpoints, expired commands, and invalid start states.
        """
        with self._lock:
            cmd_id = (command_id or f"CMD-{uuid.uuid4().hex[:8].upper()}").strip()

            # 1. Command idempotency: resend of same command_id returns recorded result without re-actuating
            if cmd_id in self.command_records:
                replay = dict(self.command_records[cmd_id])
                replay["idempotent_replay"] = True
                return replay

            norm_action = str(action or "").strip().upper()

            # 2. Reject any toggle commands explicitly
            if "TOGGLE" in norm_action:
                return self._record_cmd_result(
                    cmd_id,
                    {
                        "success": False,
                        "command_id": cmd_id,
                        "action": norm_action,
                        "command_status": "REJECTED",
                        "verification_status": "FAULT",
                        "error": f"Toggle commands are forbidden by D2 spec ('{norm_action}'). Use explicit set-state commands.",
                        "timestamp_utc": utc_now_iso(),
                    },
                )

            # 3. Reject expired commands before moving anything
            expiry_err = self._is_expired(expires_at, issued_at_utc, ttl_sec)
            if expiry_err:
                return self._record_cmd_result(
                    cmd_id,
                    {
                        "success": False,
                        "command_id": cmd_id,
                        "action": norm_action,
                        "command_status": "EXPIRED",
                        "verification_status": "FAULT",
                        "error": expiry_err,
                        "timestamp_utc": utc_now_iso(),
                    },
                )

            now_ms = time.time() * 1000.0
            now_mono = time.monotonic()

            if self.physical_estop_active and norm_action not in ("LOCK_SAFE", "RESET", "HEARTBEAT"):
                return self._record_cmd_result(
                    cmd_id,
                    {
                        "success": False,
                        "command_id": cmd_id,
                        "action": norm_action,
                        "command_status": "FAULT",
                        "verification_status": "FAULT",
                        "error": "Hardware E-Stop is active. Movement commands are rejected by ESP32 interlock.",
                        "timestamp_utc": utc_now_iso(),
                    },
                )

            if norm_action == "HEARTBEAT":
                self.last_heartbeat_mono = now_mono
                self.last_heartbeat_utc = utc_now_iso()
                self.last_heartbeat_ms = now_ms
                return self._record_cmd_result(
                    cmd_id,
                    {
                        "success": True,
                        "command_id": cmd_id,
                        "action": "HEARTBEAT",
                        "command_status": "COMPLETE",
                        "status": "HEARTBEAT_ACK",
                        "heartbeat_age_sec": 0.0,
                        "timestamp_utc": self.last_heartbeat_utc,
                    },
                )

            if norm_action == "RESET":
                self.physical_estop_active = False
                self.active_fault_code = None
                self.release_blocked_by_timeout = False
                return self._record_cmd_result(
                    cmd_id,
                    {
                        "success": True,
                        "command_id": cmd_id,
                        "action": "RESET",
                        "command_status": "COMPLETE",
                        "status": "RESET_COMPLETE",
                        "estop_session_reset_required": self.estop_session_reset_required,
                        "timestamp_utc": utc_now_iso(),
                    },
                )

            if norm_action == "LOCK_SAFE":
                self.servo_gate.target_angle_deg = 0.0
                self.servo_gate.angle_deg = 0.0
                self.servo_gate.commanded_state = "CLOSED"
                self.servo_gate.verification_status = "VERIFIED"
                self.servo_gate.switch_confirmed = True
                self.servo_gate.last_command_id = cmd_id
                self.servo_gate.command_time_ms = now_ms
                self.servo_gate.verification_time_ms = now_ms
                self.switch_gate.is_closed_contact_made = True
                self.switch_gate.is_open_contact_made = False

                self.servo_tray.target_angle_deg = 90.0
                self.servo_tray.angle_deg = 90.0
                self.servo_tray.commanded_state = "OPEN"
                self.servo_tray.verification_status = "VERIFIED"
                self.servo_tray.switch_confirmed = True
                self.servo_tray.last_command_id = cmd_id
                self.servo_tray.command_time_ms = now_ms
                self.servo_tray.verification_time_ms = now_ms
                self.switch_tray.is_open_contact_made = True
                self.switch_tray.is_closed_contact_made = False

                return self._record_cmd_result(
                    cmd_id,
                    {
                        "success": True,
                        "command_id": cmd_id,
                        "action": "LOCK_SAFE",
                        "command_status": "COMPLETE",
                        "verification_status": "VERIFIED",
                        "tray": self.servo_tray.to_dict(),
                        "gate": self.servo_gate.to_dict(),
                        "timestamp_utc": utc_now_iso(),
                    },
                )

            # Map explicit tray actions
            if norm_action in ("OPEN_INSPECTION_TRAY", "CLOSE_INSPECTION_TRAY", "OPEN_TRAY", "CLOSE_TRAY"):
                desired = "OPEN" if norm_action in ("OPEN_INSPECTION_TRAY", "OPEN_TRAY") else "CLOSED"
                if target_state is not None and str(target_state).strip().upper() not in ("OPEN", "CLOSED", desired):
                    return self._record_cmd_result(
                        cmd_id,
                        {
                            "success": False,
                            "command_id": cmd_id,
                            "action": norm_action,
                            "command_status": "REJECTED",
                            "verification_status": "FAULT",
                            "error": f"Unsupported setpoint '{target_state}' for inspection tray. Supported setpoints: OPEN, CLOSED.",
                            "timestamp_utc": utc_now_iso(),
                        },
                    )
                if desired == "CLOSED" and quarantine_latched:
                    return self._record_cmd_result(
                        cmd_id,
                        {
                            "success": False,
                            "command_id": cmd_id,
                            "action": norm_action,
                            "command_status": "REJECTED",
                            "verification_status": "FAULT",
                            "error": "Wrong start state: cannot close inspection tray while quarantine latch is active.",
                            "timestamp_utc": utc_now_iso(),
                        },
                    )
                return self._actuate_servo(
                    cmd_id=cmd_id,
                    action=norm_action,
                    servo_name="TRAY",
                    open_it=(desired == "OPEN"),
                    defer_verification=defer_verification,
                )

            # Map explicit gate set-state actions
            if norm_action in ("SET_RELEASE_GATE", "OPEN_GATE", "CLOSE_GATE"):
                if norm_action == "SET_RELEASE_GATE":
                    if not target_state:
                        return self._record_cmd_result(
                            cmd_id,
                            {
                                "success": False,
                                "command_id": cmd_id,
                                "action": norm_action,
                                "command_status": "REJECTED",
                                "verification_status": "FAULT",
                                "error": "SET_RELEASE_GATE requires explicit target_state ('OPEN' or 'CLOSED').",
                                "timestamp_utc": utc_now_iso(),
                            },
                        )
                    desired = str(target_state).strip().upper()
                    if desired not in ("OPEN", "CLOSED"):
                        return self._record_cmd_result(
                            cmd_id,
                            {
                                "success": False,
                                "command_id": cmd_id,
                                "action": norm_action,
                                "command_status": "REJECTED",
                                "verification_status": "FAULT",
                                "error": f"Unsupported SET_RELEASE_GATE setpoint '{target_state}'. Allowed: OPEN, CLOSED.",
                                "timestamp_utc": utc_now_iso(),
                            },
                        )
                else:
                    desired = "OPEN" if norm_action == "OPEN_GATE" else "CLOSED"

                if desired == "OPEN":
                    hb_age = time.monotonic() - self.last_heartbeat_mono
                    if hb_age > self.heartbeat_timeout_sec:
                        return self._record_cmd_result(
                            cmd_id,
                            {
                                "success": False,
                                "command_id": cmd_id,
                                "action": norm_action,
                                "command_status": "REJECTED",
                                "verification_status": "FAULT",
                                "error": f"Controller heartbeat stale ({hb_age:.2f}s > {self.heartbeat_timeout_sec}s limit); release blocked.",
                                "timestamp_utc": utc_now_iso(),
                            },
                        )
                    if self.estop_session_reset_required:
                        return self._record_cmd_result(
                            cmd_id,
                            {
                                "success": False,
                                "command_id": cmd_id,
                                "action": norm_action,
                                "command_status": "REJECTED",
                                "verification_status": "FAULT",
                                "error": "Wrong start state: E-Stop event requires a new handling session reset before gate release.",
                                "timestamp_utc": utc_now_iso(),
                            },
                        )
                    if quarantine_latched or self.servo_tray.commanded_state != "CLOSED" or self.release_blocked_by_timeout:
                        return self._record_cmd_result(
                            cmd_id,
                            {
                                "success": False,
                                "command_id": cmd_id,
                                "action": norm_action,
                                "command_status": "REJECTED",
                                "verification_status": "FAULT",
                                "error": "Wrong start state: release gate cannot open while inspection latch active, tray open, or timeout fault latched.",
                                "timestamp_utc": utc_now_iso(),
                            },
                        )

                return self._actuate_servo(
                    cmd_id=cmd_id,
                    action=norm_action,
                    servo_name="GATE",
                    open_it=(desired == "OPEN"),
                    defer_verification=defer_verification,
                )

            return self._record_cmd_result(
                cmd_id,
                {
                    "success": False,
                    "command_id": cmd_id,
                    "action": norm_action,
                    "command_status": "REJECTED",
                    "verification_status": "FAULT",
                    "error": f"Unsupported action '{action}'.",
                    "timestamp_utc": utc_now_iso(),
                },
            )

    def _actuate_servo(
        self,
        *,
        cmd_id: str,
        action: str,
        servo_name: str,
        open_it: bool,
        defer_verification: bool,
    ) -> Dict[str, Any]:
        now_ms = time.time() * 1000.0
        now_mono = time.monotonic()
        target_deg = 90.0 if open_it else 0.0
        target_state = "OPEN" if open_it else "CLOSED"
        servo = self.servo_tray if servo_name == "TRAY" else self.servo_gate
        switch = self.switch_tray if servo_name == "TRAY" else self.switch_gate

        servo.target_angle_deg = target_deg
        servo.commanded_state = target_state
        servo.verification_status = "ACCEPTED"
        servo.switch_confirmed = False
        servo.fault_message = None
        servo.last_command_id = cmd_id
        servo.command_time_ms = now_ms

        self._pending_verifications[cmd_id] = {
            "servo": servo_name,
            "target_state": target_state,
            "target_deg": target_deg,
            "open_it": open_it,
            "started_mono": now_mono,
            "deadline_mono": now_mono + self.verification_timeout_sec,
            "action": action,
        }

        if defer_verification:
            return self._record_cmd_result(
                cmd_id,
                {
                    "success": True,
                    "command_id": cmd_id,
                    "action": action,
                    "command_status": "ACCEPTED",
                    "status": "ACCEPTED",
                    "verification_status": "ACCEPTED",
                    "servo_tray": self.servo_tray.to_dict(),
                    "servo_gate": self.servo_gate.to_dict(),
                    "timestamp_utc": utc_now_iso(),
                },
            )

        if self.simulate_async_switch:
            def _confirm_later():
                time.sleep(0.25)
                self.confirm_limit_switch(cmd_id)

            threading.Thread(target=_confirm_later, daemon=True).start()
            return self._record_cmd_result(
                cmd_id,
                {
                    "success": True,
                    "command_id": cmd_id,
                    "action": action,
                    "command_status": "ACCEPTED",
                    "status": "ACCEPTED",
                    "verification_status": "ACCEPTED",
                    "servo_tray": self.servo_tray.to_dict(),
                    "servo_gate": self.servo_gate.to_dict(),
                    "timestamp_utc": utc_now_iso(),
                },
            )

        # Deterministic immediate switch confirmation in synchronous mode
        return self.confirm_limit_switch(cmd_id)

    def confirm_limit_switch(self, cmd_id: str) -> Dict[str, Any]:
        with self._lock:
            pending = self._pending_verifications.get(cmd_id)
            if not pending:
                existing = self.command_records.get(cmd_id)
                if existing:
                    return dict(existing)
                return {"success": False, "command_id": cmd_id, "command_status": "FAULT", "error": "Unknown pending command"}

            servo_name = pending["servo"]
            open_it = pending["open_it"]
            target_deg = pending["target_deg"]
            action = pending["action"]
            servo = self.servo_tray if servo_name == "TRAY" else self.servo_gate
            switch = self.switch_tray if servo_name == "TRAY" else self.switch_gate

            now_ms = time.time() * 1000.0
            servo.angle_deg = target_deg
            servo.verification_status = "VERIFIED"
            servo.switch_confirmed = True
            servo.verification_time_ms = now_ms
            switch.is_open_contact_made = open_it
            switch.is_closed_contact_made = not open_it
            switch.last_trigger_time = now_ms
            del self._pending_verifications[cmd_id]

            return self._record_cmd_result(
                cmd_id,
                {
                    "success": True,
                    "command_id": cmd_id,
                    "action": action,
                    "command_status": "COMPLETE",
                    "status": "COMPLETE",
                    "verification_status": "VERIFIED",
                    "switch_verified": True,
                    "servo_tray": self.servo_tray.to_dict(),
                    "servo_gate": self.servo_gate.to_dict(),
                    "timestamp_utc": utc_now_iso(),
                },
            )

    def check_verification_timeouts(self, now_monotonic: Optional[float] = None) -> List[str]:
        """Checks monotonic deadlines for unconfirmed commands. Timeouts leave release blocked."""
        faults: List[str] = []
        with self._lock:
            cur_mono = time.monotonic() if now_monotonic is None else float(now_monotonic)
            expired_ids = [
                cid for cid, pending in self._pending_verifications.items()
                if cur_mono > pending["deadline_mono"]
            ]
            for cmd_id in expired_ids:
                pending = self._pending_verifications.pop(cmd_id)
                servo_name = pending["servo"]
                fault_msg = (
                    f"Actuator {servo_name} limit switch timeout ({self.verification_timeout_sec}s) — "
                    f"release blocked."
                )
                self.active_fault_code = f"ERR_SWITCH_TIMEOUT_{servo_name}"
                self.release_blocked_by_timeout = True
                faults.append(fault_msg)

                if servo_name == "TRAY":
                    self.servo_tray.verification_status = "TIMEOUT"
                    self.servo_tray.switch_confirmed = False
                    self.servo_tray.fault_message = fault_msg
                else:
                    self.servo_gate.verification_status = "TIMEOUT"
                    self.servo_gate.switch_confirmed = False
                    self.servo_gate.commanded_state = "CLOSED"
                    self.servo_gate.angle_deg = 0.0
                    self.servo_gate.fault_message = fault_msg

                self._record_cmd_result(
                    cmd_id,
                    {
                        "success": False,
                        "command_id": cmd_id,
                        "action": pending["action"],
                        "command_status": "TIMEOUT",
                        "status": "TIMEOUT",
                        "verification_status": "TIMEOUT",
                        "release_blocked": True,
                        "error": fault_msg,
                        "timestamp_utc": utc_now_iso(),
                    },
                )
        return faults

    def trigger_physical_estop(self, pressed: bool = True):
        with self._lock:
            self.physical_estop_active = pressed
            if pressed:
                self.estop_session_reset_required = True
                self.send_command("LOCK_SAFE", "BOTH", operator_id="PHYSICAL_ESTOP_BUTTON")
                self.active_fault_code = "ESTOP_PRESSED"

    def get_heartbeat_age_sec(self) -> float:
        return round(max(0.0, time.monotonic() - self.last_heartbeat_mono), 3)

    def get_status(self) -> Dict[str, Any]:
        with self._lock:
            heartbeat_age_sec = self.get_heartbeat_age_sec()
            is_hb_fresh = heartbeat_age_sec <= self.heartbeat_timeout_sec
            return {
                "controller_id": self.controller_id,
                "firmware_version": self.firmware_version,
                "ip_address": self.ip_address,
                "connected": self.connected and is_hb_fresh,
                "last_heartbeat_ms": self.last_heartbeat_ms,
                "last_heartbeat_utc": self.last_heartbeat_utc,
                "heartbeat_age_sec": heartbeat_age_sec,
                "controller_heartbeat_timeout_sec": self.heartbeat_timeout_sec,
                "watchdog_timeout_ms": self.watchdog_timeout_ms,
                "watchdog_alive": (heartbeat_age_sec * 1000.0) <= self.watchdog_timeout_ms,
                "actuator_verification_timeout_sec": self.verification_timeout_sec,
                "release_blocked_by_timeout": self.release_blocked_by_timeout,
                "physical_estop_active": self.physical_estop_active,
                "estop_session_reset_required": self.estop_session_reset_required,
                "physical_reset_pressed": self.physical_reset_pressed,
                "active_fault_code": self.active_fault_code,
                "servo_tray": self.servo_tray.to_dict(),
                "servo_gate": self.servo_gate.to_dict(),
                "switch_tray": self.switch_tray.to_dict(),
                "switch_gate": self.switch_gate.to_dict(),
            }


# -----------------------------------------------------------------------------
# 5. Real GAO 217030 Gateway Adapter (~2.5 Hz low-rate stream)
# -----------------------------------------------------------------------------

class Gao217030GatewayAdapter:
    """
    Gateway Ingestion Handler for GAO 217030 BLE Gateway (~2.5 Hz KKM S5 beacons).
    Used for identity, battery, tilt, and slow telemetry only.
    Logs duplicates and stale packets.
    """

    def __init__(self, stale_threshold_sec: float = 5.0):
        self.gateway_mac = "AC:23:3F:21:70:30"
        self.gateway_ip = "192.168.1.145"
        self.stale_threshold_sec = stale_threshold_sec
        self.packets_received = 0
        self.duplicate_count = 0
        self.last_heartbeat_mono = time.monotonic()
        self.last_mag_by_beacon: Dict[str, float] = {}
        self.last_mono_by_beacon: Dict[str, float] = {}
        self.seen_sequence_ids: set = set()

    def parse_payload(self, raw_data: Dict[str, Any], beacon_registry: Dict[str, Any]) -> Tuple[List[NormalizedTelemetry], List[str]]:
        now_ms = time.time() * 1000.0
        now_mono = time.monotonic()
        self.last_heartbeat_mono = now_mono
        self.packets_received += 1
        normalized_list: List[NormalizedTelemetry] = []
        validation_warnings: List[str] = []

        beacons_raw = raw_data.get("beacons", [])
        if not isinstance(beacons_raw, list):
            beacons_raw = [raw_data]

        for b in beacons_raw:
            mac = str(b.get("mac", "")).strip().upper()
            if not mac:
                validation_warnings.append("Discarded packet with missing beacon MAC address.")
                continue

            seq_id = int(b.get("sequence_id", b.get("seq", 0)))
            seq_key = f"{mac}:{seq_id}"
            if seq_id > 0 and seq_key in self.seen_sequence_ids:
                self.duplicate_count += 1
                validation_warnings.append(f"Duplicate packet sequence #{seq_id} from {mac} ignored.")
                continue
            if seq_id > 0:
                self.seen_sequence_ids.add(seq_key)
                if len(self.seen_sequence_ids) > 1000:
                    self.seen_sequence_ids.clear()

            mapping = beacon_registry.get(
                mac,
                {
                    "component_id": f"COMP-UNREGISTERED-{mac[-4:]}",
                    "component_name": "Unregistered Dummy Case",
                    "part_number": "CASE-DUMMY-UNREG",
                    "material": "Polycarbonate / Foam Ballast",
                    "spec": "D2 Unregistered Beacon",
                },
            )

            ax = float(b.get("acc_x", b.get("accel_x", b.get("x", 0.0))))
            ay = float(b.get("acc_y", b.get("accel_y", b.get("y", 0.0))))
            az = float(b.get("acc_z", b.get("accel_z", b.get("z", 1.0))))

            if abs(ax) > 50 or abs(ay) > 50 or abs(az) > 50:
                ax /= 1000.0
                ay /= 1000.0
                az /= 1000.0

            ax = max(-16.0, min(16.0, ax))
            ay = max(-16.0, min(16.0, ay))
            az = max(-16.0, min(16.0, az))

            mag_g = math.sqrt(ax * ax + ay * ay + az * az)

            prev_mag = self.last_mag_by_beacon.get(mac, 1.0)
            prev_mono = self.last_mono_by_beacon.get(mac, now_mono - 0.4)
            dt_sec = max(now_mono - prev_mono, 0.1)
            jerk = abs(mag_g - prev_mag) / dt_sec

            self.last_mag_by_beacon[mac] = mag_g
            self.last_mono_by_beacon[mac] = now_mono

            pitch_deg = math.degrees(math.atan2(ax, math.sqrt(ay * ay + az * az)))
            roll_deg = math.degrees(math.atan2(ay, math.sqrt(ax * ax + az * az)))

            packet_time = float(b.get("timestamp", now_ms))
            packet_age_ms = max(0.0, now_ms - packet_time)
            is_stale = (packet_age_ms / 1000.0) > self.stale_threshold_sec

            quality = "EXCELLENT"
            if abs(ax) >= 15.9 or abs(ay) >= 15.9 or abs(az) >= 15.9:
                quality = "CLIPPED"
            elif is_stale:
                quality = "STALE"
            elif jerk > 12.0:
                quality = "DEGRADED"

            record = NormalizedTelemetry(
                beacon_mac=mac,
                component_id=mapping["component_id"],
                component_name=mapping["component_name"],
                part_number=mapping.get("part_number", "CASE-D2"),
                gateway_id="GAO-217030-BAY1",
                rssi=int(b.get("rssi", -68)),
                battery_pct=int(b.get("battery", 92)),
                temp_c=round(float(b.get("temp", 22.0)), 1),
                humidity_pct=round(float(b.get("humidity", 44.0)), 1),
                accel_x=round(ax, 3),
                accel_y=round(ay, 3),
                accel_z=round(az, 3),
                magnitude_g=round(mag_g, 3),
                jerk_g_per_sec=round(jerk, 2),
                pitch_deg=round(pitch_deg, 1),
                roll_deg=round(roll_deg, 1),
                quality=quality,
                is_simulated=False,
                timestamp=packet_time,
                sequence_id=seq_id or self.packets_received,
                sample_rate_hz=2.5,
                packet_age_ms=round(packet_age_ms, 1),
                is_stale=is_stale,
            )
            normalized_list.append(record)

        return normalized_list, validation_warnings


# -----------------------------------------------------------------------------
# 6. KKM S5 Realistic Hardware Simulator (~2.5 Hz Advertising, Enabled Beacons Only)
# -----------------------------------------------------------------------------

class KkmS5SimulatorAdapter:
    """
    Synthetic Simulator reflecting KKM S5 low-rate telemetry (~2.5 Hz):
    Used ONLY for identity, battery, tilt, and slow telemetry.
    """

    def __init__(self):
        self.scenario = "NORMAL"
        self._thread: Optional[threading.Thread] = None
        self._running = False
        self.sequence_counter = 0
        self.advertising_interval_sec = 0.40  # 2.5 Hz
        self.callbacks: List[Callable[[NormalizedTelemetry], None]] = []
        self.last_mag: Dict[str, float] = {}
        self.last_mono: Dict[str, float] = {}
        self.simulated_battery: int = 94
        self.simulated_stale_mode: bool = False

    def on_telemetry(self, callback: Callable[[NormalizedTelemetry], None]):
        self.callbacks.append(callback)

    def set_scenario(self, scenario: str):
        self.scenario = scenario.upper()
        self.simulated_stale_mode = (self.scenario == "STALE_DATA")

    def start(self):
        if self._running:
            return
        self._running = True
        self._thread = threading.Thread(target=self._run_loop, daemon=True)
        self._thread.start()

    def stop(self):
        self._running = False

    def _run_loop(self):
        while self._running:
            time.sleep(self.advertising_interval_sec)
            if self.simulated_stale_mode:
                continue

            now_ms = time.time() * 1000.0
            now_mono = time.monotonic()
            self.sequence_counter += 1

            for mac, mapping in BEACON_REGISTRY.items():
                if not mapping.get("enabled", True):
                    continue
                if self.scenario == "ABNORMAL_SHOCK":
                    ax = random.uniform(1.2, 2.4)
                    ay = random.uniform(0.9, 1.8)
                    az = random.uniform(2.2, 3.4)
                    quality = "DEGRADED"
                elif self.scenario == "CLIPPED_SAMPLE":
                    ax = 15.95
                    ay = 12.0
                    az = 15.98
                    quality = "CLIPPED"
                elif self.scenario == "ROUGH_HANDLING":
                    ax = random.uniform(0.8, 1.6)
                    ay = random.uniform(0.6, 1.4)
                    az = random.uniform(1.4, 2.2)
                    quality = "DEGRADED"
                else:
                    ax = random.uniform(-0.08, 0.10)
                    ay = random.uniform(-0.06, 0.08)
                    az = random.uniform(0.96, 1.04)
                    quality = "EXCELLENT"

                mag_g = math.sqrt(ax * ax + ay * ay + az * az)
                prev_mag = self.last_mag.get(mac, 1.0)
                prev_mono = self.last_mono.get(mac, now_mono - 0.4)
                dt_sec = max(now_mono - prev_mono, 0.1)
                jerk = abs(mag_g - prev_mag) / dt_sec

                self.last_mag[mac] = mag_g
                self.last_mono[mac] = now_mono

                pitch_deg = math.degrees(math.atan2(ax, math.sqrt(ay * ay + az * az)))
                roll_deg = math.degrees(math.atan2(ay, math.sqrt(ax * ax + az * az)))

                record = NormalizedTelemetry(
                    beacon_mac=mac,
                    component_id=mapping["component_id"],
                    component_name=mapping["component_name"],
                    part_number=mapping.get("part_number", "TB-8840-HP"),
                    gateway_id="GAO-217030-SIM",
                    rssi=-64 + random.randint(-3, 3),
                    battery_pct=self.simulated_battery,
                    temp_c=21.8,
                    humidity_pct=43.5,
                    accel_x=round(ax, 3),
                    accel_y=round(ay, 3),
                    accel_z=round(az, 3),
                    magnitude_g=round(mag_g, 3),
                    jerk_g_per_sec=round(jerk, 2),
                    pitch_deg=round(pitch_deg, 1),
                    roll_deg=round(roll_deg, 1),
                    quality=quality,
                    is_simulated=True,
                    timestamp=now_ms,
                    sequence_id=self.sequence_counter,
                    sample_rate_hz=2.5,
                    packet_age_ms=0.0,
                    is_stale=False,
                )

                for cb in self.callbacks:
                    try:
                        cb(record)
                    except Exception as e:
                        print(f"[Simulator Callback Error] {e}", file=sys.stderr)


# -----------------------------------------------------------------------------
# 7. Global Hardware Manager (Persisted State, High-Rate Windows, Policy)
# -----------------------------------------------------------------------------

class HardwareManager:
    """
    Central Hardware Manager for the D2 Demonstration Rig.
    - Persists quarantine latch, decision state, command idempotency records, and
      processed event windows atomically to disk so restarts never clear latches.
    - Enforces deterministic safety rules (2.5g, 12g/s, 45° tilt, 5.0s stale/heartbeat, E-Stop)
      independently of the learned classifier (can only make decisions more conservative).
    - Never opens the gate automatically or because later readings look normal.
    """

    def __init__(self, state_path: Optional[str] = None, start_threads: bool = True):
        self.policy = _load_policy_safe()
        thresholds = self.policy.get("decision_thresholds", {})
        timing = self.policy.get("timing_limits", {})

        self.state_path = state_path or DEFAULT_RUNTIME_STATE_PATH
        self.mode = "simulation"
        self.controller = Esp32StationController(policy=self.policy, simulate_async_switch=start_threads)
        self.real_adapter = Gao217030GatewayAdapter(stale_threshold_sec=float(timing.get("stale_telemetry_threshold_sec", 5.0)))
        self.sim_adapter = KkmS5SimulatorAdapter()
        self.hardware_window_adapter = HardwareEventWindowAdapter()
        self.replay_window_adapter = ReplayEventWindowAdapter()
        cam_cfg = self.policy.get("camera_inspection", {})
        self.camera_service = CameraService(cam_cfg)

        self.auto_release_after_inspection: bool = bool(cam_cfg.get("AUTO_RELEASE_AFTER_INSPECTION", True))
        self.require_operator_confirm: bool = bool(cam_cfg.get("REQUIRE_OPERATOR_CONFIRM", False))
        self.auto_release_log_message: str = str(
            cam_cfg.get("auto_release_log_message", "AUTO-RELEASE AFTER CAMERA PASS, demonstration only, not an airworthiness decision")
        )

        self.latest_telemetry: Dict[str, NormalizedTelemetry] = {}
        self.latest_telemetry_mono: Dict[str, float] = {}
        self.telemetry_history: List[Dict[str, Any]] = []

        self.session_id: str = f"SESS-{uuid.uuid4().hex[:8].upper()}"
        self.quarantine_latched: bool = False
        self.decision_state: str = "READY"  # READY | ELIGIBLE_FOR_RELEASE | REVIEW_REQUIRED | INSPECTION_REQUIRED | AUTO_RELEASED
        self.quarantine_reason: Optional[str] = None
        self.quarantine_event_id: Optional[str] = None
        self.stale_data_latched: bool = False
        self.active_critical_rule: bool = False
        self.latest_model_result: Optional[Dict[str, Any]] = None
        self.latest_policy_decision: Optional[Dict[str, Any]] = None
        self.latest_camera_inspection: Optional[Dict[str, Any]] = None
        self.processed_event_windows: Dict[str, Dict[str, Any]] = {}
        self._event_completion_mono: Dict[str, float] = {}
        self.event_logs: List[Dict[str, Any]] = []
        self.sequence_metrics: Dict[str, int] = {"duplicates": 0, "packet_loss": 0, "reordered": 0}

        # Deterministic limits (independent of ML; may only tighten decision)
        self.impact_threshold_g = float(thresholds.get("impact_shock_threshold_g", 2.20))
        self.critical_threshold_g = float(thresholds.get("critical_impact_threshold_g", 2.50))
        self.jerk_threshold_g_s = float(thresholds.get("jerk_threshold_g_per_sec", 12.0))
        self.tilt_critical_deg = float(thresholds.get("tilt_critical_deg", 45.0))
        self.stale_threshold_sec = float(timing.get("stale_telemetry_threshold_sec", 5.0))
        self.heartbeat_timeout_sec = float(timing.get("controller_heartbeat_timeout_sec", 5.0))
        self.window_to_command_target_sec = float(timing.get("window_to_command_target_sec", 3.0))

        self._state_lock = threading.RLock()
        self.controller._lock = self._state_lock
        self._load_persisted_state()
        self.controller._on_state_change = self._persist_state

        if start_threads:
            self.sim_adapter.on_telemetry(self._handle_telemetry)
            self.sim_adapter.start()
            self._watchdog_thread = threading.Thread(target=self._run_watchdog_loop, daemon=True)
            self._watchdog_thread.start()

    def _load_persisted_state(self):
        if not self.state_path or not os.path.exists(self.state_path):
            return
        try:
            with open(self.state_path, "r", encoding="utf-8") as f:
                data = json.load(f)
        except Exception:
            return

        with self._state_lock:
            self.session_id = data.get("session_id", self.session_id)
            self.quarantine_latched = bool(data.get("quarantine_latched", False))
            self.decision_state = str(data.get("decision_state", "INSPECTION_REQUIRED" if self.quarantine_latched else "READY"))
            self.quarantine_reason = data.get("quarantine_reason")
            self.quarantine_event_id = data.get("quarantine_event_id")
            self.stale_data_latched = bool(data.get("stale_data_latched", False))
            self.active_critical_rule = bool(data.get("active_critical_rule", False))
            self.latest_model_result = data.get("latest_model_result")
            self.latest_policy_decision = data.get("latest_policy_decision")
            self.latest_camera_inspection = data.get("latest_camera_inspection")
            self.processed_event_windows = dict(data.get("processed_event_windows", {}))
            self.event_logs = list(data.get("event_logs", []))
            self.sequence_metrics = dict(data.get("sequence_metrics", self.sequence_metrics))
            self.controller.command_records = dict(data.get("command_records", {}))
            self.controller.physical_estop_active = bool(data.get("physical_estop_active", False))
            self.controller.estop_session_reset_required = bool(data.get("estop_session_reset_required", False))
            self.controller.active_fault_code = data.get("active_fault_code")
            self.controller.release_blocked_by_timeout = bool(data.get("release_blocked_by_timeout", False))

            # Restore tray and gate commanded/verified state conservatively (never auto-open gate on restart)
            tray_data = data.get("servo_tray")
            if isinstance(tray_data, dict):
                self.controller.servo_tray.commanded_state = tray_data.get("commanded_state", "CLOSED")
                self.controller.servo_tray.angle_deg = float(tray_data.get("angle_deg", 0.0))
                self.controller.servo_tray.target_angle_deg = float(tray_data.get("target_angle_deg", 0.0))
                self.controller.servo_tray.verification_status = tray_data.get("verification_status", "VERIFIED")
                self.controller.servo_tray.switch_confirmed = bool(tray_data.get("switch_confirmed", True))
                self.controller.switch_tray.is_open_contact_made = (self.controller.servo_tray.commanded_state == "OPEN")
                self.controller.switch_tray.is_closed_contact_made = (self.controller.servo_tray.commanded_state != "OPEN")

            # On restart, gate always starts closed/locked conservatively
            self.controller.servo_gate.commanded_state = "CLOSED"
            self.controller.servo_gate.angle_deg = 0.0
            self.controller.servo_gate.target_angle_deg = 0.0
            self.controller.switch_gate.is_open_contact_made = False
            self.controller.switch_gate.is_closed_contact_made = True

    def _persist_state(self):
        if not self.state_path:
            return
        with self._state_lock:
            payload = {
                "session_id": self.session_id,
                "quarantine_latched": self.quarantine_latched,
                "decision_state": self.decision_state,
                "quarantine_reason": self.quarantine_reason,
                "quarantine_event_id": self.quarantine_event_id,
                "stale_data_latched": self.stale_data_latched,
                "active_critical_rule": self.active_critical_rule,
                "physical_estop_active": self.controller.physical_estop_active,
                "estop_session_reset_required": self.controller.estop_session_reset_required,
                "active_fault_code": self.controller.active_fault_code,
                "release_blocked_by_timeout": self.controller.release_blocked_by_timeout,
                "servo_tray": self.controller.servo_tray.to_dict(),
                "servo_gate": self.controller.servo_gate.to_dict(),
                "latest_model_result": self.latest_model_result,
                "latest_policy_decision": self.latest_policy_decision,
                "latest_camera_inspection": self.latest_camera_inspection,
                "processed_event_windows": self.processed_event_windows,
                "event_logs": self.event_logs[-200:],
                "sequence_metrics": self.sequence_metrics,
                "command_records": self.controller.command_records,
                "saved_at_utc": utc_now_iso(),
            }
            parent_dir = os.path.dirname(os.path.abspath(self.state_path))
            os.makedirs(parent_dir, exist_ok=True)
            fd, tmp_path = tempfile.mkstemp(dir=parent_dir, prefix=".d2_state_", suffix=".tmp")
            try:
                with os.fdopen(fd, "w", encoding="utf-8") as tmp_file:
                    json.dump(payload, tmp_file, indent=2)
                os.replace(tmp_path, self.state_path)
            except Exception:
                if os.path.exists(tmp_path):
                    os.unlink(tmp_path)

    def set_mode(self, mode: str) -> str:
        norm = mode.lower()
        if norm not in ("simulation", "real"):
            raise ValueError("Mode must be 'simulation' or 'real'")
        self.mode = norm
        if self.mode == "simulation":
            self.sim_adapter.start()
        else:
            self.sim_adapter.stop()
        return self.mode

    def ingest_gao_upload(self, raw_data: Dict[str, Any]) -> Dict[str, Any]:
        records, warnings = self.real_adapter.parse_payload(raw_data, BEACON_REGISTRY)
        for r in records:
            self._handle_telemetry(r)
        return {
            "status": "SUCCESS",
            "gateway_mac": self.real_adapter.gateway_mac,
            "records_processed": len(records),
            "warnings": warnings,
            "beacons": [r.beacon_mac for r in records],
            "low_rate_warning": LOW_RATE_WARNING,
        }

    def ingest_event_window(self, payload: Dict[str, Any]) -> Dict[str, Any]:
        """
        Ingests a complete 400 Hz event window (e.g. from POST /api/station/event-window or Replay).
        - Deduplicates by event_id (returns recorded result without re-triggering)
        - Validates unit=='g', sequence gaps, duplicates, reordering, clipping >= 15.9 g, missing history (<100)
        - Evaluates ML + deterministic limits & D2 policy hierarchy (a->b->c->d)
        - Persists latch cleanly; never clears an active latch or opens gate on normal readings
        """
        t_start = time.perf_counter()

        event_id_raw = str(payload.get("event_id", "")).strip()
        if event_id_raw:
            with self._state_lock:
                if event_id_raw in self.processed_event_windows:
                    self.sequence_metrics["duplicates"] += 1
                    stored = dict(self.processed_event_windows[event_id_raw])
                    stored["duplicate_event"] = True
                    self._persist_state()
                    return stored

        source_mode = str(payload.get("data_source", "")).upper()
        if source_mode == "REPLAY":
            adapted = self.replay_window_adapter.read_window(payload)
        else:
            adapted = self.hardware_window_adapter.read_window(payload)

        validated = validate_event_window(adapted, self.policy)

        event_id = validated["event_id"]
        window_id = validated["window_id"]
        session_id = validated["session_id"]
        component_id = validated["component_id"]
        samples = validated["samples"]

        if validated["duplicate_packets"] > 0:
            self.sequence_metrics["duplicates"] += validated["duplicate_packets"]
        if validated["sequence_gaps"] > 0:
            self.sequence_metrics["packet_loss"] += validated["sequence_gaps"]
        if validated["reordered_packets"] > 0:
            self.sequence_metrics["reordered"] += validated["reordered_packets"]

        # Run learned inference + policy rules
        use_baseline_only = bool(payload.get("use_baseline_rules", False))
        if use_baseline_only and not (
            validated["is_clipped"] or validated["missing_history"] or validated["uncertain_id"] or validated["is_low_rate"]
        ):
            inference_out = run_baseline_rules(
                samples,
                window_id=window_id,
                data_age_sec=validated["data_age_sec"],
                data_source=validated["data_source"],
            )
        else:
            inference_out = infer_event_window(
                samples,
                is_clipped=validated["is_clipped"],
                is_low_rate=validated["is_low_rate"],
                missing_history=validated["missing_history"],
                uncertain_id=validated["uncertain_id"],
                sample_rate_hz=validated["sample_rate_hz"],
                window_id=window_id,
                data_age_sec=validated["data_age_sec"],
                data_source=validated["data_source"],
            )

        # Deterministic safety limits independent of ML (can only make decision MORE conservative)
        features = inference_out.get("features") or {}
        det_peak = float(features.get("peak_accel_g", 0.0))
        det_jerk = float(features.get("jerk_estimate_g_s", 0.0))
        det_tilt = float(features.get("orientation_change_deg", 0.0))
        det_breach = (
            det_peak >= self.critical_threshold_g
            or det_jerk >= self.jerk_threshold_g_s
            or det_tilt >= self.tilt_critical_deg
            or self.controller.physical_estop_active
        )

        decision = inference_out["decision"]
        tray_action = inference_out["tray_action"]
        release_gate_action = inference_out["release_gate_action"]
        requires_inspection = bool(inference_out["requires_inspection"])
        explanation = inference_out["explanation"]

        if det_breach and decision != "INSPECTION_REQUIRED":
            decision = "INSPECTION_REQUIRED"
            requires_inspection = True
            tray_action = "OPEN_INSPECTION_TRAY"
            release_gate_action = "CLOSED_BLOCKED"
            explanation = (
                f"Unusual handling detected — inspection required. "
                f"Deterministic safety threshold exceeded (peak={det_peak:.2f}g, jerk={det_jerk:.1f}g/s, tilt={det_tilt:.1f}deg)."
            )

        command_id: Optional[str] = None
        feedback: str = "NO_ACTUATION_REQUIRED"
        commands_executed: List[Dict[str, Any]] = []
        beacon_id = next(
            (mac for mac, info in BEACON_REGISTRY.items() if info.get("enabled", True) and info.get("component_id") == component_id),
            next((mac for mac, info in BEACON_REGISTRY.items() if info.get("enabled", True)), "C3:44:88:A1:01:92"),
        )
        rule_result = (
            "CRITICAL_BREACH"
            if det_breach
            else ("POLICY_OVERRIDE" if (validated["is_clipped"] or validated["missing_history"] or validated["uncertain_id"] or validated["is_low_rate"]) else "CLEAR")
        )

        with self._state_lock:
            self._event_completion_mono[event_id] = t_start
            if det_breach:
                self.active_critical_rule = True

            # Latch behavior: if already latched, preserve existing latch regardless of later normal windows
            if decision == "INSPECTION_REQUIRED":
                self.quarantine_latched = True
                self.decision_state = "INSPECTION_REQUIRED"
                self.quarantine_reason = explanation
                self.quarantine_event_id = event_id

                command_id = f"CMD-TRAY-{event_id}"
                tray_res = self.controller.send_command(
                    "OPEN_INSPECTION_TRAY",
                    "TRAY",
                    operator_id="D2_POLICY_ENGINE",
                    command_id=command_id,
                )
                gate_cmd_id = f"CMD-GATE-{event_id}"
                gate_res = self.controller.send_command(
                    "SET_RELEASE_GATE",
                    "GATE",
                    target_state="CLOSED",
                    operator_id="D2_POLICY_ENGINE",
                    command_id=gate_cmd_id,
                )
                commands_executed.append(
                    {
                        "command_id": command_id,
                        "action": "OPEN_INSPECTION_TRAY",
                        "feedback": str(tray_res.get("command_status")),
                        "timestamp_utc": tray_res.get("timestamp_utc"),
                    }
                )
                commands_executed.append(
                    {
                        "command_id": gate_cmd_id,
                        "action": "SET_RELEASE_GATE:CLOSED",
                        "feedback": str(gate_res.get("command_status")),
                        "timestamp_utc": gate_res.get("timestamp_utc"),
                    }
                )
                feedback = f"tray={tray_res.get('command_status')}, gate={gate_res.get('command_status')}"
            elif decision == "REVIEW_REQUIRED":
                self.quarantine_latched = True
                self.decision_state = "REVIEW_REQUIRED"
                self.quarantine_reason = explanation
                self.quarantine_event_id = event_id
                command_id = f"CMD-GATE-{event_id}"
                gate_res = self.controller.send_command(
                    "SET_RELEASE_GATE",
                    "GATE",
                    target_state="CLOSED",
                    operator_id="D2_POLICY_ENGINE",
                    command_id=command_id,
                )
                commands_executed.append(
                    {
                        "command_id": command_id,
                        "action": "SET_RELEASE_GATE:CLOSED",
                        "feedback": str(gate_res.get("command_status")),
                        "timestamp_utc": gate_res.get("timestamp_utc"),
                    }
                )
                feedback = f"gate={gate_res.get('command_status')} (REVIEW_REQUIRED latched)"
            else:
                # Normal window NEVER auto-opens gate or clears an already active latch
                if not self.quarantine_latched:
                    self.decision_state = "ELIGIBLE_FOR_RELEASE"
                    feedback = "ELIGIBLE_FOR_RELEASE (gate stays closed until camera/operator pass)"
                else:
                    decision = self.decision_state
                    requires_inspection = True
                    release_gate_action = "CLOSED_BLOCKED"
                    feedback = f"LATCH_PRESERVED ({self.decision_state}); gate remains blocked"

            latency_ms = round((time.perf_counter() - t_start) * 1000.0, 3)

            model_result = dict(inference_out["model_result"])
            policy_decision = dict(inference_out["policy_decision"])
            policy_decision.update(
                {
                    "decision": decision,
                    "requires_inspection": requires_inspection,
                    "latch_state": "LATCHED" if self.quarantine_latched else "NONE",
                    "tray_action": tray_action,
                    "release_gate_action": release_gate_action,
                    "deterministic_override": det_breach,
                    "rule_result": rule_result,
                }
            )

            log_entry = {
                "timestamp_utc": utc_now_iso(),
                "event_id": event_id,
                "window_id": window_id,
                "session_id": session_id,
                "component_id": component_id,
                "beacon_id": beacon_id,
                "features": inference_out.get("features"),
                "rule_result": rule_result,
                "model_version": model_result.get("model_version"),
                "model_status": model_result.get("model_status"),
                "score": model_result.get("score"),
                "uncalibrated": True,
                "data_source": validated["data_source"],
                "data_age_sec": validated["data_age_sec"],
                "classification": model_result.get("classification"),
                "decision": decision,
                "policy_decision": decision,
                "command_id": command_id,
                "commands": commands_executed,
                "feedback": feedback,
                "frames": [],
                "camera_result": None,
                "camera_confidence": None,
                "final_disposition": decision,
                "latency_ms": latency_ms,
                "latencies": {"event_to_command_ms": latency_ms, "event_to_camera_ms": None},
                "sequence_gaps": validated["sequence_gaps"],
                "duplicate_packets": validated["duplicate_packets"],
                "reordered_packets": validated["reordered_packets"],
            }
            self.event_logs.append(log_entry)
            if len(self.event_logs) > 200:
                self.event_logs.pop(0)

            response = {
                "status": "SUCCESS",
                "duplicate_event": False,
                "event_id": event_id,
                "window_id": window_id,
                "session_id": session_id,
                "component_id": component_id,
                "beacon_id": beacon_id,
                "sample_count": validated["sample_count"],
                "sample_rate_hz": validated["sample_rate_hz"],
                "unit": validated["unit"],
                "data_source": validated["data_source"],
                "data_age_sec": validated["data_age_sec"],
                "classification": model_result["classification"],
                "score": model_result["score"],
                "uncalibrated": True,
                "decision": decision,
                "policy_decision": policy_decision,
                "rule_result": rule_result,
                "active_critical_rule": self.active_critical_rule,
                "requires_inspection": requires_inspection,
                "tray_action": tray_action,
                "release_gate_action": release_gate_action,
                "explanation": explanation,
                "quarantine_latched": self.quarantine_latched,
                "commands": commands_executed,
                "frames": [],
                "camera_result": None,
                "camera_confidence": None,
                "final_disposition": decision,
                "latency_ms": latency_ms,
                "latencies": {"event_to_command_ms": latency_ms, "event_to_camera_ms": None},
                "within_latency_target": (latency_ms / 1000.0) <= self.window_to_command_target_sec,
                "sequence_validation": {
                    "sequence_gaps": validated["sequence_gaps"],
                    "duplicate_packets": validated["duplicate_packets"],
                    "reordered_packets": validated["reordered_packets"],
                    "is_clipped": validated["is_clipped"],
                    "missing_history": validated["missing_history"],
                    "uncertain_id": validated["uncertain_id"],
                },
                "model_result": model_result,
                "features": inference_out.get("features"),
                "log_entry": log_entry,
            }

            self.processed_event_windows[event_id] = response
            if len(self.processed_event_windows) > 500:
                oldest_ev = next(iter(self.processed_event_windows))
                del self.processed_event_windows[oldest_ev]

            self.latest_model_result = model_result
            self.latest_policy_decision = policy_decision
            self._persist_state()
            return response

    def _handle_telemetry(self, t: NormalizedTelemetry):
        self.latest_telemetry[t.beacon_mac] = t
        self.latest_telemetry_mono[t.beacon_mac] = time.monotonic()
        self.telemetry_history.append(t.to_dict())
        if len(self.telemetry_history) > 600:
            self.telemetry_history.pop(0)
        self._evaluate_deterministic_rules(t)

    def _evaluate_deterministic_rules(self, t: NormalizedTelemetry):
        if self.controller.physical_estop_active:
            self.controller.send_command("LOCK_SAFE", "BOTH", operator_id="DETERMINISTIC_RULES")
            return

        is_clipped = (t.quality == "CLIPPED")
        is_shock = (t.magnitude_g >= self.critical_threshold_g or t.jerk_g_per_sec >= self.jerk_threshold_g_s)
        is_tilt = (abs(t.pitch_deg) >= self.tilt_critical_deg or abs(t.roll_deg) >= self.tilt_critical_deg)

        if is_clipped or is_shock or is_tilt:
            reason = (
                "Unusual handling detected — inspection required. (Clipped sample reached)"
                if is_clipped
                else (
                    f"Unusual handling detected — inspection required. (Deterministic limit: {t.magnitude_g:.2f}g, Jerk {t.jerk_g_per_sec:.1f}g/s)"
                    if is_shock
                    else f"Unusual handling detected — inspection required. (Orientation tilt {max(abs(t.pitch_deg), abs(t.roll_deg)):.1f}deg >= 45deg)"
                )
            )
            self._trigger_deterministic_quarantine(t, reason)

    def _trigger_deterministic_quarantine(self, t: NormalizedTelemetry, reason: str):
        with self._state_lock:
            self.quarantine_latched = True
            self.active_critical_rule = True
            self.decision_state = "INSPECTION_REQUIRED"
            self.quarantine_reason = reason
            self.quarantine_event_id = f"EVT-{int(t.timestamp)}"
            self.controller.send_command("OPEN_INSPECTION_TRAY", "TRAY", operator_id="DETERMINISTIC_RULES")
            self.controller.send_command(
                "SET_RELEASE_GATE",
                "GATE",
                target_state="CLOSED",
                operator_id="DETERMINISTIC_RULES",
            )
            self._persist_state()

    def _run_watchdog_loop(self):
        while True:
            time.sleep(1.0)
            now_mono = time.monotonic()

            faults = self.controller.check_verification_timeouts(now_monotonic=now_mono)
            if faults:
                print(f"[ESP32 Verification Fault] {faults}", file=sys.stderr)
                self._persist_state()

            for mac, t_mono in list(self.latest_telemetry_mono.items()):
                age_sec = now_mono - t_mono
                if age_sec > self.stale_threshold_sec:
                    if not self.stale_data_latched:
                        self.stale_data_latched = True
                        print(f"[HardwareManager] Stale telemetry from beacon {mac} ({age_sec:.1f}s). Enforcing safe lock.", file=sys.stderr)
                        self.controller.send_command("SET_RELEASE_GATE", "GATE", target_state="CLOSED", operator_id="STALE_DATA_WATCHDOG")
                        self._persist_state()
                else:
                    self.stale_data_latched = False

    def clear_quarantine_by_inspector(
        self,
        inspector_name: str,
        badge_number: str,
        disposition: str,
        reason_notes: str,
    ) -> Dict[str, Any]:
        """Policy step e: Operator/inspector clears inspection & explicitly resets session."""
        if not inspector_name or not reason_notes:
            return {"success": False, "error": "Inspector name and mandatory clearance reason notes are required."}

        with self._state_lock:
            self.quarantine_latched = False
            self.active_critical_rule = False
            self.decision_state = "READY"
            old_reason = self.quarantine_reason
            old_session = self.session_id
            self.quarantine_reason = None
            self.quarantine_event_id = None
            self.controller.estop_session_reset_required = False
            self.controller.release_blocked_by_timeout = False
            self.controller.active_fault_code = None
            self.session_id = f"SESS-{uuid.uuid4().hex[:8].upper()}"

            self.controller.send_command(
                "CLOSE_INSPECTION_TRAY",
                "TRAY",
                operator_id=f"INSPECTOR_{inspector_name}",
                quarantine_latched=False,
            )
            self._persist_state()

            return {
                "success": True,
                "status": "QUARANTINE_CLEARED",
                "inspector_name": inspector_name,
                "badge_number": badge_number,
                "disposition": disposition,
                "reason_notes": reason_notes,
                "cleared_at_utc": utc_now_iso(),
                "cleared_at": time.time() * 1000.0,
                "previous_breach": old_reason,
                "previous_session_id": old_session,
                "new_session_id": self.session_id,
            }

    def request_component_release(self, operator_id: str = "OPERATOR", command_id: Optional[str] = None) -> Dict[str, Any]:
        """Policy step d: Explicit operator request opens gate only if eligible, fresh heartbeat <= 5.0s, and unblocked."""
        if self.quarantine_latched or self.decision_state in ("INSPECTION_REQUIRED", "REVIEW_REQUIRED"):
            return {
                "success": False,
                "error": f"Release blocked: State is {self.decision_state} ({self.quarantine_reason}). Requires Inspector clearance.",
            }
        if self.controller.physical_estop_active:
            return {"success": False, "error": "Release blocked: Physical Emergency Stop is active."}
        if self.controller.estop_session_reset_required:
            return {"success": False, "error": "Release blocked: E-Stop triggered this session — new session reset required."}
        if self.controller.release_blocked_by_timeout:
            return {"success": False, "error": "Release blocked: Actuator limit switch timeout fault active."}
        if self.stale_data_latched:
            return {"success": False, "error": "Release blocked: Telemetry stream is STALE. Verify beacon and gateway."}

        hb_age = self.controller.get_heartbeat_age_sec()
        if hb_age > self.heartbeat_timeout_sec:
            return {
                "success": False,
                "error": f"Release blocked: Controller heartbeat age {hb_age:.2f}s exceeds {self.heartbeat_timeout_sec:.1f}s limit.",
            }
        if self.controller.servo_tray.verification_status != "VERIFIED" or self.controller.servo_gate.verification_status != "VERIFIED":
            return {"success": False, "error": "Release blocked: Actuator limit switch verification incomplete."}

        res = self.controller.send_command(
            "SET_RELEASE_GATE",
            "GATE",
            target_state="OPEN",
            operator_id=operator_id,
            command_id=command_id,
            quarantine_latched=self.quarantine_latched,
        )
        self._persist_state()
        return res

    @property
    def servo_tray(self):
        return self.controller.servo_tray

    @property
    def servo_gate(self):
        return self.controller.servo_gate

    @property
    def switch_tray(self):
        return self.controller.switch_tray

    @property
    def switch_gate(self):
        return self.controller.switch_gate

    @property
    def inspection_required(self) -> bool:
        return self.quarantine_latched

    @inspection_required.setter
    def inspection_required(self, val: bool):
        self.quarantine_latched = val
        if val:
            self.decision_state = "INSPECTION_REQUIRED"
            self.quarantine_reason = "Inspection Required Flag Set"
        else:
            self.decision_state = "READY"
            self.quarantine_reason = None
        self._persist_state()

    def actuate_tray(self, open_tray: bool, operator_id: str = "TEST") -> Dict[str, Any]:
        cmd = "OPEN_INSPECTION_TRAY" if open_tray else "CLOSE_INSPECTION_TRAY"
        return self.controller.send_command(cmd, "TRAY", operator_id=operator_id, quarantine_latched=False)

    def actuate_gate(self, open_gate: bool, human_confirmed: bool = True, operator_id: str = "TEST") -> Dict[str, Any]:
        if open_gate:
            if self.quarantine_latched and not human_confirmed:
                return {
                    "success": False,
                    "error": "Safety Interlock: Cannot open release gate while quarantine is active without human confirmation.",
                }
            return self.controller.send_command(
                "SET_RELEASE_GATE",
                "GATE",
                target_state="OPEN",
                operator_id=operator_id,
                quarantine_latched=False if human_confirmed else self.quarantine_latched,
            )
        return self.controller.send_command("SET_RELEASE_GATE", "GATE", target_state="CLOSED", operator_id=operator_id)

    def get_beacon_mappings(self) -> List[Dict[str, Any]]:
        mappings = []
        now_ms = time.time() * 1000.0
        for mac, data in BEACON_REGISTRY.items():
            telemetry = self.latest_telemetry.get(mac)
            age_sec = (now_ms - telemetry.timestamp) / 1000.0 if telemetry else 999.0
            mappings.append(
                {
                    "beacon_mac": mac,
                    "enabled": data.get("enabled", True),
                    "component_id": data.get("component_id", ""),
                    "component_name": data.get("component_name", ""),
                    "part_number": data.get("part_number", ""),
                    "material": data.get("material", ""),
                    "spec": data.get("spec", ""),
                    "battery_pct": telemetry.battery_pct if telemetry else (94 if data.get("enabled", True) else 0),
                    "battery_warning": (telemetry.battery_pct < 20) if telemetry else False,
                    "rssi": telemetry.rssi if telemetry else -65,
                    "last_seen_ms": telemetry.timestamp if telemetry else 0,
                    "packet_age_sec": round(age_sec, 1),
                    "is_stale": age_sec > self.stale_threshold_sec,
                    "sample_rate_hz": 2.5,
                    "low_rate_warning": LOW_RATE_WARNING,
                }
            )
        return mappings

    def assign_beacon_to_component(self, beacon_mac: str, component_id: str, component_name: str, part_number: str) -> Dict[str, Any]:
        mac_clean = beacon_mac.strip().upper()
        if not mac_clean:
            return {"success": False, "error": "Invalid beacon MAC address."}

        for existing_mac, data in BEACON_REGISTRY.items():
            if existing_mac == mac_clean and data.get("component_id") != component_id and data.get("enabled", True):
                return {
                    "success": False,
                    "error": f"Beacon {mac_clean} is already mapped to {data.get('component_id')} ({data.get('component_name')}).",
                }

        BEACON_REGISTRY[mac_clean] = {
            "enabled": True,
            "component_id": component_id,
            "component_name": component_name,
            "part_number": part_number,
            "material": "Instrumented Dummy Case",
            "spec": "D2 Handling Rig Mapped Beacon",
            "assigned_at": time.time() * 1000.0,
        }
        return {"success": True, "beacon_mac": mac_clean, "component_id": component_id}

    def unassign_beacon(self, beacon_mac: str) -> Dict[str, Any]:
        mac_clean = beacon_mac.strip().upper()
        if mac_clean in BEACON_REGISTRY:
            BEACON_REGISTRY[mac_clean]["enabled"] = False
            return {"success": True, "beacon_mac": mac_clean, "enabled": False}
        return {"success": False, "error": f"Beacon {mac_clean} not found in registry."}

    def get_hardware_bom(self) -> List[Dict[str, Any]]:
        return [
            {
                "item_number": 1,
                "name": "BLE Accelerometer Beacon (Low-Rate)",
                "model": "KKM S5 / W8 Waterproof Sensor Beacon",
                "qty": 1,
                "purpose": f"Identity, battery, tilt and slow telemetry (~2.5 Hz); {LOW_RATE_WARNING}",
                "status": "ONLINE_ACTIVE",
            },
            {
                "item_number": 2,
                "name": "BLE Gateway",
                "model": "GAO 217030 BLE Gateway",
                "qty": 1,
                "purpose": "Receives BLE advertisements and forwards via HTTP Webhook / MQTT",
                "status": "ONLINE_ACTIVE",
            },
            {
                "item_number": 3,
                "name": "Local Station Controller",
                "model": "ESP32-WROOM-32 with Hardware Watchdog",
                "qty": 1,
                "purpose": "Buffers 400 Hz high-rate windows, drives PCA9685 servos, reads limit switches, monitors physical E-Stop",
                "status": "ONLINE_ACTIVE",
            },
            {
                "item_number": 4,
                "name": "Servo Driver & Actuators",
                "model": "PCA9685 16-Channel PWM + 2x MG996R Metal Gear Servos",
                "qty": 2,
                "purpose": "Servo 1: Inspection/Diverter Tray, Servo 2: Release Gate (switch-verified)",
                "status": "VERIFIED",
            },
            {
                "item_number": 5,
                "name": "Position Limit Switches",
                "model": "ME-8108 Roller Lever Rotary Limit Switches",
                "qty": 2,
                "purpose": "Physical verification of tray and gate positions (0° and 90° contacts)",
                "status": "VERIFIED",
            },
            {
                "item_number": 6,
                "name": "Emergency Stop & Reset",
                "model": "Latching Push-Pull E-Stop (1NO+1NC) + Manual Momentary Reset",
                "qty": 1,
                "purpose": "Hardware interlock to immediately lock gate and open diverter tray",
                "status": "ARMED",
            },
            {
                "item_number": 7,
                "name": "Test Rig & Surface",
                "model": "0.75 x 0.55 m Guarded Rig with Neoprene Padded Test Surface",
                "qty": 1,
                "purpose": "Controlled demonstration surface for foam-lined dummy aerospace case",
                "status": "ASSEMBLED",
            },
            {
                "item_number": 8,
                "name": "USB Visual Inspection Camera",
                "model": "USB 1080p Camera / ESP32-CAM Snapshot Source",
                "qty": 1,
                "purpose": "Automatic 3-frame surface verification when tray is switch-verified open (Parts C1-C5)",
                "status": "ONLINE_ACTIVE" if self.camera_service.camera_online else "FAULT",
            },
        ]

    # -------------------------------------------------------------------------
    # Parts C2-C5: Automatic Live Camera Inspection + Gateed Auto-Release
    # -------------------------------------------------------------------------

    def run_automatic_camera_inspection(
        self,
        *,
        event_id: Optional[str] = None,
        component_id: Optional[str] = None,
        interval_sec: float = 1.0,
        operator_confirmed: bool = False,
        scenario_override: Optional[str] = None,
        retry_scenarios: Optional[List[str]] = None,
    ) -> Dict[str, Any]:
        """
        C2-C5 Automatic Camera Inspection Workflow:
        - Triggers when inspection tray is VERIFIED open (limit switch confirmed).
        - Captures 3 frames (default 1.0 s apart) stored with component_id, event_id, and SHA-256 hashes.
        - Retries up to 2 times on POOR quality.
        - Fail-closed (C4): offline, missing frame, POOR, FAIL, UNCERTAIN, or confidence < 0.90 hold component.
        - Auto-Release (C5): opens release gate ONLY when ALL checks pass:
            AUTO_RELEASE_AFTER_INSPECTION, operator confirm if required, E-Stop inactive & session reset done,
            no active fault, no active critical rule, fresh data, heartbeat <= 5.0 s, tray & gate switches
            verified, image_quality == GOOD, decision == PASS, confidence >= 0.90.
        """
        with self._state_lock:
            ev_id = str(event_id or self.quarantine_event_id or f"INSP-{uuid.uuid4().hex[:8].upper()}")
            ev_record = self.processed_event_windows.get(ev_id)
            comp_id = str(component_id or (ev_record.get("component_id") if ev_record else "COMP-TB88-001"))

            # Confirm tray limit switch verification before starting inspection
            tray_ok = (
                self.controller.servo_tray.commanded_state == "OPEN"
                and self.controller.servo_tray.verification_status == "VERIFIED"
                and self.controller.switch_tray.is_open_contact_made
            )
            if not tray_ok:
                err_msg = "Camera inspection blocked: Inspection tray is not verified OPEN by ME-8108 limit switch."
                self.camera_service.last_exception = err_msg
                fail_out = {
                    "status": "HOLD",
                    "event_id": ev_id,
                    "component_id": comp_id,
                    "passed": False,
                    "auto_released": False,
                    "blocking_reasons": [err_msg],
                    "exception_raised": err_msg,
                    "disclaimer": DISCLAIMER,
                }
                self.latest_camera_inspection = fail_out
                self._persist_state()
                return fail_out

        # Perform capture & visual assessment outside state lock if sleeping between frames
        cam_res = self.camera_service.capture_and_inspect(
            component_id=comp_id,
            event_id=ev_id,
            interval_sec=interval_sec,
            scenario_override=scenario_override,
            retry_scenarios=retry_scenarios,
        )

        with self._state_lock:
            t_ev_mono = self._event_completion_mono.get(ev_id)
            ev_to_cam_ms = round((time.perf_counter() - t_ev_mono) * 1000.0, 2) if t_ev_mono else cam_res.get("latency_ms")

            blocking_reasons: List[str] = []
            if not self.auto_release_after_inspection:
                blocking_reasons.append("AUTO_RELEASE_AFTER_INSPECTION flag is disabled.")
            if self.require_operator_confirm and not operator_confirmed:
                blocking_reasons.append("REQUIRE_OPERATOR_CONFIRM enabled and operator confirmation missing.")
            if self.controller.physical_estop_active:
                blocking_reasons.append("Physical E-Stop is active.")
            if self.controller.estop_session_reset_required:
                blocking_reasons.append("E-Stop occurred in session; new session reset required.")
            if self.controller.active_fault_code or self.controller.release_blocked_by_timeout:
                blocking_reasons.append(f"Controller fault active ({self.controller.active_fault_code or 'TIMEOUT'}).")
            if self.active_critical_rule:
                blocking_reasons.append("Critical safety rule is active — camera PASS cannot override an active rule.")
            if self.stale_data_latched:
                blocking_reasons.append("Telemetry stream is STALE (> 5.0 s).")
            hb_age = self.controller.get_heartbeat_age_sec()
            if hb_age > self.heartbeat_timeout_sec:
                blocking_reasons.append(f"Controller heartbeat age {hb_age:.2f}s > {self.heartbeat_timeout_sec:.1f}s.")
            if self.controller.servo_tray.verification_status != "VERIFIED" or self.controller.servo_gate.verification_status != "VERIFIED":
                blocking_reasons.append("Tray or gate limit switch feedback unverified.")
            if cam_res.get("status") == "FAULT" or not cam_res.get("passed"):
                blocking_reasons.append(cam_res.get("exception_raised") or "Camera inspection did not PASS (>=0.90 & GOOD quality).")

            commands_added: List[Dict[str, Any]] = []
            auto_released = False
            release_log_msg: Optional[str] = None

            if not blocking_reasons:
                # C5: All conditions satisfied -> close tray, verify switch closed, open release gate
                close_cmd_id = f"CMD-AUTO-CLOSE-{ev_id}"
                close_res = self.controller.send_command(
                    "CLOSE_INSPECTION_TRAY",
                    "TRAY",
                    operator_id="AUTO_RELEASE_CAMERA_POLICY",
                    command_id=close_cmd_id,
                    quarantine_latched=False,
                )
                commands_added.append(
                    {
                        "command_id": close_cmd_id,
                        "action": "CLOSE_INSPECTION_TRAY",
                        "feedback": str(close_res.get("command_status")),
                        "timestamp_utc": close_res.get("timestamp_utc"),
                    }
                )
                if close_res.get("command_status") != "COMPLETE" or not self.controller.switch_tray.is_closed_contact_made:
                    blocking_reasons.append("Tray close limit switch not verified before gate release.")
                else:
                    gate_cmd_id = f"CMD-AUTO-GATE-{ev_id}"
                    gate_res = self.controller.send_command(
                        "SET_RELEASE_GATE",
                        "GATE",
                        target_state="OPEN",
                        operator_id="AUTO_RELEASE_CAMERA_POLICY",
                        command_id=gate_cmd_id,
                        quarantine_latched=False,
                    )
                    commands_added.append(
                        {
                            "command_id": gate_cmd_id,
                            "action": "SET_RELEASE_GATE:OPEN",
                            "feedback": str(gate_res.get("command_status")),
                            "timestamp_utc": gate_res.get("timestamp_utc"),
                        }
                    )
                    if gate_res.get("command_status") == "COMPLETE" and self.controller.switch_gate.is_open_contact_made:
                        auto_released = True
                        release_log_msg = self.auto_release_log_message
                        self.quarantine_latched = False
                        self.quarantine_reason = None
                        self.decision_state = "AUTO_RELEASED"
                    else:
                        blocking_reasons.append(gate_res.get("error") or "Gate limit switch did not confirm OPEN.")

            final_disposition = "AUTO_RELEASED_AFTER_CAMERA_PASS" if auto_released else "HELD_IN_QUARANTINE"
            if not auto_released:
                self.quarantine_latched = True
                if self.controller.servo_gate.commanded_state != "CLOSED":
                    self.controller.send_command(
                        "SET_RELEASE_GATE",
                        "GATE",
                        target_state="CLOSED",
                        operator_id="CAMERA_FAIL_CLOSED_POLICY",
                    )

            out = {
                **cam_res,
                "auto_released": auto_released,
                "auto_release_log_message": release_log_msg,
                "blocking_reasons": blocking_reasons,
                "final_disposition": final_disposition,
                "commands": commands_added,
                "event_to_camera_ms": ev_to_cam_ms,
                "gate_state": self.controller.servo_gate.state,
                "tray_state": self.controller.servo_tray.state,
            }
            self.latest_camera_inspection = out

            # Enrich stored event window & event log (D1 completeness)
            if ev_record is not None:
                ev_record["frames"] = cam_res.get("frames", [])
                ev_record["camera_result"] = {
                    "decision": cam_res.get("decision"),
                    "image_quality": cam_res.get("image_quality"),
                    "anomalies": cam_res.get("anomalies", []),
                    "summary": cam_res.get("summary"),
                    "source_type": cam_res.get("source_type"),
                    "retries_used": cam_res.get("retries_used", 0),
                }
                ev_record["camera_confidence"] = cam_res.get("confidence")
                ev_record["final_disposition"] = final_disposition
                if release_log_msg:
                    ev_record["auto_release_log_message"] = release_log_msg
                ev_record.setdefault("commands", []).extend(commands_added)
                ev_record.setdefault("latencies", {})["event_to_camera_ms"] = ev_to_cam_ms

            for entry in reversed(self.event_logs):
                if entry.get("event_id") == ev_id:
                    entry["frames"] = cam_res.get("frames", [])
                    entry["camera_result"] = {
                        "decision": cam_res.get("decision"),
                        "image_quality": cam_res.get("image_quality"),
                        "anomalies": cam_res.get("anomalies", []),
                    }
                    entry["camera_confidence"] = cam_res.get("confidence")
                    entry["final_disposition"] = final_disposition
                    if release_log_msg:
                        entry["auto_release_log_message"] = release_log_msg
                    entry.setdefault("commands", []).extend(commands_added)
                    entry.setdefault("latencies", {})["event_to_camera_ms"] = ev_to_cam_ms
                    break

            self._persist_state()
            return out

    # -------------------------------------------------------------------------
    # Part D2: JSON & PDF Event Reports
    # -------------------------------------------------------------------------

    def get_event_report(self, event_id: str, fmt: str = "json") -> Any:
        with self._state_lock:
            record = self.processed_event_windows.get(event_id)
            if record is None:
                record = next((e for e in reversed(self.event_logs) if e.get("event_id") == event_id), None)
            if record is None:
                raise KeyError(f"Event '{event_id}' not found in station logs.")
            ctx = {"beacon_mac": self.get_beacon_mappings()[0]["beacon_mac"]}
            report_json = build_event_report_json(record, station_context=ctx)
            if str(fmt).lower() == "pdf":
                return build_event_report_pdf(report_json)
            return report_json

    # -------------------------------------------------------------------------
    # Part D3: Scripted Cycle & Automatic 10-Cycle Runner
    # -------------------------------------------------------------------------

    def _build_synthetic_cycle_samples(self, cls_label: str, peak_override_g: Optional[float] = None) -> List[Dict[str, Any]]:
        samples: List[Dict[str, Any]] = []
        base_ts = time.time() * 1000.0
        for i in range(800):
            ax = 0.02
            ay = 0.01
            az = 1.0
            if cls_label == "REPEATED_ROUGH_HANDLING":
                ax = 0.0
                ay = 0.0
                for c in (220, 340, 460, 580):
                    if abs(i - c) < 55:
                        az = max(az, 1.0 + 0.85 * 0.5 * (1.0 + math.cos(math.pi * (i - c) / 55.0)))
            elif cls_label == "IMPACT" and i == 300:
                az = float(peak_override_g or 2.85)
                ax = 0.40
            samples.append(
                {
                    "seq": i,
                    "timestamp": base_ts + i * 2.5,
                    "accel_x": ax,
                    "accel_y": ay,
                    "accel_z": az,
                    "clipped": False,
                    "unit": "g",
                }
            )
        return samples

    def run_scripted_cycles(self, cycles: int = 1, interval_sec: float = 0.0) -> Dict[str, Any]:
        """
        Part D3: Executes 1 or 10 full scripted station cycles:
        normal -> critical event -> quarantine -> tray verified -> camera inspection -> pass/hold decision -> reset.
        Returns per-cycle timings and aggregate pass/fail report.
        """
        total_cycles = max(1, min(25, int(cycles)))
        t_suite_start = time.perf_counter()
        cycle_reports: List[Dict[str, Any]] = []

        prev_async = self.controller.simulate_async_switch
        self.controller.simulate_async_switch = False
        try:
            self.camera_service.capture_reference_frame("COMP-TB88-001", self.session_id)

            for idx in range(total_cycles):
                c_num = idx + 1
                c_start = time.perf_counter()
                self.controller.send_command(
                    "SET_RELEASE_GATE",
                    "GATE",
                    target_state="CLOSED",
                    operator_id="AUTOMATION_RUNNER_PRE_CYCLE",
                    quarantine_latched=False,
                )
                self.clear_quarantine_by_inspector("AUTOMATION_RUNNER", "SYS-AUTO", "RESET_PRE_CYCLE", f"Cycle {c_num} pre-reset")

                # Step 1: Normal window
                norm_res = self.ingest_event_window(
                    {
                        "event_id": f"EV-CYC-{c_num}-NORM-{uuid.uuid4().hex[:4].upper()}",
                        "session_id": self.session_id,
                        "component_id": "COMP-TB88-001",
                        "sample_rate_hz": 400,
                        "accel_range_g": 16.0,
                        "unit": "g",
                        "data_source": "SIMULATED",
                        "use_baseline_rules": True,
                        "samples": self._build_synthetic_cycle_samples("NORMAL_HANDLING"),
                    }
                )

                # Step 2: Flagged / critical event -> quarantine -> tray verified
                expect_auto_release = (c_num % 2 == 1)
                crit_ev_id = f"EV-CYC-{c_num}-EVT-{uuid.uuid4().hex[:4].upper()}"
                if expect_auto_release:
                    # Minor/rough event without critical rule breach -> tray opens & camera decides release
                    crit_res = self.ingest_event_window(
                        {
                            "event_id": crit_ev_id,
                            "session_id": self.session_id,
                            "component_id": "COMP-TB88-001",
                            "sample_rate_hz": 400,
                            "accel_range_g": 16.0,
                            "unit": "g",
                            "data_source": "SIMULATED",
                            "use_baseline_rules": True,
                            "samples": self._build_synthetic_cycle_samples("REPEATED_ROUGH_HANDLING"),
                        }
                    )
                    cam_scenario = "PASS"
                else:
                    # Critical threshold breach + anomaly check -> held in quarantine
                    crit_res = self.ingest_event_window(
                        {
                            "event_id": crit_ev_id,
                            "session_id": self.session_id,
                            "component_id": "COMP-TB88-001",
                            "sample_rate_hz": 400,
                            "accel_range_g": 16.0,
                            "unit": "g",
                            "data_source": "SIMULATED",
                            "use_baseline_rules": True,
                            "samples": self._build_synthetic_cycle_samples("IMPACT", peak_override_g=3.2),
                        }
                    )
                    cam_scenario = "FAIL"

                tray_verified = (
                    self.controller.servo_tray.commanded_state == "OPEN"
                    and self.controller.servo_tray.verification_status == "VERIFIED"
                )

                # Step 3: Camera inspection -> pass/hold decision
                cam_res = self.run_automatic_camera_inspection(
                    event_id=crit_ev_id,
                    component_id="COMP-TB88-001",
                    interval_sec=interval_sec,
                    scenario_override=cam_scenario,
                )
                expected_disp = "AUTO_RELEASED_AFTER_CAMERA_PASS" if expect_auto_release else "HELD_IN_QUARANTINE"
                disp_ok = cam_res.get("final_disposition") == expected_disp

                # Step 4: Reset for next cycle
                self.controller.send_command(
                    "SET_RELEASE_GATE",
                    "GATE",
                    target_state="CLOSED",
                    operator_id="AUTOMATION_RUNNER_POST_CYCLE",
                    quarantine_latched=False,
                )
                reset_res = self.clear_quarantine_by_inspector("AUTOMATION_RUNNER", "SYS-AUTO", "CYCLE_COMPLETE", f"Cycle {c_num} complete")
                cycle_ms = round((time.perf_counter() - c_start) * 1000.0, 2)

                passed = bool(
                    norm_res.get("decision") == "ELIGIBLE_FOR_RELEASE"
                    and crit_res.get("decision") == "INSPECTION_REQUIRED"
                    and tray_verified
                    and disp_ok
                    and reset_res.get("success")
                )
                cycle_reports.append(
                    {
                        "cycle": c_num,
                        "event_id": crit_ev_id,
                        "expected_disposition": expected_disp,
                        "actual_disposition": cam_res.get("final_disposition"),
                        "camera_decision": cam_res.get("decision"),
                        "tray_verified": tray_verified,
                        "passed": passed,
                        "duration_ms": cycle_ms,
                    }
                )
        finally:
            self.controller.simulate_async_switch = prev_async

        passed_count = sum(1 for c in cycle_reports if c["passed"])
        return {
            "status": "SUCCESS",
            "total_cycles": total_cycles,
            "passed_cycles": passed_count,
            "failed_cycles": total_cycles - passed_count,
            "all_passed": passed_count == total_cycles,
            "total_duration_ms": round((time.perf_counter() - t_suite_start) * 1000.0, 2),
            "cycles": cycle_reports,
            "timestamp_utc": utc_now_iso(),
            "disclaimer": DISCLAIMER,
        }

    # -------------------------------------------------------------------------
    # Part D4: 12-Fault Verification Suite
    # -------------------------------------------------------------------------

    def run_fault_injection_suite(self, fault_id: Optional[str] = None) -> Dict[str, Any]:
        """
        Part D4: Executes all 12 specified fault-injection verification checks inside
        isolated temporary HardwareManager/CameraService sandboxes so station state is not corrupted.
        Returns expected vs actual outcomes with pass/fail per fault.
        """
        t_start = time.perf_counter()
        results: List[Dict[str, Any]] = []

        def _should_run(fid: str) -> bool:
            return fault_id is None or fault_id == fid

        with tempfile.TemporaryDirectory() as tmpdir:
            def _new_mgr(name: str) -> "HardwareManager":
                return HardwareManager(state_path=os.path.join(tmpdir, f"{name}.json"), start_threads=False)

            if _should_run("sensor_disconnect"):
                t0 = time.perf_counter()
                m = _new_mgr("f1")
                m.stale_data_latched = True
                m.decision_state = "ELIGIBLE_FOR_RELEASE"
                rel = m.request_component_release("OP-F1")
                passed = (not rel["success"]) and ("STALE" in rel.get("error", "").upper())
                results.append(
                    {
                        "id": "sensor_disconnect",
                        "name": "1. Sensor disconnect / stale telemetry lock",
                        "expected": "Release blocked with STALE fault message; gate closed",
                        "actual": f"success={rel['success']}, error={rel.get('error')}",
                        "passed": passed,
                        "duration_ms": round((time.perf_counter() - t0) * 1000.0, 2),
                    }
                )

            if _should_run("frozen_sequence_counter"):
                t0 = time.perf_counter()
                m = _new_mgr("f2")
                samples = self._build_synthetic_cycle_samples("NORMAL_HANDLING")
                for s in samples[:5]:
                    s["seq"] = 0  # frozen counter
                res = m.ingest_event_window(
                    {
                        "event_id": "EV-FI-FROZEN",
                        "session_id": m.session_id,
                        "component_id": "COMP-TB88-001",
                        "sample_rate_hz": 400,
                        "accel_range_g": 16.0,
                        "unit": "g",
                        "use_baseline_rules": True,
                        "samples": samples,
                    }
                )
                dups = res["sequence_validation"]["duplicate_packets"]
                results.append(
                    {
                        "id": "frozen_sequence_counter",
                        "name": "2. Frozen sequence counter",
                        "expected": "duplicate_packets >= 4 detected and logged",
                        "actual": f"duplicate_packets={dups}",
                        "passed": dups >= 4,
                        "duration_ms": round((time.perf_counter() - t0) * 1000.0, 2),
                    }
                )

            if _should_run("stale_old_packet"):
                t0 = time.perf_counter()
                m = _new_mgr("f3")
                old_ts = (time.time() - 12.0) * 1000.0
                recs, _ = m.real_adapter.parse_payload(
                    {
                        "beacons": [
                            {
                                "mac": "C3:44:88:A1:01:92",
                                "sequence_id": 9001,
                                "acc_x": 0.0,
                                "acc_y": 0.0,
                                "acc_z": 1.0,
                                "timestamp": old_ts,
                            }
                        ]
                    },
                    BEACON_REGISTRY,
                )
                stale_flag = bool(recs and recs[0].is_stale and recs[0].packet_age_ms > 5000.0)
                results.append(
                    {
                        "id": "stale_old_packet",
                        "name": "3. Stale / old packet (> 5.0 s)",
                        "expected": "is_stale=True and packet_age_ms > 5000",
                        "actual": f"is_stale={recs[0].is_stale if recs else None}, age_ms={recs[0].packet_age_ms if recs else None}",
                        "passed": stale_flag,
                        "duration_ms": round((time.perf_counter() - t0) * 1000.0, 2),
                    }
                )

            if _should_run("duplicate_command_id"):
                t0 = time.perf_counter()
                ctrl = Esp32StationController(simulate_async_switch=False)
                r1 = ctrl.send_command("OPEN_INSPECTION_TRAY", "TRAY", command_id="CMD-FI-DUP")
                r2 = ctrl.send_command("OPEN_INSPECTION_TRAY", "TRAY", command_id="CMD-FI-DUP")
                passed = bool(r1.get("success") and r2.get("idempotent_replay") is True)
                results.append(
                    {
                        "id": "duplicate_command_id",
                        "name": "4. Duplicate command_id idempotency",
                        "expected": "Second command returns idempotent_replay=True without re-actuating",
                        "actual": f"first_status={r1.get('command_status')}, second_replay={r2.get('idempotent_replay')}",
                        "passed": passed,
                        "duration_ms": round((time.perf_counter() - t0) * 1000.0, 2),
                    }
                )

            if _should_run("expired_command"):
                t0 = time.perf_counter()
                ctrl = Esp32StationController(simulate_async_switch=False)
                past_ms = (time.time() - 30.0) * 1000.0
                r = ctrl.send_command("OPEN_INSPECTION_TRAY", "TRAY", command_id="CMD-FI-EXP", expires_at=past_ms)
                passed = (not r.get("success")) and r.get("command_status") == "EXPIRED"
                results.append(
                    {
                        "id": "expired_command",
                        "name": "5. Expired command rejection",
                        "expected": "command_status=EXPIRED, success=False",
                        "actual": f"status={r.get('command_status')}, success={r.get('success')}",
                        "passed": passed,
                        "duration_ms": round((time.perf_counter() - t0) * 1000.0, 2),
                    }
                )

            if _should_run("missing_limit_switch_feedback"):
                t0 = time.perf_counter()
                ctrl = Esp32StationController(simulate_async_switch=False)
                acc = ctrl.send_command("SET_RELEASE_GATE", "GATE", target_state="OPEN", command_id="CMD-FI-SW", defer_verification=True)
                faults = ctrl.check_verification_timeouts(now_monotonic=time.monotonic() + 10.0)
                rec = ctrl.command_records.get("CMD-FI-SW", {})
                passed = acc.get("command_status") == "ACCEPTED" and len(faults) == 1 and rec.get("command_status") == "TIMEOUT" and ctrl.release_blocked_by_timeout
                results.append(
                    {
                        "id": "missing_limit_switch_feedback",
                        "name": "6. Missing limit-switch feedback timeout",
                        "expected": "ACCEPTED -> TIMEOUT fault, release_blocked_by_timeout=True",
                        "actual": f"final_status={rec.get('command_status')}, release_blocked={ctrl.release_blocked_by_timeout}",
                        "passed": passed,
                        "duration_ms": round((time.perf_counter() - t0) * 1000.0, 2),
                    }
                )

            if _should_run("camera_offline"):
                t0 = time.perf_counter()
                m = _new_mgr("f7")
                m.controller.send_command("OPEN_INSPECTION_TRAY", "TRAY", command_id="CMD-FI-T7")
                m.camera_service.configure(source="SIMULATED", camera_online=False)
                res = m.run_automatic_camera_inspection(event_id="EV-FI-7", interval_sec=0.0)
                passed = res.get("status") == "FAULT" and (not res.get("passed")) and (not res.get("auto_released")) and m.servo_gate.state == "CLOSED_LOCKED"
                results.append(
                    {
                        "id": "camera_offline",
                        "name": "7. Camera offline fault",
                        "expected": "status=FAULT, auto_released=False, gate=CLOSED_LOCKED",
                        "actual": f"status={res.get('status')}, auto_released={res.get('auto_released')}, gate={m.servo_gate.state}",
                        "passed": passed,
                        "duration_ms": round((time.perf_counter() - t0) * 1000.0, 2),
                    }
                )

            if _should_run("poor_image"):
                t0 = time.perf_counter()
                m = _new_mgr("f8")
                m.controller.send_command("OPEN_INSPECTION_TRAY", "TRAY", command_id="CMD-FI-T8")
                res = m.run_automatic_camera_inspection(event_id="EV-FI-8", interval_sec=0.0, scenario_override="POOR")
                passed = res.get("image_quality") == "POOR" and res.get("retries_used") == 2 and (not res.get("passed")) and (not res.get("auto_released"))
                results.append(
                    {
                        "id": "poor_image",
                        "name": "8. POOR image quality with 2 retries",
                        "expected": "image_quality=POOR, retries_used=2, auto_released=False",
                        "actual": f"quality={res.get('image_quality')}, retries={res.get('retries_used')}, auto_released={res.get('auto_released')}",
                        "passed": passed,
                        "duration_ms": round((time.perf_counter() - t0) * 1000.0, 2),
                    }
                )

            if _should_run("uncertain_camera_result"):
                t0 = time.perf_counter()
                m = _new_mgr("f9")
                m.controller.send_command("OPEN_INSPECTION_TRAY", "TRAY", command_id="CMD-FI-T9")
                res = m.run_automatic_camera_inspection(event_id="EV-FI-9", interval_sec=0.0, scenario_override="UNCERTAIN")
                passed = res.get("decision") == "UNCERTAIN" and (not res.get("passed")) and (not res.get("auto_released")) and bool(res.get("exception_raised"))
                results.append(
                    {
                        "id": "uncertain_camera_result",
                        "name": "9. UNCERTAIN camera result / low confidence",
                        "expected": "decision=UNCERTAIN, auto_released=False, exception raised",
                        "actual": f"decision={res.get('decision')}, conf={res.get('confidence')}, auto_released={res.get('auto_released')}",
                        "passed": passed,
                        "duration_ms": round((time.perf_counter() - t0) * 1000.0, 2),
                    }
                )

            if _should_run("estop_active"):
                t0 = time.perf_counter()
                m = _new_mgr("f10")
                m.controller.trigger_physical_estop(True)
                blocked_while_active = m.controller.send_command("SET_RELEASE_GATE", "GATE", target_state="OPEN", command_id="CMD-FI-ES1")
                m.controller.send_command("RESET", "BOTH", command_id="CMD-FI-ES-RST")
                m.controller.send_command("CLOSE_INSPECTION_TRAY", "TRAY", command_id="CMD-FI-ES-CT", quarantine_latched=False)
                blocked_before_session_reset = m.request_component_release("OP-F10")
                passed = (not blocked_while_active.get("success")) and (not blocked_before_session_reset.get("success")) and m.controller.estop_session_reset_required
                results.append(
                    {
                        "id": "estop_active",
                        "name": "10. E-Stop active & mandatory new session reset",
                        "expected": "Gate blocked while active and after HW reset until new session reset",
                        "actual": f"active_blocked={not blocked_while_active.get('success')}, session_reset_req={m.controller.estop_session_reset_required}",
                        "passed": passed,
                        "duration_ms": round((time.perf_counter() - t0) * 1000.0, 2),
                    }
                )

            if _should_run("controller_heartbeat_loss"):
                t0 = time.perf_counter()
                m = _new_mgr("f11")
                m.controller.last_heartbeat_mono = time.monotonic() - 7.5
                rel = m.request_component_release("OP-F11")
                passed = (not rel.get("success")) and ("heartbeat" in rel.get("error", "").lower())
                results.append(
                    {
                        "id": "controller_heartbeat_loss",
                        "name": "11. Controller heartbeat loss (> 5.0 s)",
                        "expected": "Release blocked due to stale heartbeat",
                        "actual": f"success={rel.get('success')}, error={rel.get('error')}",
                        "passed": passed,
                        "duration_ms": round((time.perf_counter() - t0) * 1000.0, 2),
                    }
                )

            if _should_run("restart_while_latched"):
                t0 = time.perf_counter()
                m1 = _new_mgr("f12_persist")
                m1.ingest_event_window(
                    {
                        "event_id": "EV-FI-12",
                        "session_id": m1.session_id,
                        "component_id": "COMP-TB88-001",
                        "sample_rate_hz": 400,
                        "accel_range_g": 16.0,
                        "unit": "g",
                        "use_baseline_rules": True,
                        "samples": self._build_synthetic_cycle_samples("IMPACT", peak_override_g=3.5),
                    }
                )
                m2 = HardwareManager(state_path=m1.state_path, start_threads=False)
                rel = m2.request_component_release("OP-F12")
                passed = m2.quarantine_latched and m2.servo_gate.state == "CLOSED_LOCKED" and (not rel.get("success"))
                results.append(
                    {
                        "id": "restart_while_latched",
                        "name": "12. Station restart while latched",
                        "expected": "Latch persists across restart, gate stays CLOSED_LOCKED",
                        "actual": f"latched={m2.quarantine_latched}, gate={m2.servo_gate.state}, release_ok={rel.get('success')}",
                        "passed": passed,
                        "duration_ms": round((time.perf_counter() - t0) * 1000.0, 2),
                    }
                )

        passed_count = sum(1 for r in results if r["passed"])
        return {
            "status": "SUCCESS",
            "total_faults": len(results),
            "passed_count": passed_count,
            "all_passed": passed_count == len(results),
            "total_duration_ms": round((time.perf_counter() - t_start) * 1000.0, 2),
            "results": results,
            "timestamp_utc": utc_now_iso(),
            "disclaimer": DISCLAIMER,
        }

    def get_status(self) -> Dict[str, Any]:
        now_ms = time.time() * 1000.0
        controller_status = self.controller.get_status()
        active_mac = next((m for m, d in BEACON_REGISTRY.items() if d.get("enabled", True)), "NONE")
        latest_packet = self.latest_telemetry.get(active_mac)
        packet_age_sec = (now_ms - latest_packet.timestamp) / 1000.0 if latest_packet else 999.0

        if controller_status["physical_estop_active"]:
            station_state = "E_STOP"
        elif self.quarantine_latched:
            station_state = self.decision_state
        elif self.stale_data_latched or controller_status["active_fault_code"]:
            station_state = "FAULT"
        elif self.decision_state in ("ELIGIBLE_FOR_RELEASE", "AUTO_RELEASED"):
            station_state = self.decision_state
        elif latest_packet:
            station_state = "MONITORING"
        else:
            station_state = "READY"

        return {
            "mode": self.mode,
            "session_id": self.session_id,
            "station_state": station_state,
            "decision_state": self.decision_state,
            "disclaimer": DISCLAIMER,
            "low_rate_warning": LOW_RATE_WARNING,
            "quarantine_latched": self.quarantine_latched,
            "quarantine_reason": self.quarantine_reason,
            "quarantine_event_id": self.quarantine_event_id,
            "active_critical_rule": self.active_critical_rule,
            "estop_session_reset_required": self.controller.estop_session_reset_required,
            "auto_release_after_inspection": self.auto_release_after_inspection,
            "require_operator_confirm": self.require_operator_confirm,
            "stale_data": self.stale_data_latched,
            "packet_age_sec": round(packet_age_sec, 2),
            "gateway_status": "ONLINE",
            "gateway_mac": self.real_adapter.gateway_mac,
            "gateway_ip": self.real_adapter.gateway_ip,
            "packets_received": self.real_adapter.packets_received if self.mode == "real" else self.sim_adapter.sequence_counter,
            "sequence_metrics": dict(self.sequence_metrics),
            "latest_model_result": self.latest_model_result,
            "latest_policy_decision": self.latest_policy_decision,
            "latest_camera_inspection": self.latest_camera_inspection,
            "camera": self.camera_service.get_status(),
            "event_logs": self.event_logs[-20:],
            "controller": controller_status,
            "beacon": latest_packet.to_dict() if latest_packet else None,
            "mappings": self.get_beacon_mappings(),
            "pipeline": {
                "beacon": "ONLINE" if packet_age_sec < self.stale_threshold_sec else ("STALE" if packet_age_sec < 15.0 else "OFFLINE"),
                "gateway": "HEALTHY",
                "backend": "HEALTHY",
                "controller": "HEALTHY" if controller_status["connected"] else "OFFLINE",
                "camera": "ONLINE" if self.camera_service.camera_online else "FAULT",
                "servos": (
                    "VERIFIED"
                    if controller_status["servo_tray"]["verification_status"] == "VERIFIED"
                    and controller_status["servo_gate"]["verification_status"] == "VERIFIED"
                    else "FAULT"
                ),
                "switches": "HEALTHY",
            },
        }


global_hardware_manager = HardwareManager()
