"""Secure OTP generation, verification, and dev/test-only unlimited resend policy.

Security invariants:
- OTPs are generated strictly with CSPRNG (secrets.randbelow), never hardcoded or logged.
- Only salted HMAC-SHA256 digests are persisted in teamflow_email_otp_challenges.
- Verification uses constant-time hmac.compare_digest and enforces expiry, single-use,
  previous-OTP invalidation on reissue, and max verification attempts.
- Unlimited resend is STRICTLY restricted to DEBUG=True or explicit testing env
  AND TEST_OTP_UNLIMITED_RESEND=True AND exact case-insensitive match with TEST_OTP_EMAIL.
- Production enforces cooldown and hourly resend caps for every email address.
"""

from datetime import datetime, timedelta, timezone as dt_timezone
import hashlib
import hmac
import logging
import re
import secrets
from typing import Any

logger = logging.getLogger("teamflow.otp")

ALLOWED_PURPOSES = ("email_verification", "login_verification", "password_reset")
_DIGITS_RE = re.compile(r"^\d+$")


def _setting(name: str, default: Any) -> Any:
    try:
        from django.conf import settings

        return getattr(settings, name, default)
    except Exception:
        return default


def _hmac_secret() -> bytes:
    raw = str(_setting("JWT_SECRET_KEY", "") or _setting("SECRET_KEY", "")).strip()
    if not raw:
        raise RuntimeError("Server secret key must be configured before hashing OTP codes.")
    return raw.encode("utf-8")


def generate_secure_otp(length: int | None = None) -> str:
    """Generate a cryptographically secure numeric OTP (never hardcoded)."""
    size = int(length if length is not None else _setting("OTP_LENGTH", 6))
    size = max(4, min(size, 10))
    return "".join(str(secrets.randbelow(10)) for _ in range(size))


def generate_salt() -> str:
    return secrets.token_hex(16)


def hash_otp(
    code: str,
    salt: str,
    *,
    email: str,
    purpose: str = "email_verification",
    secret_key: bytes | None = None,
) -> str:
    """Compute salted HMAC-SHA256 bound to recipient email and purpose."""
    key = secret_key if secret_key is not None else _hmac_secret()
    msg = f"{purpose.strip().lower()}:{email.strip().lower()}:{salt}:{code.strip()}".encode("utf-8")
    return hmac.new(key, msg, hashlib.sha256).hexdigest()


def verify_otp_hash(
    code: str,
    salt: str,
    expected_hash: str,
    *,
    email: str,
    purpose: str = "email_verification",
    secret_key: bytes | None = None,
) -> bool:
    if not code or not salt or not expected_hash:
        return False
    computed = hash_otp(code, salt, email=email, purpose=purpose, secret_key=secret_key)
    return hmac.compare_digest(computed, str(expected_hash))


def is_unlimited_otp_resend_allowed(
    email: str,
    *,
    debug: bool | None = None,
    env: str | None = None,
    flag: bool | None = None,
    test_email: str | None = None,
) -> bool:
    """
    Fail-closed gate for the designated dev/test OTP resend exception.
    Never returns True in production or for any email other than exact TEST_OTP_EMAIL.
    """
    env_name = str(env if env is not None else _setting("TEAMFLOW_ENV", "")).strip().lower()
    is_debug = bool(debug if debug is not None else _setting("DEBUG", False))
    is_flag_on = bool(flag if flag is not None else _setting("TEST_OTP_UNLIMITED_RESEND", False))
    designated = str(test_email if test_email is not None else _setting("TEST_OTP_EMAIL", "")).strip().lower()
    candidate = str(email or "").strip().lower()

    if env_name == "production":
        return False
    if not (is_debug or env_name in ("development", "testing")):
        return False
    if not is_flag_on or not designated or not candidate:
        return False
    return hmac.compare_digest(candidate, designated)


