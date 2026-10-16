"""
Python Quarantine & Rework View Component
"""

class QuarantineReworkView:
    """Python Quarantine & Rework View Component"""

    def render_html(self) -> str:
        return """
        <div style="padding: 24px; color: #F8FAFC;">
            <h1 style="font-size: 24px; font-weight: bold; margin-bottom: 8px;">Quarantine & Rework Management</h1>
            <p style="color: #94A3B8; margin-bottom: 24px;">AS9100 Non-Conformance Disposition & Lockbox Tracking.</p>

            <div style="background: #1E293B; border: 1px solid #DC2626; border-radius: 8px; padding: 20px;">
                <h3 style="color: #EF4444; font-size: 16px; font-weight: bold; margin-bottom: 8px;">WS-9210-CF (Composite Wing Spar)</h3>
                <p style="font-size: 13px; color: #94A3B8; margin-bottom: 12px;">Quarantined automatically by Python Handling Engine after 3.2G shock exceedance.</p>
                <div style="display: flex; gap: 12px;">
                    <button style="background: #0284C7; color: white; border: none; padding: 8px 16px; border-radius: 6px; cursor: pointer;">Request Ultrasonic NDT</button>
                    <button style="background: #DC2626; color: white; border: none; padding: 8px 16px; border-radius: 6px; cursor: pointer;">Scrap Component</button>
                </div>
            </div>
        </div>
        """

global_quarantine_rework_view = QuarantineReworkView()
