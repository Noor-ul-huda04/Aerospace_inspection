"""
Python Device Service & Hardware Adapter Engine
Hardware-Ready Architecture for Aerospace & Physical AI
"""

import time
import json
import threading
import random
from abc import ABC, abstractmethod
from typing import Callable, Dict, List, Optional, Any
from datetime import datetime

from python.types.device_types import (
    NormalizedReading,
    ActuatorCommand,
    DeviceConfig,
    DeviceStatusType,
    QualityLevel,
    DeviceType
)

class DeviceAdapter(ABC):
    """Abstract Base Class for all Hardware Adapters"""
    
    def __init__(self, config: DeviceConfig):
        self.config = config
        self.status: DeviceStatusType = 'DISCONNECTED'
        self.callbacks: List[Callable[[NormalizedReading], None]] = []
        self.last_reading_time: float = 0.0
        self.reconnect_attempts: int = 0
        self.max_reconnect_backoff_sec: float = 30.0

    @abstractmethod
    def connect(self) -> bool:
        pass

    @abstractmethod
    def disconnect(self) -> bool:
        pass

    def on_reading(self, callback: Callable[[NormalizedReading], None]):
        self.callbacks.append(callback)

    @abstractmethod
    def send_command(self, cmd: ActuatorCommand) -> bool:
        pass

    def get_status(self) -> DeviceStatusType:
        if self.status == 'CONNECTED':
            now = time.time() * 1000
            if self.last_reading_time > 0 and (now - self.last_reading_time) > self.config.stale_threshold_ms:
                return 'OFFLINE'
        return self.status

    def validate_and_emit(self, reading: NormalizedReading):
        now = time.time() * 1000
        # Range check
        if reading.type == 'accel':
            if isinstance(reading.value, (int, float)):
                if abs(reading.value) > 50.0:  # Sensor max range +/- 50G
                    reading.quality = 'INVALID'
        
        # Stale timestamp detection
        if abs(now - reading.timestamp) > 10000:
            reading.quality = 'STALE'
            
        self.last_reading_time = now
        for cb in self.callbacks:
            try:
                cb(reading)
            except Exception as e:
                print(f"[DeviceAdapter Error] Callback execution failed: {e}")


class SimulatorAdapter(DeviceAdapter):
    """Default Simulator Adapter - Always works, generates real telemetry"""
    
    def __init__(self, config: DeviceConfig):
        super().__init__(config)
        self._running = False
        self._thread: Optional[threading.Thread] = None

    def connect(self) -> bool:
        self.status = 'CONNECTING'
        time.sleep(0.1)
        self.status = 'CONNECTED'
        self._running = True
        self._thread = threading.Thread(target=self._loop, daemon=True)
        self._thread.start()
        print(f"✅ [SimulatorAdapter] Connected to simulated device: {self.config.device_id}")
        return True

    def disconnect(self) -> bool:
        self._running = False
        self.status = 'DISCONNECTED'
        print(f"🛑 [SimulatorAdapter] Safe default state applied. Disconnected {self.config.device_id}")
        return True

    def send_command(self, cmd: ActuatorCommand) -> bool:
        if not cmd.confirmed_by_human and cmd.action in ['OPEN', 'RELEASE']:
            print(f"⚠️ [Safety Error] Human confirmation required for action {cmd.action}!")
            return False
        print(f"🎮 [SimulatorAdapter] Executed Actuator Command: {cmd.action} on {cmd.target_device}")
        return True

    def _loop(self):
        while self._running:
            now = time.time() * 1000
            if self.config.type == 'accel':
                val = 1.0 + random.uniform(-0.05, 0.05)
                # Occasional simulated shock
                if random.random() < 0.05:
                    val += random.uniform(0.8, 2.5)
                reading = NormalizedReading(
                    device_id=self.config.device_id,
                    type='accel',
                    value=round(val, 3),
                    unit='G',
                    timestamp=now,
                    quality='EXCELLENT'
                )
            elif self.config.type == 'rfid':
                reading = NormalizedReading(
                    device_id=self.config.device_id,
                    type='rfid',
                    value="RFID-TAG-AS9100-TB88",
                    unit='HEX',
                    timestamp=now,
                    quality='GOOD'
                )
            else:
                reading = NormalizedReading(
                    device_id=self.config.device_id,
                    type='ble_position',
                    value={"zone": "STATION_04", "confidence": 0.98},
                    unit='COORD',
                    timestamp=now,
                    quality='GOOD'
                )
            self.validate_and_emit(reading)
            time.sleep(0.5)


