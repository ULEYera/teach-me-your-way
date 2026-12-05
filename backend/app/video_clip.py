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


def cut_video_clip(
    asset_id: str,
    video_bytes: bytes,
    mime_type: str,
    start_sec: Optional[float],
    end_sec: Optional[float],
) -> tuple[bytes, str, str]:
    """Physically trim a video segment using ffmpeg when available.

    Returns (bytes, content_type, clip_mode) where clip_mode is
    'server-cut' or 'full-fallback'.
    """
    if start_sec is None and end_sec is None:
        return video_bytes, mime_type, "full-fallback"

    s = max(0.0, float(start_sec)) if start_sec is not None else 0.0
    e = float(end_sec) if end_sec is not None else None
    if e is not None and e <= s:
        raise ValueError("Clip end_sec must be greater than start_sec.")

    ffmpeg_bin = shutil.which("ffmpeg")
    if not ffmpeg_bin:
        return video_bytes, mime_type, "full-fallback"

    _CLIP_CACHE_DIR.mkdir(parents=True, exist_ok=True)
    key_raw = f"{asset_id}:{len(video_bytes)}:{s:.3f}:{e if e is not None else 'end'}"
    cache_key = hashlib.sha256(key_raw.encode("ascii")).hexdigest()[:24]
    cached_path = _CLIP_CACHE_DIR / f"{cache_key}.mp4"
    if cached_path.exists():
        return cached_path.read_bytes(), "video/mp4", "server-cut"

    with tempfile.TemporaryDirectory() as tmpdir:
        in_path = Path(tmpdir) / f"source{_ext_for_mime(mime_type)}"
        out_path = Path(tmpdir) / "clip.mp4"
        in_path.write_bytes(video_bytes)

        cmd = [ffmpeg_bin, "-y", "-i", str(in_path), "-ss", f"{s:.3f}"]
        if e is not None:
            cmd.extend(["-t", f"{(e - s):.3f}"])
        cmd.extend(
            [
                "-vf",
                "scale=trunc(iw/2)*2:trunc(ih/2)*2",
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
            cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE, timeout=60
        )
        if proc.returncode != 0 or not out_path.exists() or out_path.stat().st_size == 0:
            return video_bytes, mime_type, "full-fallback"

        cut_bytes = out_path.read_bytes()
        cached_path.write_bytes(cut_bytes)
        return cut_bytes, "video/mp4", "server-cut"
