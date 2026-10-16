"""
Python Live Room View Component
Edge Gateway WebSocket Stream & Spatial Physical AI Visualization
"""

class LiveRoomView:
    """Python Live Room Component"""

    def render_html(self) -> str:
        return """
        <div style="padding: 24px; color: #F8FAFC;">
            <h1 style="font-size: 24px; font-weight: bold; margin-bottom: 8px;">Live Inspection Room & Edge Gateway</h1>
            <p style="color: #94A3B8; margin-bottom: 24px;">Streaming from Edge Gateway (ws://localhost:8080) with Python WebSocket adapter.</p>
            <div style="background: #1E293B; border: 1px solid #334155; border-radius: 8px; padding: 20px;">
                <h3 style="color: #38BDF8; font-size: 16px; font-weight: bold; margin-bottom: 12px;">Active Sensors</h3>
                <div style="background: #0F172A; padding: 12px; border-radius: 6px; font-family: monospace; color: #10B981;">
                    [GATEWAY] ACCEL-01-MAIN: 1.01G | Quality: EXCELLENT | Status: ONLINE
                </div>
            </div>
        </div>
        """

global_live_room_view = LiveRoomView()
