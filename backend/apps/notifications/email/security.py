"""Security helpers for outbound email delivery and webhook verification."""

import base64
import hashlib
import hmac
import re
import time
from email.utils import parseaddr
from urllib.parse import urlparse, urlunparse

_HEADER_INJECTION_RE = re.compile(r"[\r\n\x00]")
_EMAIL_BASIC_RE = re.compile(
    r"^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+$"
)
_SENSITIVE_KEY_RE = re.compile(
    r"(password|passwd|secret|token|otp|code|api[_-]?key|authorization|bearer|credential)",
    re.IGNORECASE,
)
_SENSITIVE_VALUE_PATTERNS = [
    re.compile(r"(re_[A-Za-z0-9_]{8,})"),
    re.compile(r"(Bearer\s+[A-Za-z0-9._\-]{8,})", re.IGNORECASE),
    re.compile(r"(token=[A-Za-z0-9._\-]{6,})", re.IGNORECASE),
    re.compile(r"(otp=[0-9]{4,8})", re.IGNORECASE),
    re.compile(r"(whsec_[A-Za-z0-9+/=]{8,})"),
]


class EmailSecurityError(ValueError):
    """Raised when an email payload violates security invariants."""


class EmailValidationError(ValueError):
    """Raised when recipient, sender, or subject fails validation."""


def assert_no_header_injection(value: str, field_name: str = "header") -> str:
    """Reject CR, LF, or NUL bytes that could enable SMTP/MIME header injection."""
    text = str(value or "")
    if _HEADER_INJECTION_RE.search(text):
        raise EmailSecurityError(f"Header injection characters detected in {field_name}.")
    return text.strip()


def validate_recipient_email(address: str, field_name: str = "recipient") -> str:
    """Strictly validate a single email address and block CRLF header injection."""
    cleaned = assert_no_header_injection(address, field_name=field_name)
    if not cleaned or len(cleaned) > 254:
        raise EmailValidationError(f"Invalid {field_name} email address.")
    display_name, parsed_addr = parseaddr(cleaned)
    assert_no_header_injection(display_name, field_name=f"{field_name}_name")
    candidate = (parsed_addr or cleaned).strip()
    if not candidate or " " in candidate or ".." in candidate:
        raise EmailValidationError(f"Invalid {field_name} email address.")
    if not _EMAIL_BASIC_RE.match(candidate):
        raise EmailValidationError(f"Invalid {field_name} email address.")
    return candidate.lower()


def validate_sender_address(address: str) -> str:
    """Validate DEFAULT_FROM_EMAIL (supports 'Display Name <addr@domain>')."""
    cleaned = assert_no_header_injection(address, field_name="from_email")
    if not cleaned or len(cleaned) > 320:
        raise EmailValidationError("Invalid sender email address.")
    display_name, parsed_addr = parseaddr(cleaned)
    if not parsed_addr or not _EMAIL_BASIC_RE.match(parsed_addr.strip()):
        raise EmailValidationError("Invalid sender email address.")
    if display_name:
        safe_name = assert_no_header_injection(display_name, field_name="from_name")
        return f"{safe_name} <{parsed_addr.strip()}>"
    return parsed_addr.strip()


def validate_subject(subject: str) -> str:
    """Sanitize subject line against header injection and cap length."""
    cleaned = assert_no_header_injection(subject, field_name="subject")
    if not cleaned:
        raise EmailValidationError("Email subject cannot be empty.")
    return cleaned[:255]


def build_secure_app_url(base_url: str, path_or_url: str, force_https: bool = False) -> str:
    """
    Build a safe verification/reset/notification link.
    Prevents javascript:/data: schemes and upgrades to HTTPS when enforced.
    """
    base = str(base_url or "http://localhost:3000").strip().rstrip("/")
    target = str(path_or_url or "").strip()
    if target.startswith("/") and not target.startswith("//"):
        candidate = f"{base}{target}"
    elif target:
        parsed_target = urlparse(target)
        if parsed_target.scheme.lower() not in ("http", "https") or not parsed_target.netloc:
            candidate = base
        else:
            candidate = target
    else:
        candidate = base

    parsed = urlparse(candidate)
    if parsed.scheme.lower() not in ("http", "https") or not parsed.netloc:
        raise EmailSecurityError("Unsafe action URL rejected.")
    if force_https and parsed.scheme.lower() != "https":
        parsed = parsed._replace(scheme="https")
    return urlunparse(parsed)