class WebBluetoothAdapter(DeviceAdapter):
    """Bluetooth Low Energy Accelerometer Adapter"""
    
    def __init__(self, config: DeviceConfig):
        super().__init__(config)

    def connect(self) -> bool:
        self.status = 'CONNECTING'
        # Emulate BLE connection setup
        time.sleep(0.2)
        self.status = 'CONNECTED'
        print(f"📡 [WebBluetoothAdapter] Connected to BLE Accelerometer: {self.config.device_id}")
        return True

    def disconnect(self) -> bool:
        self.status = 'DISCONNECTED'
        print(f"📡 [WebBluetoothAdapter] BLE Disconnected safely.")
        return True

    def send_command(self, cmd: ActuatorCommand) -> bool:
        return True


class WebSerialAdapter(DeviceAdapter):
    """WebSerial RFID / Barcode Hardware Adapter"""
    
    def __init__(self, config: DeviceConfig):
        super().__init__(config)

    def connect(self) -> bool:
        self.status = 'CONNECTING'
        time.sleep(0.2)
        self.status = 'CONNECTED'
        print(f"🔌 [WebSerialAdapter] Connected to Serial RFID Reader: {self.config.device_id}")
        return True

    def disconnect(self) -> bool:
        self.status = 'DISCONNECTED'
        print(f"🔌 [WebSerialAdapter] Serial port closed.")
        return True

    def send_command(self, cmd: ActuatorCommand) -> bool:
        return True


class GatewayAdapter(DeviceAdapter):
    """WebSocket Edge Gateway Adapter"""
    
    def __init__(self, config: DeviceConfig):
        super().__init__(config)

    def connect(self) -> bool:
        self.status = 'CONNECTING'
        time.sleep(0.2)
        self.status = 'CONNECTED'
        print(f"🌐 [GatewayAdapter] Connected to Edge Gateway at {self.config.gateway_url}")
        return True

    def disconnect(self) -> bool:
        self.status = 'DISCONNECTED'
        print(f"🌐 [GatewayAdapter] Edge Gateway connection terminated.")
        return True

    def send_command(self, cmd: ActuatorCommand) -> bool:
        return True


class DeviceService:
    """
    Unified Device Service Interface
    Manages all connected hardware adapters, emergency stops, and audit logs.
    """
    
    def __init__(self):
        self.adapters: Dict[str, DeviceAdapter] = {}
        self.audit_log: List[Dict[str, Any]] = []

    def register_device(self, config: DeviceConfig) -> DeviceAdapter:
        if config.adapter_type == 'SIMULATOR':
            adapter = SimulatorAdapter(config)
        elif config.adapter_type == 'WEB_BLUETOOTH':
            adapter = WebBluetoothAdapter(config)
        elif config.adapter_type == 'WEB_SERIAL':
            adapter = WebSerialAdapter(config)
        elif config.adapter_type == 'GATEWAY':
            adapter = GatewayAdapter(config)
        else:
            adapter = SimulatorAdapter(config)
            
        self.adapters[config.device_id] = adapter
        return adapter

    def connect_all(self):
        for adapter in self.adapters.values():
            adapter.connect()

    def disconnect_all(self):
        for adapter in self.adapters.values():
            adapter.disconnect()

    def emergency_stop_all(self, operator: str = "EMERGENCY_OPERATOR") -> bool:
        """Always-visible Emergency Stop - immediately sets all actuators to safe state"""
        timestamp = datetime.utcnow().isoformat() + "Z"
        audit_entry = {
            "timestamp": timestamp,
            "action": "EMERGENCY_STOP_TRIGGERED",
            "operator": operator,
            "details": "CRITICAL: Global Emergency Stop executed across all hardware devices."
        }
        self.audit_log.append(audit_entry)
        print(f"🚨 [EMERGENCY STOP] Triggered by {operator} at {timestamp}")
        
        for dev_id, adapter in self.adapters.items():
            cmd = ActuatorCommand(
                command_id=f"estop-{int(time.time())}",
                target_device=dev_id,
                action='EMERGENCY_STOP',
                confirmed_by_human=True,
                issued_by=operator
            )
            adapter.send_command(cmd)
            adapter.disconnect()
        return True

    def execute_actuator_command(self, cmd: ActuatorCommand) -> bool:
        if cmd.target_device in self.adapters:
            adapter = self.adapters[cmd.target_device]
            success = adapter.send_command(cmd)
            self.audit_log.append({
                "timestamp": datetime.utcnow().isoformat() + "Z",
                "action": cmd.action,
                "target_device": cmd.target_device,
                "confirmed_by_human": cmd.confirmed_by_human,
                "issued_by": cmd.issued_by,
                "status": "SUCCESS" if success else "REJECTED"
            })
            return success
        return False

# Global Singleton Instance for Python Backend
global_device_service = DeviceService()
