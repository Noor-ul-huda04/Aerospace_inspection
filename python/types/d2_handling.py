"""
Python D2 Handling & Telemetry Types
Defines Shock, Acceleration, Orientation, and Audit Types
"""

from dataclasses import dataclass, field
from typing import Literal, List, Optional, Dict, Any
from datetime import datetime

HandlingRiskLevel = Literal['LOW', 'MODERATE', 'HIGH', 'CRITICAL']

@dataclass
class TelemetryFrame:
    timestamp: float
    accel_x: float
    accel_y: float
    accel_z: float
    vector_mag_g: float
    jerk_g_per_sec: float
    pitch_deg: float
    roll_deg: float
    yaw_deg: float

@dataclass
class HandlingEvent:
    id: str
    component_id: str
    event_type: Literal['SHOCK_EXCEEDED', 'TILT_EXCEEDED', 'JERK_SPIKE', 'DROP_DETECTED', 'RFID_CHECKPOINT']
    peak_g: float
    peak_jerk: float
    tilt_angle_deg: float
    risk_level: HandlingRiskLevel
    quarantine_required: bool
    explanation: str
    recommended_action: str
    timestamp: str = field(default_factory=lambda: datetime.utcnow().isoformat() + "Z")

@dataclass
class AuditRecord:
    id: str
    timestamp: str
    event_type: str
    component_id: str
    part_number: str
    details: str
    operator_id: str = "SYS_AUTO"
