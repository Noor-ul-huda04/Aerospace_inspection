"""
Python Component Catalog View Component
"""

from python.data.aerospace_data import AEROSPACE_COMPONENTS

class ComponentsView:
    """Python Component Catalog Component"""

    def render_html(self) -> str:
        rows = ""
        for comp in AEROSPACE_COMPONENTS:
            status_color = "#10B981" if comp["status"] == "APPROVED" else "#EF4444"
            rows += f"""
            <tr style="border-bottom: 1px solid #334155;">
                <td style="padding: 12px; font-weight: bold; color: #38BDF8;">{comp['partNumber']}</td>
                <td style="padding: 12px;">{comp['name']}</td>
                <td style="padding: 12px; color: #94A3B8;">{comp['material']}</td>
                <td style="padding: 12px;"><span style="color: {status_color}; font-weight: bold;">{comp['status']}</span></td>
                <td style="padding: 12px;">{comp['healthScore']}%</td>
            </tr>
            """

        return f"""
        <div style="padding: 24px; color: #F8FAFC;">
            <h1 style="font-size: 24px; font-weight: bold; margin-bottom: 16px;">Aerospace Component Catalog</h1>
            <table style="width: 100%; text-align: left; border-collapse: collapse; background: #1E293B; border-radius: 8px; overflow: hidden;">
                <thead>
                    <tr style="background: #0F172A; color: #94A3B8; font-size: 13px;">
                        <th style="padding: 12px;">Part Number</th>
                        <th style="padding: 12px;">Name</th>
                        <th style="padding: 12px;">Material</th>
                        <th style="padding: 12px;">Status</th>
                        <th style="padding: 12px;">Health Score</th>
                    </tr>
                </thead>
                <tbody>{rows}</tbody>
            </table>
        </div>
        """

global_components_view = ComponentsView()
