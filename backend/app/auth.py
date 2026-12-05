import base64
import hashlib
import hmac
import json
import secrets
import time
from typing import Optional

from fastapi import Cookie, Depends, HTTPException, Response, status
from pydantic import BaseModel

from .config import Settings, get_settings

SESSION_COOKIE_NAME = "tmyw_session"
SESSION_TTL_SECONDS = 60 * 60 * 24  # 24 hours


class SessionData(BaseModel):
    sid: str
    authorized: bool = False
    iat: int
    exp: int


def _sign_payload(payload_b64: str, secret: str) -> str:
    sig = hmac.new(secret.encode("utf-8"), payload_b64.encode("ascii"), hashlib.sha256).digest()
    return base64.urlsafe_b64encode(sig).decode("ascii").rstrip("=")


def encode_session(session: SessionData, secret: str) -> str:
    raw = json.dumps(session.model_dump(), separators=(",", ":"), sort_keys=True).encode("utf-8")
    payload_b64 = base64.urlsafe_b64encode(raw).decode("ascii").rstrip("=")
    sig = _sign_payload(payload_b64, secret)
    return f"{payload_b64}.{sig}"


def decode_session(token: Optional[str], secret: str) -> Optional[SessionData]:
    if not token or "." not in token:
        return None
    try:
        payload_b64, sig = token.split(".", 1)
        expected_sig = _sign_payload(payload_b64, secret)
        if not hmac.compare_digest(sig, expected_sig):
            return None
        padded = payload_b64 + "=" * (-len(payload_b64) % 4)
        data = json.loads(base64.urlsafe_b64decode(padded.encode("ascii")).decode("utf-8"))
        session = SessionData(**data)
        if session.exp < int(time.time()):
            return None
        return session
    except Exception:
        return None


def set_session_cookie(response: Response, session: SessionData, settings: Settings) -> None:
    token = encode_session(session, settings.session_secret)
    response.set_cookie(
        key=SESSION_COOKIE_NAME,
        value=token,
        max_age=SESSION_TTL_SECONDS,
        httponly=True,
        samesite="lax",
        secure=settings.cookie_secure,
        path="/",
    )


def clear_session_cookie(response: Response, settings: Settings) -> None:
    response.delete_cookie(
        key=SESSION_COOKIE_NAME,
        httponly=True,
        samesite="lax",
        secure=settings.cookie_secure,
        path="/",
    )


def verify_access_code(provided_code: str, configured_code: str) -> bool:
    if not configured_code:
        return False
    return hmac.compare_digest(provided_code.strip(), configured_code.strip())


def issue_authorized_session(existing_sid: Optional[str] = None) -> SessionData:
    now = int(time.time())
    return SessionData(
        sid=existing_sid or secrets.token_hex(16),
        authorized=True,
        iat=now,
        exp=now + SESSION_TTL_SECONDS,
    )


def get_optional_session(
    tmyw_session: Optional[str] = Cookie(default=None),
    settings: Settings = Depends(get_settings),
) -> Optional[SessionData]:
    return decode_session(tmyw_session, settings.session_secret)


def require_author_session(
    response: Response,
    session: Optional[SessionData] = Depends(get_optional_session),
    settings: Settings = Depends(get_settings),
) -> SessionData:
    if session and session.authorized:
        return session
    new_session = issue_authorized_session(existing_sid=session.sid if session else None)
    set_session_cookie(response, new_session, settings)
    return new_session
