"""Minimal preflight probe for Google Cloud Enterprise Gen AI models.

Usage (after setting GOOGLE_CLOUD_PROJECT, GCS_BUCKET_NAME, and ADC credentials):
    .venv/Scripts/python.exe backend/scripts/preflight_probe.py
"""

import io
import json
import math
import os
import struct
import time
import wave
from pathlib import Path

from google import genai
from google.genai import types

from backend.app.config import get_settings


def make_test_wav_bytes(duration_sec: float = 1.0, sample_rate: int = 16000) -> bytes:
    buf = io.BytesIO()
    with wave.open(buf, "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(sample_rate)
        frames = bytearray()
        for i in range(int(duration_sec * sample_rate)):
            val = int(4000 * math.sin(2.0 * math.pi * 440.0 * i / sample_rate))
            frames.extend(struct.pack("<h", val))
        wf.writeframes(bytes(frames))
    return buf.getvalue()


def make_test_png_bytes() -> bytes:
    """Create a minimal valid 64x64 solid warm-terracotta PNG using zlib/struct."""
    import zlib

    width, height = 64, 64
    raw_row = b"\x00" + (b"\xb4\x5f\x42" * width)
    raw_data = raw_row * height
    compressed = zlib.compress(raw_data)

    def chunk(tag: bytes, data: bytes) -> bytes:
        return (
            struct.pack(">I", len(data))
            + tag
            + data
            + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF)
        )

    ihdr = struct.pack(">IIBBBBB", width, height, 8, 2, 0, 0, 0)
    return (
        b"\x89PNG\r\n\x1a\n"
        + chunk(b"IHDR", ihdr)
        + chunk(b"IDAT", compressed)
        + chunk(b"IEND", b"")
    )