def evaluate_resend_policy(
    email: str,
    recent_timestamps: list[datetime],
    *,
    now: datetime | None = None,
    cooldown_seconds: int | None = None,
    max_per_hour: int | None = None,
    is_test_bypass: bool = False,
) -> tuple[bool, str, int]:
    """
    Decide whether a new OTP resend is permitted.
    Returns (allowed, error_code, retry_after_seconds).
    """
    if is_test_bypass:
        return True, "", 0

    current = now or datetime.now(dt_timezone.utc)
    cooldown = int(
        cooldown_seconds if cooldown_seconds is not None else _setting("OTP_RESEND_COOLDOWN_SECONDS", 60)
    )
    hourly_cap = int(max_per_hour if max_per_hour is not None else _setting("OTP_MAX_RESENDS_PER_HOUR", 5))

    if recent_timestamps:
        latest = max(recent_timestamps)
        elapsed = (current - latest).total_seconds()
        if cooldown > 0 and elapsed < cooldown:
            wait = max(1, int(cooldown - elapsed))
            return False, "otp_resend_cooldown", wait

    one_hour_ago = current - timedelta(hours=1)
    recent_hour = [ts for ts in recent_timestamps if ts >= one_hour_ago]
    if hourly_cap > 0 and len(recent_hour) >= hourly_cap:
        oldest_in_window = min(recent_hour)
        wait = max(1, int(3600 - (current - oldest_in_window).total_seconds()))
        return False, "otp_hourly_limit_exceeded", wait

    return True, "", 0


