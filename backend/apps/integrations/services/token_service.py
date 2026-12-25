"""Cryptographic token encryption, SSRF validation, and HMAC webhook signing services."""
import base64
import hashlib
import hmac
import ipaddress
import os
import secrets
import time
from urllib.parse import urlparse

from cryptography.fernet import Fernet, InvalidToken


def _get_fernet() -> Fernet:
    raw = os.environ.get("INTEGRATION_ENCRYPTION_KEY", "").strip()
    if not raw:
        raise RuntimeError("INTEGRATION_ENCRYPTION_KEY is not configured.")
    digest = hashlib.sha256(raw.encode("utf-8")).digest()
    return Fernet(base64.urlsafe_b64encode(digest))


def encrypt_secret(plaintext: str) -> str:
    if not plaintext:
        return ""
    return _get_fernet().encrypt(plaintext.encode("utf-8")).decode("utf-8")


def decrypt_secret(ciphertext: str) -> str:
    if not ciphertext:
        return ""
    try:
        return _get_fernet().decrypt(ciphertext.encode("utf-8")).decode("utf-8")
    except InvalidToken as exc:
        raise ValueError("Stored credential could not be decrypted.") from exc


def validate_safe_webhook_url(url: str) -> str:
    parsed = urlparse((url or "").strip())
    if parsed.scheme != "https":
        raise ValueError("Webhook destination URL must use https://.")
    if parsed.username or parsed.password:
        raise ValueError("Webhook URL must not contain embedded credentials.")
    host = (parsed.hostname or "").lower()
    if not host or host in {"localhost", "metadata.google.internal"} or host.endswith((".local", ".internal")):
        raise ValueError("Webhook destination cannot target internal or loopback hosts.")
    try:
        ip = ipaddress.ip_address(host)
        if ip.is_private or ip.is_loopback or ip.is_link_local or ip.is_reserved or ip.is_multicast:
            raise ValueError("Webhook destination cannot target private IP addresses.")
    except ValueError as err:
        if "Webhook destination" in str(err):
            raise
    return parsed.geturl()


def sign_webhook_payload(secret: str, timestamp_sec: int, raw_body: bytes) -> str:
    msg = f"{timestamp_sec}.".encode("utf-8") + raw_body
    digest = hmac.new(secret.encode("utf-8"), msg, hashlib.sha256).hexdigest()
    return f"t={timestamp_sec},v1={digest}"


def verify_github_signature(secret: str, raw_body: bytes, header: str) -> bool:
    if not secret or not header or not header.startswith("sha256="):
        return False
    expected = "sha256=" + hmac.new(secret.encode("utf-8"), raw_body, hashlib.sha256).hexdigest()
    return hmac.compare_digest(expected, header.strip())


def generate_webhook_secret() -> str:
    return secrets.token_hex(24)


def verify_timestamp_fresh(timestamp_sec: int, max_skew: int = 300) -> bool:
    return abs(int(time.time()) - int(timestamp_sec)) <= max_skew
