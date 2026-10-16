"""
Python Work Orders View Component
"""

from python.data.aerospace_data import WORK_ORDERS

class WorkOrdersView:
    """Python Work Orders Component"""

    def render_html(self) -> str:
        rows = ""
        for wo in WORK_ORDERS:
            rows += f"""
            <tr style="border-bottom: 1px solid #334155;">
                <td style="padding: 12px; font-weight: bold; color: #38BDF8;">{wo['id']}</td>
                <td style="padding: 12px;">{wo['componentName']}</td>
                <td style="padding: 12px; color: #F59E0B;">{wo['priority']}</td>
                <td style="padding: 12px;">{wo['status']}</td>
                <td style="padding: 12px; color: #94A3B8;">{wo['assignedTechnician']}</td>
            </tr>
            """

        return f"""
        <div style="padding: 24px; color: #F8FAFC;">
            <h1 style="font-size: 24px; font-weight: bold; margin-bottom: 16px;">Active AS9100 Work Orders</h1>
            <table style="width: 100%; text-align: left; border-collapse: collapse; background: #1E293B; border-radius: 8px;">
                <thead>
                    <tr style="background: #0F172A; color: #94A3B8; font-size: 13px;">
                        <th style="padding: 12px;">WO ID</th>
                        <th style="padding: 12px;">Component</th>
                        <th style="padding: 12px;">Priority</th>
                        <th style="padding: 12px;">Status</th>
                        <th style="padding: 12px;">Technician</th>
                    </tr>
                </thead>
                <tbody>{rows}</tbody>
            </table>
        </div>
        """

global_work_orders_view = WorkOrdersView()
