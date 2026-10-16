"""
Python Add Component Modal Component
"""

class AddComponentModal:
    def render_html(self) -> str:
        return """
        <div style="background: #1E293B; padding: 16px; border-radius: 8px; color: white;">
            <h3>Register New Component</h3>
        </div>
        """

global_add_component_modal = AddComponentModal()
