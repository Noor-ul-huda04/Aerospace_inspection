"""
Python Aerospace State Context & Persistence Store
Maintains Application Active Tab, Components, Work Orders, and Active Hardware Connections
"""

from typing import List, Dict, Any
from python.data.aerospace_data import AEROSPACE_COMPONENTS, WORK_ORDERS
from python.devices.device_service import global_device_service

class AerospaceContext:
    """Python Aerospace Global Application Context"""

    def __init__(self):
        self.active_tab: str = "dashboard"
        self.components: List[Dict[str, Any]] = AEROSPACE_COMPONENTS
        self.work_orders: List[Dict[str, Any]] = WORK_ORDERS
        self.device_service = global_device_service

    def get_state() -> Dict[str, Any]:
        return {
            "activeTab": self.active_tab,
            "totalComponents": len(self.components),
            "totalWorkOrders": len(self.work_orders),
            "hardwareDevices": len(self.device_service.adapters)
        }

global_aerospace_context = AerospaceContext()
