"""
Python Header Bar UI Component
Renders Header Status, Connection Monitor, and Emergency Stop Controls in Python
"""

from typing import Dict, Any
from python.devices.device_service import global_device_service

class HeaderBar:
    """Python Header Bar Component"""

    def render_html(self, current_user: str = "Lead Inspector (AS9100)") -> str:
        status = "CONNECTED" if len(global_device_service.adapters) > 0 else "DISCONNECTED"
        status_color = "#10B981" if status == "CONNECTED" else "#EF4444"
        
        return f"""
        <header style="background: #0F172A; color: #F8FAFC; padding: 12px 24px; display: flex; justify-content: space-between; align-items: center; border-bottom: 1px solid #1E293B;">
            <div style="display: flex; align-items: center; gap: 16px;">
                <span style="font-size: 20px; font-weight: bold; color: #38BDF8;">✈️ Aerospace Physical AI</span>
                <span style="font-size: 12px; background: #1E293B; padding: 4px 8px; border-radius: 4px; border: 1px solid #334155;">AS9100 Rev D</span>
            </div>
            <div style="display: flex; align-items: center; gap: 20px;">
                <div style="display: flex; align-items: center; gap: 8px;">
                    <span style="width: 10px; height: 10px; border-radius: 50%; background: {status_color};"></span>
                    <span style="font-size: 13px; font-weight: 500;">Hardware: {status}</span>
                </div>
                <button onclick="triggerEmergencyStop()" style="background: #DC2626; color: white; border: none; padding: 8px 16px; border-radius: 6px; font-weight: bold; cursor: pointer; display: flex; align-items: center; gap: 6px;">
                    🚨 EMERGENCY STOP
                </button>
                <div style="font-size: 13px; color: #94A3B8;">👤 {current_user}</div>
            </div>
        </header>
        """

global_header_bar = HeaderBar()
