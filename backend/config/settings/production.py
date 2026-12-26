"""Production Django settings for TeamFlow (TiDB Cloud/MySQL + Redis + Daphne + Celery)."""
import os

from django.core.exceptions import ImproperlyConfigured

from .base import *  # noqa: F401, F403
from .base import _RUNTIME_MODE, _resolve_demo_enabled

TEAMFLOW_ENV = "production"
DEBUG = False

# Explicitly disable development-only identity headers in production
TEAMFLOW_DEV_ALLOW_HEADER_IDENTITY = False

# Enforce authentication across DRF API views in production (public endpoints opt into AllowAny explicitly)
REST_FRAMEWORK["DEFAULT_PERMISSION_CLASSES"] = [  # noqa: F405
    "rest_framework.permissions.IsAuthenticated",
]
DEMO_ACCOUNT_ENABLED = _resolve_demo_enabled()  # noqa: F405
DEMO_MODE = DEMO_ACCOUNT_ENABLED
AUTH_REQUIRE_EMAIL_VERIFICATION = (
    os.environ.get("AUTH_REQUIRE_EMAIL_VERIFICATION", "True").strip().lower() == "true"
)

# Production security invariant: NEVER allow unlimited OTP resends in production
TEST_OTP_UNLIMITED_RESEND = False
OTP_RESEND_COOLDOWN_SECONDS = max(30, int(os.environ.get("OTP_RESEND_COOLDOWN_SECONDS", "60")))
OTP_MAX_RESENDS_PER_HOUR = max(1, min(int(os.environ.get("OTP_MAX_RESENDS_PER_HOUR", "5")), 20))

# Enforce strong DJANGO_SECRET_KEY in production
_raw_secret = os.environ.get("DJANGO_SECRET_KEY", "").strip()
_weak_placeholders = {"changeme", "secret", "django-insecure", "replace-me", "development"}
if (
    not _raw_secret
    or len(_raw_secret) < 50
    or any(marker in _raw_secret.lower() for marker in _weak_placeholders)
):
    raise ImproperlyConfigured(
        "DJANGO_SECRET_KEY must be set to a strong, unique value (>= 50 characters) in production."
    )
SECRET_KEY = _raw_secret

# Enforce explicit ALLOWED_HOSTS (no wildcard). Append RENDER_EXTERNAL_HOSTNAME when deployed on Render.
ALLOWED_HOSTS = [
    host.strip()
    for host in os.environ.get("DJANGO_ALLOWED_HOSTS", "").split(",")
    if host.strip()
]
_render_host = os.environ.get("RENDER_EXTERNAL_HOSTNAME", "").strip()
if _render_host and _render_host not in ALLOWED_HOSTS:
    ALLOWED_HOSTS.append(_render_host)
if not ALLOWED_HOSTS or "*" in ALLOWED_HOSTS:
    raise ImproperlyConfigured(
        "DJANGO_ALLOWED_HOSTS must list explicit hostnames (no wildcard '*') in production."
    )

# Disallow silent localhost fallbacks for database or Redis in production
_db_host = os.environ.get("DB_HOST", "").strip().lower()
if not _db_host or _db_host in {"localhost", "127.0.0.1", "::1"}:
    raise ImproperlyConfigured(
        "DB_HOST must be set to your TiDB Cloud Starter / managed MySQL host in production "
        "(silent fallback to localhost is disallowed)."
    )

_redis_url = os.environ.get("REDIS_URL", "").strip()
_redis_host = os.environ.get("REDIS_HOST", "").strip().lower()
if not _redis_url and (not _redis_host or _redis_host in {"localhost", "127.0.0.1", "::1"}):
    raise ImproperlyConfigured(
        "REDIS_URL (or a non-localhost REDIS_HOST) must be configured in production "
        "(silent fallback to localhost Redis is disallowed)."
    )
if _redis_url and any(
    local in _redis_url.lower() for local in ("://localhost", "://127.0.0.1", "://[::1]")
):
    raise ImproperlyConfigured(
        "REDIS_URL must not point to localhost in production."
    )

