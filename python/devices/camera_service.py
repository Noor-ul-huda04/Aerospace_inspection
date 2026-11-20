"""
D2 Camera Service (Parts C1-C4 & D5)
Supports:
- USB camera selection (OpenCV VideoCapture if available)
- IP / ESP32-CAM HTTP snapshot URL
- Simulated camera source (SIMULATED frames generated deterministically as valid PNGs so the full workflow runs without hardware)

Enforces:
- Reference frame capture at session start
- 3-frame automatic inspection capture (1s apart default) stored with component_id, handling_event_id, and SHA-256 hashes
- Gemini vision when GEMINI_API_KEY is set, otherwise OpenCV / deterministic local image quality & diff inspection
- Strict JSON output: {image_quality: GOOD|POOR, anomalies:[], confidence, decision: PASS|FAIL|UNCERTAIN}
- Retry capture up to 2 times on POOR quality
- Missing image, camera offline/fault, POOR quality, FAIL, UNCERTAIN, or confidence < 0.90 are NEVER PASS
"""

import base64
import hashlib
import json
import os
import struct
import time
import urllib.request
import zlib
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional, Tuple

try:
    import cv2  # type: ignore
except ImportError:
    cv2 = None

try:
    import numpy as np  # type: ignore
except ImportError:
    np = None

DISCLAIMER = "Demonstration design, not a certified aerospace inspection or safety system."
GEMINI_API_KEY = os.environ.get("GEMINI_API_KEY", "")


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat().replace("+00:00", "Z")


def _png_chunk(tag: bytes, data: bytes) -> bytes:
    crc = zlib.crc32(tag + data) & 0xFFFFFFFF
    return struct.pack("!I", len(data)) + tag + data + struct.pack("!I", crc)


