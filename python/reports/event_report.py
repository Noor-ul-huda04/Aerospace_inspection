"""
D2 Flagged Event Report Generator (Part D2)
Generates structured JSON reports and valid standalone PDF 1.4 reports for any flagged event.
"""

from datetime import datetime, timezone
from typing import Any, Dict, List


DISCLAIMER = "Demonstration design, not a certified aerospace inspection or safety system."


def build_event_report_json(event_record: Dict[str, Any], station_context: Dict[str, Any] = None) -> Dict[str, Any]:
    ctx = station_context or {}
    return {
        "report_type": "D2_FLAGGED_HANDLING_EVENT_REPORT",
        "generated_at_utc": datetime.now(timezone.utc).isoformat().replace("+00:00", "Z"),
        "disclaimer": DISCLAIMER,
        "event_id": event_record.get("event_id"),
        "window_id": event_record.get("window_id"),
        "session_id": event_record.get("session_id"),
        "component_id": event_record.get("component_id"),
        "beacon_id": event_record.get("beacon_id") or ctx.get("beacon_mac"),
        "data_source": event_record.get("data_source"),
        "data_age_sec": event_record.get("data_age_sec"),
        "features": event_record.get("features"),
        "rule_result": event_record.get("rule_result"),
        "model_result": {
            "classification": event_record.get("classification"),
            "model_version": event_record.get("model_version"),
            "model_status": event_record.get("model_status"),
            "score": event_record.get("score"),
            "uncalibrated": True,
        },
        "policy_decision": event_record.get("policy_decision") or event_record.get("decision"),
        "commands": event_record.get("commands") or [],
        "frames": [
            {
                "frame_id": f.get("frame_id"),
                "sha256": f.get("sha256"),
                "captured_at_utc": f.get("captured_at_utc"),
                "source_type": f.get("source_type"),
            }
            for f in (event_record.get("frames") or [])
        ],
        "camera_result": event_record.get("camera_result"),
        "camera_confidence": event_record.get("camera_confidence"),
        "final_disposition": event_record.get("final_disposition") or event_record.get("decision"),
        "latencies": event_record.get("latencies") or {
            "event_to_command_ms": event_record.get("latency_ms"),
            "event_to_camera_ms": event_record.get("camera_latency_ms"),
        },
    }


def _pdf_escape(text: str) -> str:
    clean = str(text or "").replace("\\", "\\\\").replace("(", "\\(").replace(")", "\\)")
    # Strip non-ASCII cleanly for standard PDF Type1 Helvetica encoding
    return "".join(ch if 32 <= ord(ch) <= 126 else "-" for ch in clean)


def build_event_report_pdf(report_data: Dict[str, Any]) -> bytes:
    """
    Generates a clean, valid single/multi-line PDF 1.4 document with zero external dependencies.
    """
    lines: List[str] = [
        "D2 AEROSPACE COMPONENT HANDLING INSPECTION - FLAGGED EVENT REPORT",
        f"Generated UTC: {report_data.get('generated_at_utc', '')}",
        f"Disclaimer: {DISCLAIMER}",
        "------------------------------------------------------------------------",
        f"Event ID:        {report_data.get('event_id', 'N/A')}",
        f"Window ID:       {report_data.get('window_id', 'N/A')}",
        f"Session ID:      {report_data.get('session_id', 'N/A')}",
        f"Component ID:    {report_data.get('component_id', 'N/A')}",
        f"Beacon ID:       {report_data.get('beacon_id', 'N/A')}",
        f"Data Source:     {report_data.get('data_source', 'N/A')} (age: {report_data.get('data_age_sec', 0)}s)",
        "",
        "MODEL & POLICY:",
        f"  Rule Result:     {report_data.get('rule_result', 'N/A')}",
        f"  Model Version:   {report_data.get('model_result', {}).get('model_version', 'N/A')}",
        f"  Model Status:    {report_data.get('model_result', {}).get('model_status', 'N/A')}",
        f"  Classification:  {report_data.get('model_result', {}).get('classification', 'N/A')}",
        f"  Uncalibrated:    {report_data.get('model_result', {}).get('score', 'null')}",
        f"  Final Dispos.:   {report_data.get('final_disposition', 'N/A')}",
        "",
        "FEATURES:",
    ]

    feats = report_data.get("features") or {}
    if isinstance(feats, dict) and feats:
        for k, v in feats.items():
            lines.append(f"  {k}: {v}")
    else:
        lines.append("  (No features extracted / clipped or missing history override)")

    lines.append("")
    lines.append("COMMANDS:")
    cmds = report_data.get("commands") or []
    if cmds:
        for c in cmds:
            lines.append(f"  - {c.get('command_id', '')}: {c.get('action', '')} -> {c.get('feedback', '')}")
    else:
        lines.append("  (No actuator commands recorded)")

    lines.append("")
    lines.append("CAMERA INSPECTION:")
    cam_res = report_data.get("camera_result") or {}
    if isinstance(cam_res, dict) and cam_res:
        lines.append(
            f"  Decision: {cam_res.get('decision', 'N/A')} | Quality: {cam_res.get('image_quality', 'N/A')} | Confidence: {report_data.get('camera_confidence', 'N/A')}"
        )
    else:
        lines.append("  Camera Decision: N/A")

    for f in (report_data.get("frames") or []):
        lines.append(f"  Frame {f.get('frame_id', '')} SHA256: {str(f.get('sha256', ''))[:32]}...")

    lat = report_data.get("latencies") or {}
    lines.append("")
    lines.append(
        f"LATENCIES: event->command={lat.get('event_to_command_ms', 'N/A')} ms | event->camera={lat.get('event_to_camera_ms', 'N/A')} ms"
    )

    content_ops = ["BT", "/F1 9 Tf", "45 760 Td", "13 TL"]
    for idx, line in enumerate(lines[:54]):
        op = f"({_pdf_escape(line)}) Tj"
        if idx == 0:
            content_ops.append(op)
        else:
            content_ops.append("T*")
            content_ops.append(op)
    content_ops.append("ET")
    stream_bytes = "\n".join(content_ops).encode("latin-1", errors="replace")

    objects = [
        b"1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n",
        b"2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n",
        b"3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>\nendobj\n",
        f"4 0 obj\n<< /Length {len(stream_bytes)} >>\nstream\n".encode("ascii") + stream_bytes + b"\nendstream\nendobj\n",
        b"5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Courier >>\nendobj\n",
    ]

    pdf = bytearray(b"%PDF-1.4\n")
    offsets: List[int] = [0]
    for obj in objects:
        offsets.append(len(pdf))
        pdf.extend(obj)

    xref_pos = len(pdf)
    pdf.extend(f"xref\n0 {len(objects) + 1}\n0000000000 65535 f \n".encode("ascii"))
    for off in offsets[1:]:
        pdf.extend(f"{off:010d} 00000 n \n".encode("ascii"))
    pdf.extend(
        f"trailer\n<< /Size {len(objects) + 1} /Root 1 0 R >>\nstartxref\n{xref_pos}\n%%EOF\n".encode("ascii")
    )
    return bytes(pdf)