def issue_otp_challenge(
    email_input: str,
    *,
    user=None,
    purpose: str = "email_verification",
    ip_address: str = "",
    async_send: bool = False,
) -> dict[str, Any]:
    """
    Generate a fresh CSPRNG OTP, deliver it via EmailServiceManager (Resend/Gmail),
    record delivery attempts, and invalidate any previous active OTP ONLY after
    the new OTP is successfully sent or queued.
    Never returns or logs the plaintext OTP.
    """
    from django.contrib.auth import get_user_model
    from django.db import transaction
    from django.utils import timezone

    from apps.notifications.email.security import (
        EmailSecurityError,
        EmailValidationError,
        validate_recipient_email,
    )
    from apps.notifications.email.services import send_otp_verification_email
    from apps.notifications.models import EmailDelivery
    from .models import EmailOTPChallenge, SecurityAuditLog

    clean_purpose = str(purpose or "email_verification").strip().lower()
    if clean_purpose not in ALLOWED_PURPOSES:
        clean_purpose = "email_verification"

    try:
        safe_email = validate_recipient_email(email_input, field_name="email")
    except (EmailValidationError, EmailSecurityError):
        return {
            "issued": False,
            "http_status": 400,
            "error_code": "invalid_email",
            "message": "Please provide a valid email address.",
        }

    is_test_bypass = is_unlimited_otp_resend_allowed(safe_email)
    now = timezone.now()
    one_hour_ago = now - timedelta(hours=1)
    recent_ts = list(
        EmailOTPChallenge.objects.filter(
            email=safe_email,
            purpose=clean_purpose,
            created_at__gte=one_hour_ago,
        ).values_list("created_at", flat=True)
    )
    allowed, err_code, retry_after = evaluate_resend_policy(
        safe_email,
        recent_ts,
        now=now,
        is_test_bypass=is_test_bypass,
    )
    if not allowed:
        return {
            "issued": False,
            "http_status": 429,
            "error_code": err_code,
            "retry_after_seconds": retry_after,
            "message": (
                f"Please wait {retry_after}s before requesting another code."
                if err_code == "otp_resend_cooldown"
                else "Too many verification codes requested. Please try again later."
            ),
        }

    if user is None:
        User = get_user_model()
        user = User.objects.filter(email__iexact=safe_email, is_active=True).first()

    ttl_minutes = int(_setting("OTP_EXPIRY_MINUTES", 10))
    otp_length = int(_setting("OTP_LENGTH", 6))
    max_attempts = int(_setting("OTP_MAX_VERIFY_ATTEMPTS", 5))
    raw_otp = generate_secure_otp(otp_length)
    salt = generate_salt()
    code_hash = hash_otp(raw_otp, salt, email=safe_email, purpose=clean_purpose)

    # Create challenge first (not yet invalidating earlier OTP until delivery succeeds/queues)
    challenge = EmailOTPChallenge.objects.create(
        user=user,
        email=safe_email,
        purpose=clean_purpose,
        code_hash=code_hash,
        salt=salt,
        expires_at=now + timedelta(minutes=ttl_minutes),
        max_attempts=max_attempts,
        is_test_bypass=is_test_bypass,
        request_ip=(ip_address or "")[:64],
    )

    recipient_name = ""
    if user is not None:
        recipient_name = (f"{user.first_name} {user.last_name}").strip() or getattr(user, "username", "")

    delivery_result = send_otp_verification_email(
        safe_email,
        raw_otp,
        recipient_name=recipient_name,
        ttl_minutes=ttl_minutes,
        purpose=clean_purpose.replace("_", " "),
        skip_rate_limit=is_test_bypass,
        async_send=async_send,
    )
    # Clear transient OTP variable reference immediately
    del raw_otp

    delivery_id = delivery_result.get("delivery_id")
    delivery_obj = EmailDelivery.objects.filter(pk=delivery_id).first() if delivery_id else None
    delivered_or_queued = bool(delivery_result.get("success") or delivery_result.get("queued"))

    if not delivered_or_queued:
        # Roll back only the newly issued challenge; keep any previous valid OTP active
        challenge.invalidated_at = timezone.now()
        challenge.delivery = delivery_obj
        challenge.save(update_fields=["invalidated_at", "delivery"])
        SecurityAuditLog.objects.create(
            user=user,
            actor=user,
            action="otp_delivery_failed",
            ip_address=(ip_address or "")[:64],
            metadata={
                "purpose": clean_purpose,
                "challenge_id": challenge.pk,
                "delivery_id": delivery_id,
                "error_code": delivery_result.get("error_code") or "email_delivery_failed",
            },
        )
        return {
            "issued": False,
            "http_status": 502,
            "error_code": delivery_result.get("error_code") or "email_delivery_failed",
            "delivery_id": delivery_id,
            "provider": delivery_result.get("provider") or "",
            "message": "Could not deliver the verification code right now. Please check email provider settings and try again.",
        }

    with transaction.atomic():
        challenge.delivery = delivery_obj
        challenge.save(update_fields=["delivery"])
        # Invalidate every previous active OTP for the same email & purpose
        invalidated_count = (
            EmailOTPChallenge.objects.filter(
                email=safe_email,
                purpose=clean_purpose,
                consumed_at__isnull=True,
                invalidated_at__isnull=True,
            )
            .exclude(pk=challenge.pk)
            .update(invalidated_at=timezone.now())
        )
        SecurityAuditLog.objects.create(
            user=user,
            actor=user,
            action="otp_issued",
            ip_address=(ip_address or "")[:64],
            metadata={
                "purpose": clean_purpose,
                "challenge_id": challenge.pk,
                "delivery_id": delivery_id,
                "provider": delivery_result.get("provider") or "",
                "fallback_used": bool(delivery_result.get("fallback_used")),
                "invalidated_previous": invalidated_count,
                "test_bypass": is_test_bypass,
            },
        )

    logger.info(
        "otp_issued challenge_id=%s purpose=%s delivery_id=%s provider=%s test_bypass=%s invalidated=%s",
        challenge.pk,
        clean_purpose,
        delivery_id,
        delivery_result.get("provider") or "queued",
        is_test_bypass,
        invalidated_count,
    )

    cooldown_after = 0 if is_test_bypass else int(_setting("OTP_RESEND_COOLDOWN_SECONDS", 60))
    return {
        "issued": True,
        "http_status": 200,
        "message": "A fresh verification code has been sent to your email address.",
        "expires_in_seconds": ttl_minutes * 60,
        "retry_after_seconds": cooldown_after,
        "delivery_id": delivery_id,
        "provider": delivery_result.get("provider") or ("queued" if delivery_result.get("queued") else ""),
        "fallback_used": bool(delivery_result.get("fallback_used")),
        "invalidated_previous_count": invalidated_count,
        "test_unlimited_active": is_test_bypass,
    }