def generate_synthetic_png(
    width: int = 160,
    height: int = 120,
    scenario: str = "PASS",
    component_id: str = "COMP-TB88-001",
    frame_index: int = 0,
) -> bytes:
    """
    Generates a genuine uncompressed/deflated PNG image in pure Python (zero PIL/cv2 requirement)
    so simulated camera inspection always produces real hashable PNG bytes and valid preview data URLs.
    Scenarios:
      - PASS / GOOD: high-contrast calibration grid & dummy case outline, crisp sharpness
      - ANOMALY / FAIL: clear high-contrast dark surface scar across center region
      - POOR / DARK / BLUR: very dark uniform flat pixels (low sharpness + poor exposure)
      - UNCERTAIN: moderate haze/glare occlusion yielding borderline variance
    """
    sc = (scenario or "PASS").upper()
    rows: List[bytes] = []
    for y in range(height):
        row = bytearray([0])  # filter type 0
        for x in range(width):
            if sc in ("POOR", "DARK", "BLUR", "OCCLUDED"):
                # Uniform dark/low-contrast frame -> fails brightness & sharpness
                v = 14 + ((x + y) % 3)
                r, g, b = v, v, v + 2
            elif sc in ("FAIL", "ANOMALY"):
                # Good contrast background + visible anomaly band in center
                in_case = 24 <= x <= width - 24 and 18 <= y <= height - 18
                in_anomaly = (56 <= x <= 104 and 46 <= y <= 74) and ((x - y) % 5 != 0)
                if in_anomaly:
                    r, g, b = 215, 42, 42
                elif in_case:
                    checker = 18 if ((x // 8 + y // 8) % 2 == 0) else 0
                    r, g, b = 125 + checker, 140 + checker, 158 + checker
                else:
                    r, g, b = 45, 58, 76
            elif sc == "UNCERTAIN":
                # Heavy partial glare band reducing legibility
                if 35 <= x <= 125 and 30 <= y <= 90:
                    r, g, b = 238, 240, 242
                else:
                    r, g, b = 95, 102, 112
            else:
                # Nominal PASS: crisp instrumented case silhouette + fiducial corners
                in_case = 24 <= x <= width - 24 and 18 <= y <= height - 18
                border = (24 <= x <= 28 or width - 28 <= x <= width - 24 or 18 <= y <= 22 or height - 22 <= y <= height - 18) and in_case
                if border:
                    r, g, b = 56, 189, 248
                elif in_case:
                    checker = 22 if ((x // 10 + y // 10) % 2 == 0) else 0
                    shift = (frame_index * 2) % 6
                    r, g, b = 118 + checker + shift, 134 + checker, 152 + checker
                else:
                    r, g, b = 34, 46, 64
            row.extend((r & 0xFF, g & 0xFF, b & 0xFF))
        rows.append(bytes(row))

    raw_data = b"".join(rows)
    ihdr = struct.pack("!IIBBBBB", width, height, 8, 2, 0, 0, 0)
    idat = zlib.compress(raw_data, level=6)
    return b"\x89PNG\r\n\x1a\n" + _png_chunk(b"IHDR", ihdr) + _png_chunk(b"IDAT", idat) + _png_chunk(b"IEND", b"")


def _decode_png_rgb(png_bytes: bytes) -> Optional[Tuple[int, int, List[Tuple[int, int, int]]]]:
    """Lightweight pure-Python PNG RGB decoder for filter-0 PNGs (fallback when cv2 unavailable)."""
    if not png_bytes or not png_bytes.startswith(b"\x89PNG\r\n\x1a\n"):
        return None
    idx = 8
    width = height = 0
    color_type = 2
    idat_parts: List[bytes] = []
    while idx + 8 <= len(png_bytes):
        length = struct.unpack("!I", png_bytes[idx:idx + 4])[0]
        ctype = png_bytes[idx + 4:idx + 8]
        chunk_data = png_bytes[idx + 8:idx + 8 + length]
        idx += 12 + length
        if ctype == b"IHDR" and len(chunk_data) >= 10:
            width, height, _, color_type = struct.unpack("!IIBB", chunk_data[:10])
        elif ctype == b"IDAT":
            idat_parts.append(chunk_data)
        elif ctype == b"IEND":
            break
    if width <= 0 or height <= 0 or not idat_parts or color_type != 2:
        return None
    try:
        raw = zlib.decompress(b"".join(idat_parts))
    except Exception:
        return None
    stride = 1 + width * 3
    if len(raw) < stride * height:
        return None
    pixels: List[Tuple[int, int, int]] = []
    for y in range(height):
        base = y * stride
        if raw[base] != 0:
            return None
        row = raw[base + 1: base + stride]
        for x in range(0, len(row), 3):
            pixels.append((row[x], row[x + 1], row[x + 2]))
    return width, height, pixels


def _local_visual_check(
    frames: List[Dict[str, Any]],
    reference_frame: Optional[Dict[str, Any]] = None,
    min_confidence: float = 0.90,
) -> Dict[str, Any]:
    """
    OpenCV-first (pure-Python pixel fallback when cv2 absent) inspection check.
    Evaluates sharpness, brightness, occlusion/glare, and reference-vs-current difference.
    Strict JSON contract:
      { image_quality: GOOD|POOR, anomalies: [...], confidence: float, decision: PASS|FAIL|UNCERTAIN }
    """
    if not frames:
        return {
            "image_quality": "POOR",
            "anomalies": [{"type": "MISSING_IMAGE", "detail": "No inspection frames supplied."}],
            "confidence": 0.0,
            "decision": "UNCERTAIN",
            "engine": "local_vision_check",
            "summary": "Camera inspection fault: no frames available — component held.",
            "disclaimer": DISCLAIMER,
        }

    # Evaluate most representative middle/last frame + consistency across frames
    target_frame = frames[-1]
    raw_bytes = target_frame.get("raw_bytes")
    if not raw_bytes and isinstance(target_frame.get("image_data_url"), str) and ";base64," in target_frame["image_data_url"]:
        try:
            raw_bytes = base64.b64decode(target_frame["image_data_url"].split(";base64,", 1)[1])
        except Exception:
            raw_bytes = None

    if not raw_bytes:
        return {
            "image_quality": "POOR",
            "anomalies": [{"type": "CORRUPT_FRAME", "detail": "Frame bytes missing or undecodable."}],
            "confidence": 0.0,
            "decision": "UNCERTAIN",
            "engine": "local_vision_check",
            "summary": "Frame buffer missing image bytes — component held.",
            "disclaimer": DISCLAIMER,
        }

    mean_brightness = 0.0
    sharpness_score = 0.0
    glare_fraction = 0.0
    red_anomaly_fraction = 0.0
    ref_diff_score = 0.0

    if cv2 is not None and np is not None:
        arr = np.frombuffer(raw_bytes, dtype=np.uint8)
        img = cv2.imdecode(arr, cv2.IMREAD_COLOR)
        if img is not None:
            gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
            mean_brightness = float(np.mean(gray))
            sharpness_score = float(cv2.Laplacian(gray, cv2.CV_64F).var())
            glare_fraction = float(np.mean(gray > 234))
            b_ch, g_ch, r_ch = cv2.split(img)
            red_mask = (r_ch.astype(int) - g_ch.astype(int) > 90) & (r_ch.astype(int) - b_ch.astype(int) > 90)
            red_anomaly_fraction = float(np.mean(red_mask))
            if reference_frame and reference_frame.get("raw_bytes"):
                ref_arr = np.frombuffer(reference_frame["raw_bytes"], dtype=np.uint8)
                ref_img = cv2.imdecode(ref_arr, cv2.IMREAD_COLOR)
                if ref_img is not None and ref_img.shape == img.shape:
                    ref_diff_score = float(np.mean(np.abs(img.astype(float) - ref_img.astype(float))))
        else:
            raw_bytes = b""
    else:
        decoded = _decode_png_rgb(raw_bytes)
        if decoded is None:
            return {
                "image_quality": "POOR",
                "anomalies": [{"type": "UNREADABLE_IMAGE", "detail": "Unable to decode captured image frame."}],
                "confidence": 0.0,
                "decision": "UNCERTAIN",
                "engine": "local_vision_check",
                "summary": "Image frame could not be decoded — component held.",
                "disclaimer": DISCLAIMER,
            }
        w, h, pixels = decoded
        n = len(pixels)
        lums = [(0.299 * r + 0.587 * g + 0.114 * b) for r, g, b in pixels]
        mean_brightness = sum(lums) / n
        glare_fraction = sum(1 for lum in lums if lum > 234) / n
        red_anomaly_fraction = sum(1 for r, g, b in pixels if (r - g) > 90 and (r - b) > 90) / n

        # Horizontal gradient variance proxy for sharpness
        grad_sq = 0.0
        for idx in range(1, n):
            diff = lums[idx] - lums[idx - 1]
            grad_sq += diff * diff
        sharpness_score = grad_sq / max(1, n - 1)

        if reference_frame and reference_frame.get("raw_bytes"):
            ref_dec = _decode_png_rgb(reference_frame["raw_bytes"])
            if ref_dec and ref_dec[0] == w and ref_dec[1] == h:
                ref_px = ref_dec[2]
                ref_diff_score = sum(
                    (abs(p[0] - q[0]) + abs(p[1] - q[1]) + abs(p[2] - q[2])) / 3.0
                    for p, q in zip(pixels, ref_px)
                ) / n

    anomalies: List[Dict[str, Any]] = []

    if mean_brightness < 35.0 or sharpness_score < 20.0:
        return {
            "image_quality": "POOR",
            "anomalies": [
                {
                    "type": "IMAGE_QUALITY_POOR",
                    "detail": f"Low illumination ({mean_brightness:.1f}) or focus sharpness ({sharpness_score:.1f}).",
                }
            ],
            "confidence": 0.42,
            "decision": "UNCERTAIN",
            "engine": "opencv_local_check" if cv2 is not None else "local_pixel_check",
            "metrics": {
                "brightness": round(mean_brightness, 2),
                "sharpness": round(sharpness_score, 2),
                "glare_fraction": round(glare_fraction, 3),
                "reference_diff": round(ref_diff_score, 2),
            },
            "summary": "POOR image quality detected (dark/blurred/occluded); manual visual inspection required.",
            "disclaimer": DISCLAIMER,
        }

    if glare_fraction > 0.25:
        anomalies.append(
            {
                "type": "SURFACE_GLARE_OCCLUSION",
                "detail": f"Specular glare covering {glare_fraction * 100:.1f}% of surface restricts reliable assessment.",
            }
        )
        return {
            "image_quality": "GOOD",
            "anomalies": anomalies,
            "confidence": 0.72,
            "decision": "UNCERTAIN",
            "engine": "opencv_local_check" if cv2 is not None else "local_pixel_check",
            "metrics": {
                "brightness": round(mean_brightness, 2),
                "sharpness": round(sharpness_score, 2),
                "glare_fraction": round(glare_fraction, 3),
                "reference_diff": round(ref_diff_score, 2),
            },
            "summary": "Surface partially obscured by glare — UNCERTAIN inspection result, component held.",
            "disclaimer": DISCLAIMER,
        }

    if red_anomaly_fraction > 0.04 or ref_diff_score > 14.0:
        anomalies.append(
            {
                "type": "VISIBLE_ANOMALY_CANDIDATE",
                "detail": (
                    f"Visible anomaly candidates detected compared to baseline "
                    f"(contrast mark={red_anomaly_fraction * 100:.1f}%, ref_diff={ref_diff_score:.1f})."
                ),
            }
        )
        return {
            "image_quality": "GOOD",
            "anomalies": anomalies,
            "confidence": 0.96,
            "decision": "FAIL",
            "engine": "opencv_local_check" if cv2 is not None else "local_pixel_check",
            "metrics": {
                "brightness": round(mean_brightness, 2),
                "sharpness": round(sharpness_score, 2),
                "glare_fraction": round(glare_fraction, 3),
                "reference_diff": round(ref_diff_score, 2),
            },
            "summary": "Unusual handling detected — inspection required. Visible anomaly candidates flagged during visual check.",
            "disclaimer": DISCLAIMER,
        }

    return {
        "image_quality": "GOOD",
        "anomalies": [],
        "confidence": 0.96,
        "decision": "PASS",
        "engine": "opencv_local_check" if cv2 is not None else "local_pixel_check",
        "metrics": {
            "brightness": round(mean_brightness, 2),
            "sharpness": round(sharpness_score, 2),
            "glare_fraction": round(glare_fraction, 3),
            "reference_diff": round(ref_diff_score, 2),
        },
        "summary": "No visible anomaly detected across captured frames.",
        "disclaimer": DISCLAIMER,
    }


class CameraService:
    """
    CameraService for D2 station automated visual inspection (Parts C1-C4 & D5).
    Supports USB camera, IP/ESP32-CAM snapshot URL, and SIMULATED camera source.
    """

    def __init__(self, config: Optional[Dict[str, Any]] = None):
        cfg = config or {}
        self.source: str = str(cfg.get("source", "SIMULATED")).upper()  # USB | IP_ESP32_CAM | SIMULATED
        self.usb_device_index: int = int(cfg.get("usb_device_index", 0))
        self.stream_url: str = str(cfg.get("stream_url", ""))
        self.frames_per_inspection: int = int(cfg.get("frames_per_inspection", 3))
        self.frame_interval_sec: float = float(cfg.get("frame_interval_sec", 1.0))
        self.max_quality_retries: int = int(cfg.get("max_quality_retries", 2))
        self.min_confidence: float = float(cfg.get("min_confidence", 0.90))

        self.camera_online: bool = True
        self.simulated_scenario: str = "PASS"  # PASS | FAIL | POOR | UNCERTAIN | OFFLINE
        self.reference_frame: Optional[Dict[str, Any]] = None
        self.latest_preview_frame: Optional[Dict[str, Any]] = None
        self.latest_inspection_result: Optional[Dict[str, Any]] = None
        self.last_exception: Optional[str] = None
        self.captured_frames_log: List[Dict[str, Any]] = []

    def configure(
        self,
        *,
        source: Optional[str] = None,
        usb_device_index: Optional[int] = None,
        stream_url: Optional[str] = None,
        simulated_scenario: Optional[str] = None,
        camera_online: Optional[bool] = None,
    ) -> Dict[str, Any]:
        if source is not None:
            norm = str(source).strip().upper()
            if norm not in ("USB", "IP_ESP32_CAM", "SIMULATED"):
                raise ValueError(f"Unsupported camera source '{source}'. Use USB, IP_ESP32_CAM, or SIMULATED.")
            self.source = norm
        if usb_device_index is not None:
            self.usb_device_index = int(usb_device_index)
        if stream_url is not None:
            self.stream_url = str(stream_url).strip()
        if simulated_scenario is not None:
            self.simulated_scenario = str(simulated_scenario).strip().upper()
            if self.simulated_scenario == "OFFLINE":
                self.camera_online = False
            elif camera_online is None:
                self.camera_online = True
        if camera_online is not None:
            self.camera_online = bool(camera_online)
        return self.get_status()

    def _grab_single_frame_bytes(self, component_id: str, frame_index: int = 0, scenario_override: Optional[str] = None) -> Tuple[bytes, str]:
        if not self.camera_online:
            raise RuntimeError("Camera offline or disconnected.")

        if self.source == "USB":
            if cv2 is None:
                raise RuntimeError(f"USB camera device #{self.usb_device_index} unavailable (OpenCV / video device not attached).")
            cap = cv2.VideoCapture(self.usb_device_index)
            try:
                if not cap.isOpened():
                    raise RuntimeError(f"USB camera #{self.usb_device_index} failed to open.")
                ok, frame = cap.read()
                if not ok or frame is None:
                    raise RuntimeError(f"USB camera #{self.usb_device_index} returned empty frame.")
                ok_enc, buf = cv2.imencode(".png", frame)
                if not ok_enc:
                    raise RuntimeError("Failed to encode USB camera frame to PNG.")
                return bytes(buf), "LIVE"
            finally:
                cap.release()

        if self.source == "IP_ESP32_CAM":
            if not self.stream_url:
                raise RuntimeError("IP / ESP32-CAM stream URL is empty.")
            req = urllib.request.Request(self.stream_url, headers={"Accept": "image/jpeg,image/png"})
            with urllib.request.urlopen(req, timeout=3.0) as resp:
                data = resp.read()
                if not data:
                    raise RuntimeError("IP / ESP32-CAM returned empty snapshot payload.")
                return data, "LIVE"

        # SIMULATED source (D5)
        sc = (scenario_override or self.simulated_scenario or "PASS").upper()
        if sc == "OFFLINE":
            raise RuntimeError("Simulated camera set to OFFLINE fault state.")
        return generate_synthetic_png(scenario=sc, component_id=component_id, frame_index=frame_index), "SIMULATED"

    def capture_frame_record(
        self,
        *,
        component_id: str,
        event_id: str,
        frame_index: int = 0,
        role: str = "INSPECTION",
        scenario_override: Optional[str] = None,
    ) -> Dict[str, Any]:
        raw_bytes, src_label = self._grab_single_frame_bytes(
            component_id=component_id,
            frame_index=frame_index,
            scenario_override=scenario_override,
        )
        sha256_hex = hashlib.sha256(raw_bytes).hexdigest()
        b64 = base64.b64encode(raw_bytes).decode("ascii")
        ts_utc = utc_now_iso()
        frame_id = f"FRM-{event_id}-{role[:3]}-{frame_index + 1}-{sha256_hex[:6].upper()}"

        rec = {
            "frame_id": frame_id,
            "role": role,
            "component_id": component_id,
            "event_id": event_id,
            "source": self.source,
            "source_type": src_label,
            "captured_at_utc": ts_utc,
            "sha256": sha256_hex,
            "size_bytes": len(raw_bytes),
            "image_data_url": f"data:image/png;base64,{b64}",
            "raw_bytes": raw_bytes,
        }
        self.latest_preview_frame = {k: v for k, v in rec.items() if k != "raw_bytes"}
        return rec

    def capture_reference_frame(self, component_id: str, session_id: str) -> Dict[str, Any]:
        """Captures nominal session-start reference frame for visual comparison."""
        try:
            rec = self.capture_frame_record(
                component_id=component_id,
                event_id=f"REF-{session_id}",
                frame_index=0,
                role="REFERENCE",
                scenario_override="PASS" if self.source == "SIMULATED" else None,
            )
            self.reference_frame = rec
            self.last_exception = None
            return {k: v for k, v in rec.items() if k != "raw_bytes"}
        except Exception as exc:
            self.last_exception = str(exc)
            raise

    def capture_and_inspect(
        self,
        *,
        component_id: str,
        event_id: str,
        interval_sec: Optional[float] = None,
        scenario_override: Optional[str] = None,
        retry_scenarios: Optional[List[str]] = None,
    ) -> Dict[str, Any]:
        """
        C2-C4 Automated Inspection:
        - Captures 3 frames (default 1.0 s apart) stored against component_id and event_id with SHA-256 hashes.
        - Runs Gemini Vision (if GEMINI_API_KEY configured) or local OpenCV/pixel check.
        - Retries capture up to 2 times (3 attempts total) when image_quality == 'POOR'.
        - Missing image, camera offline/fault, POOR quality, FAIL, UNCERTAIN, or confidence < 0.90 are NEVER PASS.
        """
        t0 = time.perf_counter()
        delay_sec = self.frame_interval_sec if interval_sec is None else float(interval_sec)
        max_attempts = 1 + self.max_quality_retries
        attempts_log: List[Dict[str, Any]] = []
        final_frames: List[Dict[str, Any]] = []
        final_eval: Optional[Dict[str, Any]] = None

        for attempt in range(max_attempts):
            attempt_scenario = (
                retry_scenarios[attempt]
                if retry_scenarios and attempt < len(retry_scenarios)
                else scenario_override
            )
            try:
                batch: List[Dict[str, Any]] = []
                for idx in range(self.frames_per_inspection):
                    if idx > 0 and delay_sec > 0:
                        time.sleep(delay_sec)
                    rec = self.capture_frame_record(
                        component_id=component_id,
                        event_id=event_id,
                        frame_index=attempt * self.frames_per_inspection + idx,
                        role="INSPECTION",
                        scenario_override=attempt_scenario,
                    )
                    batch.append(rec)
                final_frames = batch
            except Exception as exc:
                self.last_exception = f"Camera fault during capture for {event_id}: {exc}"
                fault_res = {
                    "status": "FAULT",
                    "event_id": event_id,
                    "component_id": component_id,
                    "source": self.source,
                    "source_type": "LIVE" if self.source in ("USB", "IP_ESP32_CAM") else "SIMULATED",
                    "image_quality": "POOR",
                    "anomalies": [{"type": "CAMERA_OFFLINE_OR_FAULT", "detail": str(exc)}],
                    "confidence": 0.0,
                    "decision": "UNCERTAIN",
                    "passed": False,
                    "release_permitted_by_camera": False,
                    "exception_raised": self.last_exception,
                    "retries_used": attempt,
                    "frames": [],
                    "latency_ms": round((time.perf_counter() - t0) * 1000.0, 2),
                    "timestamp_utc": utc_now_iso(),
                    "disclaimer": DISCLAIMER,
                }
                self.latest_inspection_result = fault_res
                return fault_res

            # Evaluate batch: Gemini Vision if API key set, otherwise local OpenCV/pixel check
            eval_res = self._evaluate_batch(final_frames, component_id=component_id, event_id=event_id)
            attempts_log.append(
                {
                    "attempt": attempt + 1,
                    "image_quality": eval_res["image_quality"],
                    "decision": eval_res["decision"],
                    "confidence": eval_res["confidence"],
                }
            )
            final_eval = eval_res
            if eval_res["image_quality"] != "POOR":
                break

        assert final_eval is not None
        passed = (
            final_eval["image_quality"] == "GOOD"
            and final_eval["decision"] == "PASS"
            and float(final_eval.get("confidence", 0.0)) >= self.min_confidence
        )
        exception_raised: Optional[str] = None
        if not passed:
            exception_raised = (
                f"Camera inspection did not pass (quality={final_eval['image_quality']}, "
                f"decision={final_eval['decision']}, confidence={final_eval.get('confidence', 0.0):.2f} < {self.min_confidence:.2f} or anomaly). "
                f"Component stays held; gate remains closed."
            )
            self.last_exception = exception_raised
        else:
            self.last_exception = None

        public_frames = [{k: v for k, v in f.items() if k != "raw_bytes"} for f in final_frames]
        self.captured_frames_log.extend(public_frames)
        if len(self.captured_frames_log) > 100:
            self.captured_frames_log = self.captured_frames_log[-100:]

        result = {
            "status": "COMPLETE" if passed else "HOLD",
            "event_id": event_id,
            "component_id": component_id,
            "source": self.source,
            "source_type": "LIVE" if self.source in ("USB", "IP_ESP32_CAM") else "SIMULATED",
            "image_quality": final_eval["image_quality"],
            "anomalies": final_eval["anomalies"],
            "confidence": round(float(final_eval.get("confidence", 0.0)), 4),
            "decision": final_eval["decision"],
            "passed": passed,
            "release_permitted_by_camera": passed,
            "exception_raised": exception_raised,
            "retries_used": max(0, len(attempts_log) - 1),
            "attempts": attempts_log,
            "engine": final_eval.get("engine", "local_vision_check"),
            "summary": final_eval.get("summary", ""),
            "frames": public_frames,
            "reference_frame_sha256": self.reference_frame.get("sha256") if self.reference_frame else None,
            "latency_ms": round((time.perf_counter() - t0) * 1000.0, 2),
            "timestamp_utc": utc_now_iso(),
            "disclaimer": DISCLAIMER,
        }
        self.latest_inspection_result = result
        return result

    def _evaluate_batch(self, frames: List[Dict[str, Any]], *, component_id: str, event_id: str) -> Dict[str, Any]:
        # Run local OpenCV/pixel check first for objective image_quality/sharpness/brightness
        local_res = _local_visual_check(frames, reference_frame=self.reference_frame, min_confidence=self.min_confidence)
        if not GEMINI_API_KEY or not frames:
            return local_res

        # When GEMINI_API_KEY is available and image quality is not POOR, query Gemini Vision using strict JSON contract
        if local_res["image_quality"] == "POOR":
            return local_res

        try:
            sample_b64 = base64.b64encode(frames[-1]["raw_bytes"]).decode("ascii")
            prompt = (
                f"Inspect this dummy aerospace case image for component {component_id} (event {event_id}). "
                f"{DISCLAIMER} Use wording 'visible anomaly candidates' or 'no visible anomaly detected'. "
                "Do NOT claim microstructural damage, fatigue, delamination, airworthiness, or AS9100 compliance. "
                "Return strict JSON: "
                '{"image_quality":"GOOD"|"POOR","anomalies":[{"type":"string","detail":"string"}],"confidence":0.0-1.0,"decision":"PASS"|"FAIL"|"UNCERTAIN"}'
            )
            url = f"https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key={GEMINI_API_KEY}"
            body = {
                "contents": [
                    {
                        "parts": [
                            {"inlineData": {"mimeType": "image/png", "data": sample_b64}},
                            {"text": prompt},
                        ]
                    }
                ],
                "generationConfig": {"responseMimeType": "application/json"},
            }
            req = urllib.request.Request(
                url,
                data=json.dumps(body).encode("utf-8"),
                headers={"Content-Type": "application/json"},
            )
            with urllib.request.urlopen(req, timeout=8) as resp:
                raw = json.loads(resp.read().decode("utf-8"))
                parsed = json.loads(raw["candidates"][0]["content"]["parts"][0]["text"])
                quality = str(parsed.get("image_quality", local_res["image_quality"])).upper()
                decision = str(parsed.get("decision", local_res["decision"])).upper()
                conf = float(parsed.get("confidence", local_res["confidence"]))
                if quality not in ("GOOD", "POOR"):
                    quality = "POOR"
                if decision not in ("PASS", "FAIL", "UNCERTAIN"):
                    decision = "UNCERTAIN"
                return {
                    "image_quality": quality,
                    "anomalies": parsed.get("anomalies", []),
                    "confidence": conf,
                    "decision": decision,
                    "engine": "gemini-2.5-flash-vision",
                    "summary": "no visible anomaly detected" if decision == "PASS" else "visible anomaly candidates flagged",
                    "disclaimer": DISCLAIMER,
                }
        except Exception:
            return local_res

    def get_status(self) -> Dict[str, Any]:
        if not self.latest_preview_frame and self.camera_online and self.source == "SIMULATED":
            try:
                self.capture_frame_record(
                    component_id="COMP-TB88-001",
                    event_id="PREVIEW",
                    role="PREVIEW",
                )
            except Exception as exc:
                self.last_exception = str(exc)

        src_type = "LIVE" if self.source in ("USB", "IP_ESP32_CAM") else "SIMULATED"
        return {
            "source": self.source,
            "source_type": src_type,
            "usb_device_index": self.usb_device_index,
            "stream_url": self.stream_url,
            "camera_online": self.camera_online,
            "simulated_scenario": self.simulated_scenario,
            "frames_per_inspection": self.frames_per_inspection,
            "frame_interval_sec": self.frame_interval_sec,
            "max_quality_retries": self.max_quality_retries,
            "min_confidence": self.min_confidence,
            "last_exception": self.last_exception,
            "reference_frame": {k: v for k, v in self.reference_frame.items() if k != "raw_bytes"} if self.reference_frame else None,
            "latest_preview_frame": self.latest_preview_frame,
            "latest_inspection_result": self.latest_inspection_result,
            "timestamp_utc": utc_now_iso(),
        }
