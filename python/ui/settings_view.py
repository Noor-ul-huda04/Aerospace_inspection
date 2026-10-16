"""
Python Hardware Settings View Component
Configures WebSocket Edge Gateway, WebBluetooth, WebSerial, and Device Timeout
"""

class SettingsView:
    """Python Hardware Settings View Component"""

    def render_html(self) -> str:
        return """
        <div style="padding: 24px; color: #F8FAFC;">
            <h1 style="font-size: 24px; font-weight: bold; margin-bottom: 8px;">Hardware Connection Settings</h1>
            <p style="color: #94A3B8; margin-bottom: 24px;">Configure Edge Gateway URL, WebBluetooth Accelerometer, and WebSerial RFID baud rates.</p>

            <div style="background: #1E293B; border: 1px solid #334155; border-radius: 8px; padding: 24px; max-width: 600px;">
                <div style="margin-bottom: 16px;">
                    <label style="display: block; font-size: 13px; color: #94A3B8; margin-bottom: 6px;">Edge Gateway WebSocket URL</label>
                    <input type="text" value="ws://localhost:8080" style="width: 100%; padding: 8px 12px; background: #0F172A; border: 1px solid #334155; border-radius: 6px; color: white;" />
                </div>
                <div style="margin-bottom: 16px;">
                    <label style="display: block; font-size: 13px; color: #94A3B8; margin-bottom: 6px;">Sensor Stale Threshold (ms)</label>
                    <input type="number" value="3000" style="width: 100%; padding: 8px 12px; background: #0F172A; border: 1px solid #334155; border-radius: 6px; color: white;" />
                </div>
                <button style="background: #0284C7; color: white; border: none; padding: 10px 20px; border-radius: 6px; font-weight: bold; cursor: pointer;">
                    Save Hardware Settings
                </button>
            </div>
        </div>
        """

global_settings_view = SettingsView()
