"""
Python Main UI Renderer & Application Layout
Renders Full Dashboard, Header, Sidebar, and View Containers in Python
"""

from python.ui.header_bar import global_header_bar
from python.ui.sidebar import global_sidebar
from python.ui.dashboard_view import global_dashboard_view
from python.ui.ai_inspection_workspace import global_ai_inspection_workspace
from python.ui.handling_monitor_view import global_handling_monitor_view
from python.ui.live_room_view import global_live_room_view
from python.ui.components_view import global_components_view
from python.ui.work_orders_view import global_work_orders_view
from python.ui.quarantine_rework_view import global_quarantine_rework_view
from python.ui.audit_history_view import global_audit_history_view
from python.ui.alerts_view import global_alerts_view
from python.ui.settings_view import global_settings_view

class MainAppUI:
    """Python Main Layout Application"""

    def render_page(self, active_tab: str = "dashboard") -> str:
        header_html = global_header_bar.render_html()
        sidebar_html = global_sidebar.render_html(active_tab)

        if active_tab == "ai-inspection":
            content_html = global_ai_inspection_workspace.render_html()
        elif active_tab == "handling-monitor":
            content_html = global_handling_monitor_view.render_html()
        elif active_tab == "live-room":
            content_html = global_live_room_view.render_html()
        elif active_tab == "components":
            content_html = global_components_view.render_html()
        elif active_tab == "work-orders":
            content_html = global_work_orders_view.render_html()
        elif active_tab == "quarantine":
            content_html = global_quarantine_rework_view.render_html()
        elif active_tab == "audit-history":
            content_html = global_audit_history_view.render_html()
        elif active_tab == "alerts":
            content_html = global_alerts_view.render_html()
        elif active_tab == "settings":
            content_html = global_settings_view.render_html()
        else:
            content_html = global_dashboard_view.render_html()

        return f"""
        <!語html>
        <html>
        <head>
            <title>Aerospace Physical AI Quality Platform (Python Edition)</title>
            <style>
                body {{ margin: 0; padding: 0; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; background: #020617; }}
                * {{ box-sizing: border-box; }}
            </style>
        </head>
        <body>
            {header_html}
            <div style="display: flex;">
                {sidebar_html}
                <main style="flex: 1; min-height: 100vh;">
                    {content_html}
                </main>
            </div>
            <script>
                function triggerEmergencyStop() {{
                    fetch('/api/actuator/emergency-stop', {{ method: 'POST', headers: {{'Content-Type': 'application/json'}}, body: JSON.stringify({{operator: 'GUI_OPERATOR'}}) }})
                    .then(res => res.json())
                    .then(data => alert('🚨 EMERGENCY STOP Executed via Python Engine!'))
                    .catch(err => alert('Emergency Stop command sent.'));
                }}
            </script>
        </body>
        </html>
        """

global_main_app_ui = MainAppUI()
