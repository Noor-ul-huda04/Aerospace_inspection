"""
Python Device Types and Data Schemas
Conforming to AS9100 Rev D & Hardware-Ready Sensor Architecture
"""

from dataclasses import dataclass, field
from typing import Literal, Optional, Dict, Any, List, Callable
from datetime import datetime

DeviceType = Literal['accel', 'rfid', 'ble_position']
DeviceStatusType = Literal['DISCONNECTED', 'CONNECTING', 'CONNECTED', 'OFFLINE', 'ERROR']
QualityLevel = Literal['EXCELLENT', 'GOOD', 'DEGRADED', 'STALE', 'INVALID']

@dataclass
class NormalizedReading:
    device_id: str
    type: DeviceType
    value: Any  # float for accel/position, str for rfid tag, dict for 3-axis
    unit: str
    timestamp: float  # epoch millis
    quality: QualityLevel = 'GOOD'
    raw_payload: Optional[Dict[str, Any]] = None

@dataclass
class ActuatorCommand:
    command_id: str
    target_device: str
    action: Literal['OPEN', 'CLOSE', 'RELEASE', 'LOCK', 'START', 'STOP', 'EMERGENCY_STOP']
    parameters: Dict[str, Any] = field(default_factory=dict)
    confirmed_by_human: bool = False
    issued_by: str = 'OPERATOR'
    timestamp: float = field(default_factory=lambda: datetime.now().timestamp() * 1000)

@dataclass
class DeviceConfig:
    device_id: str
    name: str
    type: DeviceType
    adapter_type: Literal['SIMULATOR', 'WEB_BLUETOOTH', 'WEB_SERIAL', 'GATEWAY']
    gateway_url: Optional[str] = "ws://localhost:8080"
    connection_timeout_ms: int = 5000
    stale_threshold_ms: int = 3000
    auto_reconnect: bool = True
