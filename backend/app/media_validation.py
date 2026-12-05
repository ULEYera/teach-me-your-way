import re
from typing import Literal, Optional

from fastapi import HTTPException, status


MediaKind = Literal["audio", "image", "video"]


def sanitize_filename(name: str, default_ext: str = "") -> str:
    base = re.sub(r"[^A-Za-z0-9._-]+", "_", (name or "upload").strip())
    base = base.strip("._") or "upload"
    if default_ext and "." not in base:
        base = f"{base}.{default_ext}"
    return base[:100]


def normalize_mime(mime: str) -> str:
    return (mime or "").split(";")[0].strip().lower()


def detect_signature_kind(data: bytes) -> Optional[str]:
    """Return canonical MIME family detected from file magic bytes, or None."""
    if len(data) < 12:
        return None
    if data.startswith(b"\x89PNG\r\n\x1a\n"):
        return "image/png"
    if data.startswith(b"\xff\xd8\xff"):
        return "image/jpeg"
    if data.startswith(b"RIFF") and data[8:12] == b"WEBP":
        return "image/webp"
    if data.startswith(b"RIFF") and data[8:12] == b"WAVE":
        return "audio/wav"
    if data.startswith(b"\x1a\x45\xdf\xa3"):
        return "webm"
    if data.startswith(b"OggS"):
        return "audio/ogg"
    if data.startswith(b"ID3") or (data[0] == 0xFF and (data[1] & 0xE0) == 0xE0):
        return "audio/mpeg"
    if data[4:8] == b"ftyp":
        return "mp4_family"
    if data[4:8] in (b"moov", b"wide", b"mdat", b"free"):
        return "video/quicktime"
    return None


def validate_upload_bytes(
    data: bytes,
    declared_mime: str,
    kind: MediaKind,
    max_bytes: int,
    duration_sec: Optional[float] = None,
    max_duration_sec: Optional[float] = None,
) -> str:
    """Validate upload size, duration, MIME type, and file signature.

    Returns normalized MIME type. Raises HTTPException(400/413) on invalid input.
    """
    if not data:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Uploaded file is empty.",
        )
    if len(data) > max_bytes:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail=f"File exceeds server limit of {max_bytes // (1024 * 1024)} MB.",
        )
    if duration_sec is not None:
        if duration_sec < 0:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Media duration cannot be negative.",
            )
        if max_duration_sec is not None and duration_sec > max_duration_sec:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Media duration ({duration_sec:.1f}s) exceeds server limit of {max_duration_sec:.0f}s.",
            )

    norm_mime = normalize_mime(declared_mime)
    sig = detect_signature_kind(data)

    if kind == "image":
        allowed = {"image/jpeg", "image/jpg", "image/png", "image/webp"}
        if norm_mime not in allowed:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Unsupported image MIME type: {norm_mime or 'unknown'}.",
            )
        expected = "image/jpeg" if norm_mime == "image/jpg" else norm_mime
        if sig != expected:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Image file signature does not match declared MIME type {norm_mime}.",
            )
        return expected

    if kind == "audio":
        allowed_audio = {
            "audio/webm",
            "video/webm",
            "audio/ogg",
            "application/ogg",
            "audio/wav",
            "audio/wave",
            "audio/x-wav",
            "audio/mpeg",
            "audio/mp3",
            "audio/mp4",
            "audio/m4a",
            "audio/x-m4a",
        }
        if norm_mime not in allowed_audio:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Unsupported audio MIME type: {norm_mime or 'unknown'}.",
            )
        if norm_mime in {"audio/webm", "video/webm"}:
            if sig != "webm":
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Audio bytes do not match WebM signature.",
                )
            return "audio/webm"
        if norm_mime in {"audio/wav", "audio/wave", "audio/x-wav"}:
            if sig != "audio/wav":
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Audio bytes do not match WAV signature (do not label WebM as WAV).",
                )
            return "audio/wav"
        if norm_mime in {"audio/ogg", "application/ogg"}:
            if sig != "audio/ogg":
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Audio bytes do not match Ogg signature.",
                )
            return "audio/ogg"
        if norm_mime in {"audio/mpeg", "audio/mp3"}:
            if sig != "audio/mpeg":
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Audio bytes do not match MP3 signature.",
                )
            return "audio/mpeg"
        if norm_mime in {"audio/mp4", "audio/m4a", "audio/x-m4a"}:
            if sig != "mp4_family":
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Audio bytes do not match MP4/M4A signature.",
                )
            return "audio/mp4"

    if kind == "video":
        allowed_video = {"video/mp4", "video/webm", "video/quicktime"}
        if norm_mime not in allowed_video:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Unsupported video MIME type: {norm_mime or 'unknown'}.",
            )
        if norm_mime == "video/webm" and sig != "webm":
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Video bytes do not match WebM signature.",
            )
        if norm_mime == "video/mp4" and sig != "mp4_family":
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Video bytes do not match MP4 signature.",
            )
        if norm_mime == "video/quicktime" and sig not in ("mp4_family", "video/quicktime"):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Video bytes do not match QuickTime MOV signature.",
            )
        return norm_mime

    raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid media kind.")