# Disallow wildcard CORS origins
CORS_ALLOW_ALL_ORIGINS = False
if "*" in CORS_ALLOWED_ORIGINS:  # noqa: F405
    raise ImproperlyConfigured("CORS_ALLOWED_ORIGINS must not contain '*' in production.")

if _render_host:
    _render_origin = f"https://{_render_host}"
    if _render_origin not in CSRF_TRUSTED_ORIGINS:  # noqa: F405
        CSRF_TRUSTED_ORIGINS.append(_render_origin)  # noqa: F405

# Trusted reverse proxy HTTPS header (Render / load balancer)
SECURE_PROXY_SSL_HEADER = ("HTTP_X_FORWARDED_PROTO", "https")
USE_X_FORWARDED_HOST = True

# HTTPS, HSTS, and cookie security
SECURE_SSL_REDIRECT = os.environ.get("SECURE_SSL_REDIRECT", "True").strip().lower() == "true"
SECURE_HSTS_SECONDS = int(os.environ.get("SECURE_HSTS_SECONDS", "31536000"))
SECURE_HSTS_INCLUDE_SUBDOMAINS = (
    os.environ.get("SECURE_HSTS_INCLUDE_SUBDOMAINS", "True").strip().lower() == "true"
)
SECURE_HSTS_PRELOAD = os.environ.get("SECURE_HSTS_PRELOAD", "True").strip().lower() == "true"
SECURE_CONTENT_TYPE_NOSNIFF = True
SECURE_REFERRER_POLICY = "strict-origin-when-cross-origin"
X_FRAME_OPTIONS = "DENY"

SESSION_COOKIE_SECURE = True
SESSION_COOKIE_HTTPONLY = True
SESSION_COOKIE_SAMESITE = "Lax"
CSRF_COOKIE_SECURE = True
CSRF_COOKIE_HTTPONLY = True
CSRF_COOKIE_SAMESITE = "Lax"

# Always require Redis channel layer in production (never in-memory).
# Compatible with Render Free Key Value (Valkey / Redis-compatible protocol).
CHANNEL_LAYERS = {
    "default": {
        "BACKEND": "channels_redis.core.RedisChannelLayer",
        "CONFIG": {
            "hosts": [REDIS_URL] if REDIS_URL else [(REDIS_HOST, REDIS_PORT)],  # noqa: F405
        },
    }
}

# Zero-cost Render Free Tier strategy (TEAMFLOW_FREE_TIER=true).
# Never bypasses authentication, TLS, CSRF, host, or secret-key enforcement.
if TEAMFLOW_FREE_TIER:  # noqa: F405
    CELERY_TASK_ALWAYS_EAGER = True
    CELERY_TASK_EAGER_PROPAGATES = False
    CELERY_BEAT_ENABLED = False
    EMAIL_PROVIDER = "resend"
    EMAIL_FALLBACK_PROVIDER = ""
    STORAGE_IS_EPHEMERAL = _RUNTIME_MODE["storage_is_ephemeral"]  # noqa: F405
    ALLOW_EPHEMERAL_UPLOADS = _RUNTIME_MODE["allow_ephemeral_uploads"]  # noqa: F405

# Structured JSON logging in production
LOGGING["handlers"]["console"]["formatter"] = "json"  # noqa: F405

# Optional error monitoring (no hard dependency failure if sentry-sdk is absent)
if SENTRY_DSN:  # noqa: F405
    try:
        import sentry_sdk  # type: ignore

        sentry_sdk.init(
            dsn=SENTRY_DSN,  # noqa: F405
            environment=TEAMFLOW_ENV,
            release=TEAMFLOW_APP_VERSION,  # noqa: F405
            traces_sample_rate=float(os.environ.get("SENTRY_TRACES_SAMPLE_RATE", "0.1")),
            send_default_pii=False,
        )
    except ImportError:
        pass