def verify_otp_challenge(
    email_input: str,
    code_input: str,
    *,
    purpose: str = "email_verification",
    ip_address: str = "",
) -> dict[str, Any]:
    """
    Validate an OTP strictly enforcing:
    - latest active (non-invalidated) challenge only
    - expiration window
    - single-use consumption
    - brute-force max attempt cap
    - constant-time HMAC-SHA256 verification
    """
    from django.db import transaction
    from django.utils import timezone

    from apps.notifications.email.security import (
        EmailSecurityError,
        EmailValidationError,
        validate_recipient_email,
    )
    from .models import EmailOTPChallenge, SecurityAuditLog, UserSecurityProfile

    clean_purpose = str(purpose or "email_verification").strip().lower()
    if clean_purpose not in ALLOWED_PURPOSES:
        clean_purpose = "email_verification"

    try:
        safe_email = validate_recipient_email(email_input, field_name="email")
    except (EmailValidationError, EmailSecurityError):
        return {"verified": False, "http_status": 400, "error_code": "invalid_email", "message": "Invalid email address."}

    clean_code = str(code_input or "").strip()
    if not clean_code or not _DIGITS_RE.match(clean_code):
        return {"verified": False, "http_status": 400, "error_code": "invalid_otp_format", "message": "Enter a valid numeric verification code."}

    now = timezone.now()
    with transaction.atomic():
        challenge = (
            EmailOTPChallenge.objects.select_for_update()
            .select_related("user")
            .filter(email=safe_email, purpose=clean_purpose)
            .order_by("-created_at", "-id")
            .first()
        )
        if not challenge:
            return {"verified": False, "http_status": 400, "error_code": "otp_not_found", "message": "Invalid or expired verification code."}
        if challenge.consumed_at is not None:
            return {"verified": False, "http_status": 400, "error_code": "otp_already_used", "message": "This verification code has already been used. Request a new code."}
        if challenge.invalidated_at is not None:
            return {"verified": False, "http_status": 400, "error_code": "otp_invalidated", "message": "This verification code is no longer valid. Please use the latest code sent."}
        if challenge.expires_at <= now:
            return {"verified": False, "http_status": 400, "error_code": "otp_expired", "message": "This verification code has expired. Please request a new code."}
        if challenge.failed_attempts >= challenge.max_attempts:
            challenge.invalidated_at = now
            challenge.save(update_fields=["invalidated_at"])
            return {"verified": False, "http_status": 429, "error_code": "otp_attempts_exceeded", "message": "Too many incorrect attempts. Request a new verification code."}

        if not verify_otp_hash(clean_code, challenge.salt, challenge.code_hash, email=safe_email, purpose=clean_purpose):
            challenge.failed_attempts += 1
            fields = ["failed_attempts"]
            if challenge.failed_attempts >= challenge.max_attempts:
                challenge.invalidated_at = now
                fields.append("invalidated_at")
            challenge.save(update_fields=fields)
            SecurityAuditLog.objects.create(
                user=challenge.user,
                actor=challenge.user,
                action="otp_verify_failed",
                ip_address=(ip_address or "")[:64],
                metadata={"purpose": clean_purpose, "challenge_id": challenge.pk, "attempts": challenge.failed_attempts},
            )
            remaining = max(0, challenge.max_attempts - challenge.failed_attempts)
            return {
                "verified": False,
                "http_status": 400,
                "error_code": "otp_mismatch",
                "remaining_attempts": remaining,
                "message": "Incorrect verification code." + (f" {remaining} attempt(s) remaining." if remaining else " Please request a new code."),
            }

        # Success: mark single-use consumed
        challenge.consumed_at = now
        challenge.save(update_fields=["consumed_at"])
        if clean_purpose == "email_verification" and challenge.user is not None:
            profile, _ = UserSecurityProfile.objects.get_or_create(user=challenge.user)
            profile.is_email_verified = True
            profile.email_verified_at = now
            profile.save(update_fields=["is_email_verified", "email_verified_at", "updated_at"])

        SecurityAuditLog.objects.create(
            user=challenge.user,
            actor=challenge.user,
            action="otp_verified",
            ip_address=(ip_address or "")[:64],
            metadata={"purpose": clean_purpose, "challenge_id": challenge.pk},
        )

    return {
        "verified": True,
        "http_status": 200,
        "message": "Verification code accepted. Your email address is now verified.",
        "email": safe_email,
        "purpose": clean_purpose,
    }
