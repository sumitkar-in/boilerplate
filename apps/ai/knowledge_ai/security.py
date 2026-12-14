import hmac
import os
import re
import time
from collections.abc import Mapping
from urllib.parse import urlsplit

# Single-process Uvicorn deployment. Requests are checked synchronously on
# the event loop before the endpoint is dispatched.
_seen: dict[str, int] = {}
_WINDOW_MS = 60_000


def signing_key() -> bytes:
    key = os.getenv("AI_SIGNING_KEY", "")
    if not re.fullmatch(r"[a-fA-F0-9]{64}", key):
        raise ValueError("AI_SIGNING_KEY must contain 32 random bytes in hex")
    return bytes.fromhex(key)


def model_url() -> str:
    url = os.getenv("OLLAMA_BASE_URL", "").rstrip("/")
    parsed = urlsplit(url)
    approved = os.getenv("OLLAMA_ALLOWED_ORIGIN", "").rstrip("/")
    if (not parsed.hostname or parsed.username is not None or parsed.password is not None
            or url != approved or url != f"{parsed.scheme}://{parsed.netloc}"):
        raise ValueError("Set an explicitly approved Ollama origin")
    if parsed.scheme != "https" and not (
        os.getenv("AI_ENV") == "development" and parsed.scheme == "http"
        and parsed.hostname in {"localhost", "127.0.0.1", "::1", "host.docker.internal"}
    ):
        raise ValueError("The model destination requires HTTPS")
    return url


def verify_request(method: str, path: str, headers: Mapping[str, str], body: bytes) -> bool:
    stamp = headers.get("x-ai-time", "")
    nonce = headers.get("x-ai-nonce", "")
    signature = headers.get("x-ai-signature", "")
    now = time.time_ns() // 1_000_000
    if (not re.fullmatch(r"[0-9]{13}", stamp) or abs(now - int(stamp)) > _WINDOW_MS
            or not re.fullmatch(r"[a-f0-9-]{36}", nonce)
            or not re.fullmatch(r"[a-f0-9]{64}", signature)):
        return False
    prefix = "\n".join(["knowledge-v1", method, path, stamp, nonce, ""]).encode()
    expected = hmac.digest(signing_key(), prefix + body, "sha256").hex()
    if not hmac.compare_digest(signature, expected):
        return False
    for key in [k for k, expiry in _seen.items() if expiry < now]:
        del _seen[key]
    if nonce in _seen:
        return False
    _seen[nonce] = int(stamp) + _WINDOW_MS
    return True
