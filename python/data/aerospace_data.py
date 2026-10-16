"""
Python Aerospace Components & Reference Dataset
Contains AS9100 Verified Parts, Golden Master Models, and Work Orders
"""

from typing import List, Dict, Any

AEROSPACE_COMPONENTS: List[Dict[str, Any]] = [
    {
        "id": "COMP-TB88-001",
        "partNumber": "TB-8840-HP",
        "name": "High-Pressure Turbine Blade",
        "category": "Turbine",
        "material": "Single-Crystal Superalloy CMSX-4",
        "specification": "AS9100-TB-2024",
        "status": "APPROVED",
        "healthScore": 98.5,
        "manufacturedDate": "2026-08-15",
        "serialNumber": "SN-2026-TB8840-00192",
        "location": "Station 04 - AI Inspection Bay",
        "inspectionCount": 14,
        "lastInspected": "2026-09-28T14:30:00Z"
    },
    {
        "id": "COMP-WS92-002",
        "partNumber": "WS-9210-CF",
        "name": "Composite Wing Spar Section",
        "category": "Aerostructure",
        "material": "Carbon Fiber Reinforced Polymer (CFRP)",
        "specification": "AS9100-WS-2024",
        "status": "QUARANTINED",
        "healthScore": 64.0,
        "manufacturedDate": "2026-09-01",
        "serialNumber": "SN-2026-WS9210-00045",
        "location": "Quarantine Lockbox #2",
        "inspectionCount": 6,
        "lastInspected": "2026-09-29T08:15:00Z"
    },
    {
        "id": "COMP-AV14-003",
        "partNumber": "AV-1400-TI",
        "name": "Titanium Actuator Valve Body",
        "category": "Hydraulics",
        "material": "Ti-6Al-4V Grade 5 Titanium",
        "specification": "AS9100-AV-2024",
        "status": "APPROVED",
        "healthScore": 99.1,
        "manufacturedDate": "2026-07-20",
        "serialNumber": "SN-2026-AV1400-00812",
        "location": "Assembly Line 01",
        "inspectionCount": 22,
        "lastInspected": "2026-09-29T11:00:00Z"
    }
]

WORK_ORDERS: List[Dict[str, Any]] = [
    {
        "id": "WO-2026-8801",
        "partNumber": "TB-8840-HP",
        "componentName": "High-Pressure Turbine Blade",
        "priority": "HIGH",
        "status": "IN_PROGRESS",
        "assignedTechnician": "Tech. Sarah Jenkins (Cert #4091)",
        "dueDate": "2026-10-02"
    },
    {
        "id": "WO-2026-8802",
        "partNumber": "WS-9210-CF",
        "componentName": "Composite Wing Spar Section",
        "priority": "CRITICAL",
        "status": "QUARANTINE_REVIEW",
        "assignedTechnician": "Lead Inspector Mark Vance (Cert #1002)",
        "dueDate": "2026-09-30"
    }
]

AUDIT_LOGS: List[Dict[str, Any]] = [
    {
        "id": "AUD-2026-001",
        "timestamp": "2026-09-29T06:15:00Z",
        "event_type": "HANDLING_EXCEEDED",
        "component_id": "COMP-WS92-002",
        "operator": "BLE Acceleration Node #01",
        "details": "Peak 3.82G impact detected. Automated tray mechanism opened, release gate locked.",
        "status": "QUARANTINED"
    },
    {
        "id": "AUD-2026-002",
        "timestamp": "2026-09-28T14:30:00Z",
        "event_type": "VISUAL_INSPECTION_PASS",
        "component_id": "COMP-TB88-001",
        "operator": "AI Vision Subsystem",
        "details": "Multimodal inspection completed with 98.5% compliance score.",
        "status": "APPROVED"
    }
]

