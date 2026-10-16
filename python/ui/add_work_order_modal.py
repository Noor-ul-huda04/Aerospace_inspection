"""
Python Add Work Order Modal Component
"""

class AddWorkOrderModal:
    def render_html(self) -> str:
        return """
        <div style="background: #1E293B; padding: 16px; border-radius: 8px; color: white;">
            <h3>Create New Work Order</h3>
        </div>
        """

global_add_work_order_modal = AddWorkOrderModal()
