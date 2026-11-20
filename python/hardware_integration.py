"""
Python Hardware Integration Module
Manages BLE accelerometer & low-rate beacon simulation adapters (no RFID in D2).
"""

from typing import Dict, Any, List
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
            name="High-Rate 400 Hz Carrier Accelerometer Node",
            type="accel",
            adapter_type="SIMULATOR",
        )
        ble_config = DeviceConfig(
            device_id="KKM-S5-BEACON-01",
            name="KKM S5 Low-Rate Identity/Tilt Beacon (~2.5 Hz)",
            type="ble_position",
            adapter_type="SIMULATOR",
        )

        accel_adapter = self.device_service.register_device(accel_config)
        ble_adapter = self.device_service.register_device(ble_config)

        accel_adapter.on_reading(self._handle_reading)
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
                "quality": r.quality,
            }
            for r in self.active_readings[-10:]
        ]


global_hardware_integration = HardwareIntegrationService()
