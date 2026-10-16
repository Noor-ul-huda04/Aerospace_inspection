"""
Python Audit History View Component
Immutable AS9100 Audit Trail Display
"""

from python.devices.device_service import global_device_service

class AuditHistoryView:
    """Python Audit History Component"""

    def render_html(self) -> str:
        logs = global_device_service.audit_log
        rows = ""
        for log in logs:
            rows += f"""
            <tr style="border-bottom: 1px solid #334155;">
                <td style="padding: 12px; color: #94A3B8;">{log.get('timestamp')}</td>
                <td style="padding: 12px; font-weight: bold; color: #38BDF8;">{log.get('action')}</td>
                <td style="padding: 12px;">{log.get('operator', log.get('issued_by', 'SYS'))}</td>
                <td style="padding: 12px; color: #10B981;">{log.get('details', 'Actuator command logged.')}</td>
            </tr>
            """

        if not rows:
            rows = '<tr><td colspan="4" style="padding: 16px; color: #64748B; text-align: center;">No audit logs registered yet.</td></tr>'

        return f"""
        <div style="padding: 24px; color: #F8FAFC;">
            <h1 style="font-size: 24px; font-weight: bold; margin-bottom: 16px;">AS9100 Rev D Audit Trail</h1>
            <table style="width: 100%; text-align: left; border-collapse: collapse; background: #1E293B; border-radius: 8px;">
                <thead>
                    <tr style="background: #0F172A; color: #94A3B8; font-size: 13px;">
                        <th style="padding: 12px;">Timestamp</th>
                        <th style="padding: 12px;">Action</th>
                        <th style="padding: 12px;">Operator / System</th>
                        <th style="padding: 12px;">Details</th>
                    </tr>
                </thead>
                <tbody>{rows}</tbody>
            </table>
        </div>
        """

global_audit_history_view = AuditHistoryView()
