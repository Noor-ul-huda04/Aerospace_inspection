"""
Python Hardware Service
Provides High-Level API Methods for Physical AI Devices and Actuators
"""

from typing import Dict, Any, List, Optional
from python.devices.device_service import global_device_service
from python.types.device_types import ActuatorCommand

class HardwareService:
    """Python Hardware Service Wrapper"""
    
    def __init__(self):
        self.device_service = global_device_service

    def trigger_conveyor_release(self, device_id: str, operator_id: str, human_confirmed: bool) -> bool:
        if not human_confirmed:
            print(f"❌ [HardwareService] Release denied. Human operator confirmation required.")
            return False

        cmd = ActuatorCommand(
            command_id=f"cmd-rel-{int(__import__('time').time())}",
            target_device=device_id,
            action='RELEASE',
            confirmed_by_human=True,
            issued_by=operator_id
        )
        return self.device_service.execute_actuator_command(cmd)

    def emergency_stop(self, operator_id: str = "OPERATOR") -> bool:
        return self.device_service.emergency_stop_all(operator_id)

    def get_audit_trail(self) -> List[Dict[str, Any]]:
        return self.device_service.audit_log

global_hardware_service = HardwareService()
