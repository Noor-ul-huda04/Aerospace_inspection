"""
Python System Alerts View Component
"""

class AlertsView:
    """Python System Alerts Component"""

    def render_html(self) -> str:
        return """
        <div style="padding: 24px; color: #F8FAFC;">
            <h1 style="font-size: 24px; font-weight: bold; margin-bottom: 16px;">Active System Alerts</h1>
            <div style="background: #1E293B; border: 1px solid #F59E0B; border-radius: 8px; padding: 16px; margin-bottom: 12px;">
                <div style="font-weight: bold; color: #F59E0B; margin-bottom: 4px;">⚠️ Telemetry Notice: ACCEL-01-MAIN</div>
                <div style="font-size: 13px; color: #94A3B8;">Calibrated baseline shock sensor active.</div>
            </div>
        </div>
        """

global_alerts_view = AlertsView()
