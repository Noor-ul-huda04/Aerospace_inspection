"""
Python Hardware Integration Module
Manages Sensor Subscriptions, WebBluetooth, WebSerial, and Edge Gateway Forwarding
"""

import time
from typing import Dict, Any, List, Callable
from python.devices.device_service import global_device_service
from python.types.device_types import DeviceConfig, NormalizedReading

class HardwareIntegrationService:
    """Python Hardware Integration Controller"""
    
    def __init__(self):
        self.device_service = global_device_service
        self.active_readings: List[NormalizedReading] = []
        self._setup_default_devices()

    def _setup_default_devices(self):
        accel_config = DeviceConfig(
            device_id="ACCEL-01-MAIN",
            name="Main Carrier Accelerometer",
            type="accel",
            adapter_type="SIMULATOR"
        )
        rfid_config = DeviceConfig(
            device_id="RFID-STATION-04",
            name="Gate 4 Serial RFID Reader",
            type="rfid",
            adapter_type="SIMULATOR"
        )
        ble_config = DeviceConfig(
            device_id="BLE-POS-MONITOR",
            name="BLE Indoor Positioning Beacon",
            type="ble_position",
            adapter_type="SIMULATOR"
        )

        accel_adapter = self.device_service.register_device(accel_config)
        rfid_adapter = self.device_service.register_device(rfid_config)
        ble_adapter = self.device_service.register_device(ble_config)

        accel_adapter.on_reading(self._handle_reading)
        rfid_adapter.on_reading(self._handle_reading)
        ble_adapter.on_reading(self._handle_reading)

    def _handle_reading(self, reading: NormalizedReading):
        self.active_readings.append(reading)
        if len(self.active_readings) > 100:
            self.active_readings.pop(0)

    def start_all(self):
        self.device_service.connect_all()

    def stop_all(self):
        self.device_service.disconnect_all()

    def get_latest_readings(self) -> List[Dict[str, Any]]:
        return [
            {
                "deviceId": r.device_id,
                "type": r.type,
                "value": r.value,
                "unit": r.unit,
                "timestamp": r.timestamp,
                "quality": r.quality
            }
            for r in self.active_readings[-10:]
        ]

global_hardware_integration = HardwareIntegrationService()
