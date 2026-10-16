"""
Python Executive Dashboard View Component
Renders High-Level Aerospace Quality Metrics, Pass Rates, and Health Gauges
"""

from python.data.aerospace_data import AEROSPACE_COMPONENTS, WORK_ORDERS
from python.devices.device_service import global_device_service

class DashboardView:
    """Python Dashboard View Component"""

    def render_html(self) -> str:
        total_parts = len(AEROSPACE_COMPONENTS)
        quarantined = sum(1 for p in AEROSPACE_COMPONENTS if p.get("status") == "QUARANTINED")
        approved = sum(1 for p in AEROSPACE_COMPONENTS if p.get("status") == "APPROVED")
        pass_rate = round((approved / max(total_parts, 1)) * 100, 1)

        return f"""
        <div style="padding: 24px; color: #F8FAFC;">
            <h1 style="font-size: 24px; font-weight: bold; margin-bottom: 8px;">Executive Quality Summary</h1>
            <p style="color: #94A3B8; margin-bottom: 24px;">Real-time AS9100 Rev D physical AI telemetry and quality control status.</p>

            <div style="display: grid; grid-template-columns: repeat(4, 1fr); gap: 16px; margin-bottom: 32px;">
                <div style="background: #1E293B; border: 1px solid #334155; border-radius: 8px; padding: 20px;">
                    <div style="color: #94A3B8; font-size: 13px; margin-bottom: 6px;">Total Monitored Parts</div>
                    <div style="font-size: 28px; font-weight: bold; color: #38BDF8;">{total_parts}</div>
                </div>
                <div style="background: #1E293B; border: 1px solid #334155; border-radius: 8px; padding: 20px;">
                    <div style="color: #94A3B8; font-size: 13px; margin-bottom: 6px;">AS9100 Pass Rate</div>
                    <div style="font-size: 28px; font-weight: bold; color: #10B981;">{pass_rate}%</div>
                </div>
                <div style="background: #1E293B; border: 1px solid #334155; border-radius: 8px; padding: 20px;">
                    <div style="color: #94A3B8; font-size: 13px; margin-bottom: 6px;">Quarantined Parts</div>
                    <div style="font-size: 28px; font-weight: bold; color: #EF4444;">{quarantined}</div>
                </div>
                <div style="background: #1E293B; border: 1px solid #334155; border-radius: 8px; padding: 20px;">
                    <div style="color: #94A3B8; font-size: 13px; margin-bottom: 6px;">Active Work Orders</div>
                    <div style="font-size: 28px; font-weight: bold; color: #F59E0B;">{len(WORK_ORDERS)}</div>
                </div>
            </div>
        </div>
        """

global_dashboard_view = DashboardView()
