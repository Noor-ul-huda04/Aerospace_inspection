"""
Python Sidebar UI Navigation Component
Renders Navigation Menu and Active Tab Selection in Python
"""

from typing import List, Dict

class Sidebar:
    """Python Sidebar Navigation Component"""

    def __init__(self):
        self.nav_items = [
            {"id": "dashboard", "label": "Executive Dashboard", "icon": "📊"},
            {"id": "ai-inspection", "label": "AI Inspection Workspace", "icon": "🔍"},
            {"id": "handling-monitor", "label": "Handling Telemetry", "icon": "📈"},
            {"id": "live-room", "label": "Live Room & Edge Gateway", "icon": "🎥"},
            {"id": "components", "label": "Component Catalog", "icon": "🧩"},
            {"id": "work-orders", "label": "Work Orders", "icon": "📋"},
            {"id": "quarantine", "label": "Quarantine & Rework", "icon": "⚠️"},
            {"id": "audit-history", "label": "Audit History", "icon": "📜"},
            {"id": "alerts", "label": "System Alerts", "icon": "🔔"},
            {"id": "settings", "label": "Hardware Settings", "icon": "⚙️"},
        ]

    def render_html(self, active_tab: str = "dashboard") -> str:
        items_html = ""
        for item in self.nav_items:
            is_active = item["id"] == active_tab
            bg = "#1E293B" if is_active else "transparent"
            color = "#38BDF8" if is_active else "#94A3B8"
            items_html += f"""
            <a href="?tab={item['id']}" style="display: flex; align-items: center; gap: 12px; padding: 10px 16px; margin-bottom: 4px; border-radius: 6px; text-decoration: none; background: {bg}; color: {color}; font-size: 14px; font-weight: 500;">
                <span>{item['icon']}</span>
                <span>{item['label']}</span>
            </a>
            """

        return f"""
        <aside style="width: 240px; background: #0F172A; border-right: 1px solid #1E293B; padding: 16px; min-height: 100vh;">
            <div style="margin-bottom: 24px; color: #64748B; font-size: 11px; font-weight: 700; letter-spacing: 1px; text-transform: uppercase;">
                Navigation Menu
            </div>
            {items_html}
        </aside>
        """

global_sidebar = Sidebar()
