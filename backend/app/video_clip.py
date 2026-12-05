import hashlib
import shutil
import subprocess
import tempfile
from pathlib import Path
from typing import Optional


_CLIP_CACHE_DIR = Path(tempfile.gettempdir()) / "tmyw_clips"


def _ext_for_mime(mime_type: str) -> str:
    m = (mime_type or "").lower()
    if "webm" in m:
        return ".webm"
    if "quicktime" in m:
        return ".mov"
    return ".mp4"


def _normalize_crop(
    crop: Optional[tuple[float, float, float, float]]
) -> Optional[tuple[float, float, float, float]]:
    if not crop:
        return None
    x, y, w, h = crop
    if x < 0 or y < 0 or x >= 0.95 or y >= 0.95 or w < 0.05 or h < 0.05 or w > 1.0 or h > 1.0:
        raise ValueError("Crop rectangle values out of normalized range [0..1].")
    if x + w > 1.001 or y + h > 1.001:
        raise ValueError("Crop rectangle exceeds frame bounds.")
    # Treat nearly full frame as uncropped
    if x <= 0.005 and y <= 0.005 and w >= 0.995 and h >= 0.995:
        return None
    w = min(w, 1.0 - x)
    h = min(h, 1.0 - y)
    return (round(x, 4), round(y, 4), round(w, 4), round(h, 4))


def cut_video_clip(
    asset_id: str,
    video_bytes: bytes,
    mime_type: str,
    start_sec: Optional[float],
    end_sec: Optional[float],
    crop: Optional[tuple[float, float, float, float]] = None,
) -> tuple[bytes, str, str]:
    """Physically trim and/or crop a video segment using ffmpeg when available.

    Returns (bytes, content_type, clip_mode) where clip_mode is
    'server-cut' or 'full-fallback'.
    """
    norm_crop = _normalize_crop(crop)
    if start_sec is None and end_sec is None and norm_crop is None:
        return video_bytes, mime_type, "full-fallback"

    s = max(0.0, float(start_sec)) if start_sec is not None else 0.0
    e = float(end_sec) if end_sec is not None else None
    if e is not None and e <= s:
        raise ValueError("Clip end_sec must be greater than start_sec.")

    ffmpeg_bin = shutil.which("ffmpeg")
    if not ffmpeg_bin:
        return video_bytes, mime_type, "full-fallback"

    _CLIP_CACHE_DIR.mkdir(parents=True, exist_ok=True)
    crop_key = f"{norm_crop[0]}:{norm_crop[1]}:{norm_crop[2]}:{norm_crop[3]}" if norm_crop else "full"
    key_raw = f"{asset_id}:{len(video_bytes)}:{s:.3f}:{e if e is not None else 'end'}:{crop_key}"
    cache_key = hashlib.sha256(key_raw.encode("ascii")).hexdigest()[:24]
    cached_path = _CLIP_CACHE_DIR / f"{cache_key}.mp4"
    if cached_path.exists():
        return cached_path.read_bytes(), "video/mp4", "server-cut"

    with tempfile.TemporaryDirectory() as tmpdir:
        in_path = Path(tmpdir) / f"source{_ext_for_mime(mime_type)}"
        out_path = Path(tmpdir) / "clip.mp4"
        in_path.write_bytes(video_bytes)

        vf_parts: list[str] = []
        if norm_crop is not None:
            cx, cy, cw, ch = norm_crop
            vf_parts.append(f"crop=iw*{cw:.4f}:ih*{ch:.4f}:iw*{cx:.4f}:ih*{cy:.4f}")
        vf_parts.append("scale=trunc(iw/2)*2:trunc(ih/2)*2")

        cmd = [ffmpeg_bin, "-y", "-i", str(in_path)]
        if start_sec is not None or end_sec is not None:
            cmd.extend(["-ss", f"{s:.3f}"])
            if e is not None:
                cmd.extend(["-t", f"{(e - s):.3f}"])
        cmd.extend(
            [
                "-vf",
                ",".join(vf_parts),
                "-c:v",
                "libx264",
                "-preset",
                "ultrafast",
                "-crf",
                "25",
                "-pix_fmt",
                "yuv420p",
                "-c:a",
                "aac",
                "-movflags",
                "+faststart",
                str(out_path),
            ]
        )

        proc = subprocess.run(
            cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE, timeout=120
        )
        if proc.returncode != 0 or not out_path.exists() or out_path.stat().st_size == 0:
            return video_bytes, mime_type, "full-fallback"

        cut_bytes = out_path.read_bytes()
        cached_path.write_bytes(cut_bytes)
        return cut_bytes, "video/mp4", "server-cut"
