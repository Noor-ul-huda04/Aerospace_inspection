"""
Python Component Detail Modal Component
"""

class ComponentDetailModal:
    """Python Component Detail Modal Component"""

    def render_html(self, component_id: str = "COMP-TB88-001") -> str:
        return f"""
        <div style="padding: 16px; background: #1E293B; border-radius: 8px; color: white;">
            <h4 style="color: #38BDF8;">Component Details: {component_id}</h4>
            <p style="font-size: 13px; color: #94A3B8;">Single-Crystal Superalloy CMSX-4 Turbine Blade</p>
        </div>
        """

global_component_detail_modal = ComponentDetailModal()
