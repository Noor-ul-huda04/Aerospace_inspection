"""
Python Aerospace Dummy Test Case & Demo Reference Dataset
Demonstration rig data only; not certified flight hardware or AS9100 records.
"""

from typing import List, Dict, Any

AEROSPACE_COMPONENTS: List[Dict[str, Any]] = [
    {
        "id": "COMP-TB88-001",
        "partNumber": "TB-8840-HP",
        "name": "High-Pressure Turbine Blade Dummy Case",
        "category": "Turbine",
        "material": "Instrumented Aluminum / Foam-Lined Dummy Case",
        "specification": "D2 Handling Rig Primary Specimen",
        "status": "AVAILABLE",
        "healthScore": 98.5,
        "manufacturedDate": "2026-08-15",
        "serialNumber": "SN-2026-TB8840-00192",
        "location": "D2 Demonstration Rig",
        "inspectionCount": 14,
        "lastInspected": "2026-09-28T14:30:00Z",
    }
]

WORK_ORDERS: List[Dict[str, Any]] = [
    {
        "id": "WO-2026-8801",
        "partNumber": "TB-8840-HP",
        "componentName": "High-Pressure Turbine Blade Dummy Case",
        "priority": "HIGH",
        "status": "IN_PROGRESS",
        "assignedTechnician": "Tech. Sarah Jenkins (Badge #4091)",
        "dueDate": "2026-10-02",
    }
]

AUDIT_LOGS: List[Dict[str, Any]] = [
    {
        "id": "AUD-2026-001",
        "timestamp": "2026-09-29T06:15:00Z",
        "event_type": "HANDLING_EXCEEDED",
        "component_id": "COMP-TB88-001",
        "operator": "400 Hz High-Rate Accelerometer Node",
        "details": "Unusual handling detected — inspection required. Diverter tray opened, release gate locked.",
        "status": "QUARANTINED",
    }
]
