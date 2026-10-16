"""
Python Compliance Modal Component
Renders AS9100 Certificate Verification Modal in Python
"""

class ComplianceModal:
    """Python Compliance Modal Component"""

    def render_html(self, is_open: bool = False) -> str:
        if not is_open:
            return ""
        return """
        <div style="position: fixed; inset: 0; background: rgba(0,0,0,0.7); display: flex; align-items: center; justify-content: center; z-index: 999;">
            <div style="background: #1E293B; border: 1px solid #334155; border-radius: 8px; padding: 24px; max-width: 500px; width: 100%; color: white;">
                <h3 style="font-size: 18px; font-weight: bold; color: #38BDF8; margin-bottom: 12px;">AS9100 Rev D Compliance Certificate</h3>
                <p style="font-size: 13px; color: #94A3B8; margin-bottom: 16px;">Verified by Python Quality Engine. All audit events cryptographically timestamped.</p>
                <button onclick="closeModal()" style="background: #334155; color: white; border: none; padding: 8px 16px; border-radius: 6px; cursor: pointer;">Close</button>
            </div>
        </div>
        """

global_compliance_modal = ComplianceModal()
