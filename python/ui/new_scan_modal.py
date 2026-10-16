"""
Python New Scan Modal Component
"""

class NewScanModal:
    def render_html(self) -> str:
        return """
        <div style="background: #1E293B; padding: 16px; border-radius: 8px; color: white;">
            <h3>Start New Visual / Telemetry Scan</h3>
        </div>
        """

global_new_scan_modal = NewScanModal()