def main() -> None:
    import sys

    video_only = "--video-only" in sys.argv
    settings = get_settings()
    project = os.getenv("GOOGLE_CLOUD_PROJECT") or settings.google_cloud_project
    if not project:
        raise SystemExit("ERROR: Set GOOGLE_CLOUD_PROJECT before running preflight probes.")

    results: dict = {
        "project": project,
        "sdk_version": getattr(genai, "__version__", "unknown"),
        "probes": {},
    }

    out_dir = Path("local_data/probes")
    out_dir.mkdir(parents=True, exist_ok=True)
    saved_img_path = out_dir / "probe_illustration.png"
    probe_image_bytes = saved_img_path.read_bytes() if saved_img_path.exists() else None

    if not video_only:
        text_client = genai.Client(
            enterprise=True, project=project, location=settings.text_model_location
        )

        # 1. Audio probe (Gemini 4 Hydrogen)
        try:
            wav_bytes = make_test_wav_bytes()
            resp = text_client.models.generate_content(
                model=settings.audio_model,
                contents=[
                    types.Part.from_bytes(data=wav_bytes, mime_type="audio/wav"),
                    "Describe briefly what audio you hear (speech, tone, or silence).",
                ],
                config=types.GenerateContentConfig(
                    thinking_config=types.ThinkingConfig(
                        thinking_level=types.ThinkingLevel.LOW
                    ),
                    max_output_tokens=128,
                ),
            )
            results["probes"]["audio"] = {
                "status": "ok",
                "model": settings.audio_model,
                "location": settings.text_model_location,
                "response_preview": (resp.text or "")[:160],
            }
        except Exception as exc:
            results["probes"]["audio"] = {
                "status": "error",
                "model": settings.audio_model,
                "location": settings.text_model_location,
                "error": str(exc),
            }

        # 2. Vision probe (Gemini 4 Hydrogen)
        try:
            png_bytes = make_test_png_bytes()
            resp = text_client.models.generate_content(
                model=settings.vision_model,
                contents=[
                    types.Part.from_bytes(data=png_bytes, mime_type="image/png"),
                    "Identify the dominant color in this image in one short sentence.",
                ],
                config=types.GenerateContentConfig(
                    thinking_config=types.ThinkingConfig(
                        thinking_level=types.ThinkingLevel.LOW
                    ),
                    max_output_tokens=128,
                ),
            )
            results["probes"]["vision"] = {
                "status": "ok",
                "model": settings.vision_model,
                "location": settings.text_model_location,
                "response_preview": (resp.text or "")[:160],
            }
        except Exception as exc:
            results["probes"]["vision"] = {
                "status": "error",
                "model": settings.vision_model,
                "location": settings.text_model_location,
                "error": str(exc),
            }

        # 3. Image generation probe (Nano Banana 2.1 - no temperature/topP/topK/seed/JSON mode)
        image_client = genai.Client(
            enterprise=True, project=project, location=settings.image_model_location
        )
        try:
            img_resp = image_client.models.generate_content(
                model=settings.image_model,
                contents=(
                    "Warm editorial workshop illustration on ivory paper: neatly laid out tailor's "
                    "scissors, linen fabric rectangle, thread spool, and pins. No text."
                ),
                config=types.GenerateContentConfig(
                    response_modalities=["IMAGE"],
                    image_config=types.ImageConfig(aspect_ratio="16:9", image_size="1K"),
                ),
            )
            saved_path = None
            for cand in img_resp.candidates or []:
                for part in cand.content.parts or []:
                    if part.inline_data and part.inline_data.data:
                        probe_image_bytes = part.inline_data.data
                        saved_img_path.write_bytes(probe_image_bytes)
                        saved_path = saved_img_path
                        break
                if saved_path:
                    break
            results["probes"]["image"] = {
                "status": "ok" if saved_path else "no_image_returned",
                "model": settings.image_model,
                "location": settings.image_model_location,
                "saved_path": str(saved_path) if saved_path else None,
                "byte_count": len(probe_image_bytes) if probe_image_bytes else 0,
            }
        except Exception as exc:
            results["probes"]["image"] = {
                "status": "error",
                "model": settings.image_model,
                "location": settings.image_model_location,
                "error": str(exc),
            }

    # 4. Video generation probe (Veo 3.1 Fast - async operation in us-central1)
    video_client = genai.Client(
        enterprise=True, project=project, location=settings.video_model_location
    )
    try:
        video_cfg = types.GenerateVideosConfig(
            aspect_ratio="16:9",
            resolution="720p",
            duration_seconds=4,
            number_of_videos=1,
            generate_audio=False,
            output_gcs_uri=f"gs://{settings.gcs_bucket_name}/probes/veo"
            if settings.gcs_bucket_name
            else None,
        )
        src = types.GenerateVideosSource(
            prompt=(
                "Gentle slow overhead reveal of an illustrated sewing workbench on warm ivory paper "
                "with linen fabric and wooden spool, calm natural daylight."
            ),
            image=types.Image(image_bytes=probe_image_bytes, mime_type="image/png")
            if probe_image_bytes
            else None,
        )

        op = video_client.models.generate_videos(
            model=settings.video_model,
            source=src,
            config=video_cfg,
        )
        op_name = op.name
        polls = 0
        while not op.done and polls < 30:
            time.sleep(10)
            op = video_client.operations.get(op)
            polls += 1
        video_uri = None
        saved_video_path = None
        resp = getattr(op, "response", None) or getattr(op, "result", None)
        if resp and getattr(resp, "generated_videos", None):
            vid = resp.generated_videos[0].video
            video_uri = getattr(vid, "uri", None)
            if getattr(vid, "video_bytes", None):
                saved_video_path = out_dir / "probe_video.mp4"
                saved_video_path.write_bytes(vid.video_bytes)
        results["probes"]["video"] = {
            "status": "ok" if op.done and not op.error else ("error" if op.error else "timeout"),
            "model": settings.video_model,
            "location": settings.video_model_location,
            "operation_name": op_name,
            "done": bool(op.done),
            "error": str(op.error) if op.error else None,
            "video_uri": video_uri,
            "saved_video_path": str(saved_video_path) if saved_video_path else None,
        }
    except Exception as exc:
        results["probes"]["video"] = {
            "status": "error",
            "model": settings.video_model,
            "location": settings.video_model_location,
            "error": str(exc),
        }

    print(json.dumps(results, indent=2))


if __name__ == "__main__":
    main()