def redact_email_error(message: str, max_length: int = 800) -> str:
    """Mask secrets, tokens, OTPs, and API keys before logging or persisting errors."""
    text = str(message or "")
    for pat in _SENSITIVE_VALUE_PATTERNS:
        text = pat.sub("[REDACTED]", text)
    return text.replace("\r", " ").replace("\n", " ")[:max_length]


def sanitize_metadata(metadata: dict | None) -> dict:
    """Strip any secret-like keys before storing metadata in EmailDelivery."""
    if not isinstance(metadata, dict):
        return {}
    safe = {}
    for key, val in metadata.items():
        k = str(key)
        if _SENSITIVE_KEY_RE.search(k):
            continue
        if isinstance(val, (str, int, float, bool)) or val is None:
            safe[k] = redact_email_error(val, max_length=200) if isinstance(val, str) else val
    return safe


def check_email_rate_limit(
    recipient_email: str,
    *,
    per_recipient_per_hour: int = 10,
    global_per_minute: int = 120,
    skip_recipient_limit: bool = False,
) -> tuple[bool, str]:
    """
    Rate-limit outbound email via Django cache.
    Returns (allowed, reason). Fails open cleanly if cache backend is unavailable.
    """
    try:
        from django.core.cache import cache
    except Exception:
        return True, ""

    now = int(time.time())
    try:
        global_bucket = now // 60
        global_key = f"tf_email_rl:global:{global_bucket}"
        g_count = cache.get(global_key, 0)
        if global_per_minute > 0 and g_count >= global_per_minute:
            return False, "global_rate_limit_exceeded"
        cache.set(global_key, g_count + 1, timeout=120)

        if not skip_recipient_limit and per_recipient_per_hour > 0:
            recip_bucket = now // 3600
            digest = hashlib.sha256(recipient_email.lower().encode("utf-8")).hexdigest()[:20]
            recip_key = f"tf_email_rl:recip:{digest}:{recip_bucket}"
            r_count = cache.get(recip_key, 0)
            if r_count >= per_recipient_per_hour:
                return False, "recipient_rate_limit_exceeded"
            cache.set(recip_key, r_count + 1, timeout=3700)
    except Exception:
        return True, ""
    return True, ""


def verify_resend_webhook_signature(
    raw_body: bytes,
    headers: dict,
    webhook_secret: str,
    *,
    tolerance_seconds: int = 300,
    now_ts: int | None = None,
) -> tuple[bool, str]:
    """
    Verify Resend/Svix webhook signature (svix-id, svix-timestamp, svix-signature).
    Enforces timestamp replay protection and constant-time HMAC-SHA256 comparison.
    """
    secret = str(webhook_secret or "").strip()
    if not secret:
        return False, "webhook_secret_not_configured"

    norm = {str(k).lower(): str(v) for k, v in (headers or {}).items()}
    svix_id = norm.get("svix-id", "").strip()
    svix_timestamp = norm.get("svix-timestamp", "").strip()
    svix_signature = norm.get("svix-signature", "").strip()
    if not svix_id or not svix_timestamp or not svix_signature:
        return False, "missing_signature_headers"

    try:
        ts = int(svix_timestamp)
    except ValueError:
        return False, "invalid_timestamp"

    current = int(now_ts if now_ts is not None else time.time())
    if tolerance_seconds > 0 and abs(current - ts) > tolerance_seconds:
        return False, "timestamp_out_of_tolerance"

    raw_secret = secret[6:] if secret.startswith("whsec_") else secret
    try:
        secret_bytes = base64.b64decode(raw_secret)
    except Exception:
        secret_bytes = raw_secret.encode("utf-8")

    body_text = raw_body.decode("utf-8") if isinstance(raw_body, (bytes, bytearray)) else str(raw_body)
    signed_content = f"{svix_id}.{svix_timestamp}.{body_text}".encode("utf-8")
    expected_b64 = base64.b64encode(
        hmac.new(secret_bytes, signed_content, hashlib.sha256).digest()
    ).decode("ascii")

    for part in svix_signature.split(" "):
        if "," not in part:
            continue
        version, sig_val = part.split(",", 1)
        if version == "v1" and hmac.compare_digest(sig_val.strip(), expected_b64):
            return True, "ok"

    return False, "signature_mismatch"
