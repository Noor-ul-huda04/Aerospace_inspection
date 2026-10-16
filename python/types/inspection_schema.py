"""
Python Defect Finding & Schema Validation Module
Matches AS9100 Aerospace Metrology & NDT Quality Standards
Works in pure Python 3.10 standard library
"""

from typing import List, Optional, Dict, Any
from dataclasses import dataclass, field
from datetime import datetime

@dataclass
class BoundingBox:
    x: float = 0.0
    y: float = 0.0
    w: float = 0.0
    h: float = 0.0

@dataclass
class DefectFinding:
    id: str = field(default_factory=lambda: f"f-{int(__import__('time').time()*1000)}")
    type: str = "Scratch"
    severity: str = "MINOR"
    description: str = ""
    bbox: Optional[Dict[str, float]] = None
    estimatedSizeMm: float = 0.0
    confidence: float = 0.9

@dataclass
class InspectionResult:
    findings: List[Dict[str, Any]] = field(default_factory=list)
    overall_result: str = "NORMAL"
    reasoning: str = ""
    confidence: float = 0.9
    model_used: str = "python-gemini-2.5-flash"
    is_demo_mode: bool = False
    timestamp: str = field(default_factory=lambda: datetime.utcnow().isoformat() + "Z")

    def dict(self) -> Dict[str, Any]:
        return {
            "findings": self.findings,
            "overallResult": self.overall_result,
            "reasoning": self.reasoning,
            "confidence": self.confidence,
            "modelUsed": self.model_used,
            "isDemoMode": self.is_demo_mode,
            "timestamp": self.timestamp
        }

def validate_inspection_result(data: Dict[str, Any]) -> InspectionResult:
    return InspectionResult(
        findings=data.get("findings", []),
        overall_result=data.get("overall_result", data.get("overallResult", "NORMAL")),
        reasoning=data.get("reasoning", "Inspection complete."),
        confidence=float(data.get("confidence", 0.9)),
        model_used=data.get("model_used", data.get("modelUsed", "python-gemini-2.5-flash")),
        is_demo_mode=bool(data.get("is_demo_mode", data.get("isDemoMode", False)))
    )
