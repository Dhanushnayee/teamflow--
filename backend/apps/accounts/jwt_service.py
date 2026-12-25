"""HS256 JWT signing, verification, refresh rotation & DRF authentication class."""
import base64
import hashlib
import hmac
import json
import secrets
import time
import uuid
from datetime import timedelta

from django.conf import settings
from django.contrib.auth import get_user_model
from django.utils import timezone
from rest_framework import authentication, exceptions

from .models import AuthSession

ACCESS_TTL_SECONDS = int(getattr(settings, "JWT_ACCESS_TTL_MINUTES", 15)) * 60
REFRESH_TTL_SECONDS = int(getattr(settings, "JWT_REFRESH_TTL_DAYS", 7)) * 86400
REMEMBER_ME_TTL_SECONDS = 30 * 86400
REFRESH_COOKIE_NAME = "tf_refresh_token"


def _b64url_encode(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode("ascii")


def _b64url_decode(data: str) -> bytes:
    padding = "=" * ((4 - len(data) % 4) % 4)
    return base64.urlsafe_b64decode(data + padding)


def _signing_key() -> bytes:
    secret = getattr(settings, "JWT_SECRET_KEY", "") or settings.SECRET_KEY
    return secret.encode("utf-8")


def hash_token(raw_token: str) -> str:
    return hashlib.sha256(raw_token.encode("utf-8")).hexdigest()


def generate_secure_token() -> str:
    return secrets.token_urlsafe(48)


def sign_jwt(payload: dict, ttl_seconds: int) -> str:
    now = int(time.time())
    header = _b64url_encode(json.dumps({"alg": "HS256", "typ": "JWT"}, separators=(",", ":")).encode())
    claims = {
        **payload,
        "jti": payload.get("jti") or str(uuid.uuid4()),
        "iat": now,
        "exp": now + ttl_seconds,
    }
    body = _b64url_encode(json.dumps(claims, separators=(",", ":")).encode())
    sig = hmac.new(_signing_key(), f"{header}.{body}".encode("ascii"), hashlib.sha256).digest()
    return f"{header}.{body}.{_b64url_encode(sig)}"


def verify_jwt(token: str, expected_type: str = "access") -> dict:
    if not token or not isinstance(token, str):
        raise exceptions.AuthenticationFailed("Missing authentication token.")
    parts = token.split(".")
    if len(parts) != 3:
        raise exceptions.AuthenticationFailed("Malformed authentication token.")
    header_b64, body_b64, sig_b64 = parts
    expected_sig = _b64url_encode(
        hmac.new(_signing_key(), f"{header_b64}.{body_b64}".encode("ascii"), hashlib.sha256).digest()
    )
    if not hmac.compare_digest(sig_b64, expected_sig):
        raise exceptions.AuthenticationFailed("Invalid token signature.")
    try:
        header = json.loads(_b64url_decode(header_b64).decode("utf-8"))
        payload = json.loads(_b64url_decode(body_b64).decode("utf-8"))
    except Exception as exc:
        raise exceptions.AuthenticationFailed("Invalid token encoding.") from exc

    if header.get("alg") != "HS256":
        raise exceptions.AuthenticationFailed("Unsupported token algorithm.")
    if int(payload.get("exp", 0)) <= int(time.time()):
        raise exceptions.AuthenticationFailed("Token has expired.")
    if expected_type and payload.get("type") != expected_type:
        raise exceptions.AuthenticationFailed("Invalid token type.")
    return payload


def issue_session_pair(user, *, role: str, org_id=None, membership_id=None, remember_me=False,
                       user_agent="", ip_address="", family_id=None, is_demo=False) -> dict:
    ttl = REMEMBER_ME_TTL_SECONDS if remember_me else REFRESH_TTL_SECONDS
    fam = family_id or str(uuid.uuid4())
    refresh_jti = str(uuid.uuid4())

    access_token = sign_jwt(
        {
            "type": "access",
            "sub": str(user.pk),
            "email": user.email,
            "username": user.username,
            "role": role,
            "org_id": org_id,
            "membership_id": membership_id,
            "is_demo": bool(is_demo),
            "fam": fam,
        },
        ACCESS_TTL_SECONDS,
    )
    refresh_token = sign_jwt(
        {
            "type": "refresh",
            "sub": str(user.pk),
            "jti": refresh_jti,
            "fam": fam,
            "rm": bool(remember_me),
        },
        ttl,
    )
    session = AuthSession.objects.create(
        user=user,
        family_id=fam,
        jti=refresh_jti,
        token_hash=hash_token(refresh_token),
        remember_me=bool(remember_me),
        user_agent=(user_agent or "")[:255],
        ip_address=(ip_address or "")[:64],
        expires_at=timezone.now() + timedelta(seconds=ttl),
    )
    return {
        "access_token": access_token,
        "refresh_token": refresh_token,
        "refresh_ttl": ttl,
        "expires_in": ACCESS_TTL_SECONDS,
        "session": session,
    }


def revoke_family(family_id: str, reason: str = "revoked") -> int:
    return AuthSession.objects.filter(family_id=family_id, revoked_at__isnull=True).update(
        revoked_at=timezone.now(),
        revoke_reason=reason,
    )


def revoke_all_user_sessions(user) -> int:
    return AuthSession.objects.filter(user=user, revoked_at__isnull=True).update(
        revoked_at=timezone.now(),
        revoke_reason="revoked_all",
    )


class TeamFlowJWTAuthentication(authentication.BaseAuthentication):
    """Authenticates Bearer JWT access tokens and ensures session family is still active."""

    def authenticate(self, request):
        auth_header = authentication.get_authorization_header(request).decode("utf-8").strip()
        if not auth_header:
            return None
        parts = auth_header.split()
        if len(parts) != 2 or parts[0].lower() != "bearer":
            return None

        payload = verify_jwt(parts[1], expected_type="access")
        User = get_user_model()
        try:
            user = User.objects.select_related("security_profile").get(pk=int(payload["sub"]))
        except Exception as exc:
            raise exceptions.AuthenticationFailed("User no longer exists.") from exc

        if not user.is_active:
            raise exceptions.AuthenticationFailed("User account is disabled.")

        fam = payload.get("fam")
        if fam and not AuthSession.objects.filter(
            user=user,
            family_id=fam,
            revoked_at__isnull=True,
            expires_at__gt=timezone.now(),
        ).exists():
            raise exceptions.AuthenticationFailed("Session has been revoked.")

        request.jwt_claims = payload
        return (user, parts[1])
