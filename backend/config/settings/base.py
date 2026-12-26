"""Shared base Django settings for the TeamFlow project (Phases 1-19).

Database remains MySQL (utf8mb4). Do not migrate to PostgreSQL.
No credentials or private keys are hardcoded in this module.
"""
import os
from pathlib import Path

from django.core.management.utils import get_random_secret_key
from dotenv import load_dotenv

from config.db_config import build_mysql_database_config
from config.runtime_mode import resolve_runtime_execution_config

BASE_DIR = Path(__file__).resolve().parent.parent.parent

# Load environment variables from backend/.env if present (never committed)
load_dotenv(BASE_DIR / ".env")

TEAMFLOW_ENV = os.environ.get("DJANGO_ENV", "development").strip().lower() or "development"

# Secret key is read from environment; fallback is ephemeral dev-only key.
# Production and staging enforce a strong non-empty DJANGO_SECRET_KEY.
SECRET_KEY = os.environ.get("DJANGO_SECRET_KEY", "").strip() or get_random_secret_key()
DEBUG = os.environ.get("DJANGO_DEBUG", "False").strip().lower() == "true"

ALLOWED_HOSTS = [
    host.strip()
    for host in os.environ.get("DJANGO_ALLOWED_HOSTS", "localhost,127.0.0.1").split(",")
    if host.strip()
]

# Application definition
INSTALLED_APPS = [
    "daphne",
    "django.contrib.admin",
    "django.contrib.auth",
    "django.contrib.contenttypes",
    "django.contrib.sessions",
    "django.contrib.messages",
    "django.contrib.staticfiles",
    # Third-party apps
    "channels",
    "rest_framework",
    "corsheaders",
    # Local apps
    "apps.health",
    "apps.organizations",
    "apps.teams",
    "apps.projects",
    "apps.tasks",
    "apps.chat",
    "apps.calendar_events",
    "apps.notifications",
    "apps.analytics",
    "apps.search",
    "apps.preferences",
    "apps.task_automation",
    "apps.files",
    "apps.meeting_intelligence",
    "apps.ai_assistant",
    "apps.integrations",
    "apps.accounts",
    "apps.whiteboards",
]

MIDDLEWARE = [
    "corsheaders.middleware.CorsMiddleware",
    "django.middleware.security.SecurityMiddleware",
    "whitenoise.middleware.WhiteNoiseMiddleware",
    "django.contrib.sessions.middleware.SessionMiddleware",
    "django.middleware.common.CommonMiddleware",
    "django.middleware.csrf.CsrfViewMiddleware",
    "django.contrib.auth.middleware.AuthenticationMiddleware",
    "django.contrib.messages.middleware.MessageMiddleware",
    "django.middleware.clickjacking.XFrameOptionsMiddleware",
]

ROOT_URLCONF = "config.urls"

TEMPLATES = [
    {
        "BACKEND": "django.template.backends.django.DjangoTemplates",
        "DIRS": [],
        "APP_DIRS": True,
        "OPTIONS": {
            "context_processors": [
                "django.template.context_processors.debug",
                "django.template.context_processors.request",
                "django.contrib.auth.context_processors.auth",
                "django.contrib.messages.context_processors.messages",
            ],
        },
    },
]

WSGI_APPLICATION = "config.wsgi.application"
ASGI_APPLICATION = "config.asgi.application"

# MySQL / TiDB Cloud Starter Configuration (credentials strictly from environment variables;
# verified TLS is enabled automatically for *.tidbcloud.com hosts and port 4000).
DATABASES = {
    "default": build_mysql_database_config(os.environ),
}

# MySQL / TiDB Cloud Starter do not support conditional (W036) or functional/expression (W044)
# unique constraints; Django skips creating those constraints on MySQL and uniqueness is enforced
# at the application/serializer layer. Keep all errors (E*) and other checks active.
SILENCED_SYSTEM_CHECKS = [
    "models.W036",
    "models.W044",
]

# Password validation
AUTH_PASSWORD_VALIDATORS = [
    {"NAME": "django.contrib.auth.password_validation.UserAttributeSimilarityValidator"},
    {"NAME": "django.contrib.auth.password_validation.MinimumLengthValidator", "OPTIONS": {"min_length": 8}},
    {"NAME": "django.contrib.auth.password_validation.CommonPasswordValidator"},
    {"NAME": "django.contrib.auth.password_validation.NumericPasswordValidator"},
]

# Internationalization
LANGUAGE_CODE = "en-us"
TIME_ZONE = "UTC"
USE_I18N = True
USE_TZ = True

# Static files & built React SPA bundle (for single-service Render deployment)
STATIC_URL = "static/"
STATIC_ROOT = BASE_DIR / "staticfiles"
FRONTEND_DIST_DIR = Path(
    os.environ.get("FRONTEND_DIST_DIR", str(BASE_DIR / "frontend_dist"))
)
STORAGES = {
    "default": {
        "BACKEND": "django.core.files.storage.FileSystemStorage",
    },
    "staticfiles": {
        "BACKEND": "whitenoise.storage.CompressedStaticFilesStorage",
    },
}

# Private media storage served only through authorized API download views
MEDIA_ROOT = Path(os.environ.get("MEDIA_ROOT", str(BASE_DIR / "private_media")))
MAX_UPLOAD_SIZE = 5 * 1024 * 1024
DATA_UPLOAD_MAX_MEMORY_SIZE = int(os.environ.get("DATA_UPLOAD_MAX_MEMORY_SIZE", str(12 * 1024 * 1024)))
FILE_UPLOAD_MAX_MEMORY_SIZE = int(os.environ.get("FILE_UPLOAD_MAX_MEMORY_SIZE", str(5 * 1024 * 1024)))

DEFAULT_AUTO_FIELD = "django.db.models.BigAutoField"

# Django REST Framework
# Note: Production authentication & login/signup flow are reserved for Phase 20.
REST_FRAMEWORK = {
    "DEFAULT_RENDERER_CLASSES": [
        "rest_framework.renderers.JSONRenderer",
    ],
    "DEFAULT_AUTHENTICATION_CLASSES": [
        "apps.accounts.jwt_service.TeamFlowJWTAuthentication",
        "rest_framework.authentication.SessionAuthentication",
    ],
    "DEFAULT_PERMISSION_CLASSES": [
        "rest_framework.permissions.AllowAny",
    ],
    "DEFAULT_THROTTLE_CLASSES": [
        "rest_framework.throttling.AnonRateThrottle",
        "rest_framework.throttling.UserRateThrottle",
        "rest_framework.throttling.ScopedRateThrottle",
    ],
    "DEFAULT_THROTTLE_RATES": {
        "anon": os.environ.get("API_THROTTLE_ANON", "120/minute"),
        "user": os.environ.get("API_THROTTLE_USER", "300/minute"),
        "auth": os.environ.get("API_THROTTLE_AUTH", "20/minute"),
        "ai": os.environ.get("API_THROTTLE_AI", "30/minute"),
        "upload": os.environ.get("API_THROTTLE_UPLOAD", "30/minute"),
        "webhooks": os.environ.get("API_THROTTLE_WEBHOOKS", "120/minute"),
    },
    "EXCEPTION_HANDLER": "apps.health.exceptions.safe_api_exception_handler",
}

# Phase 20: JWT, Email Verification & Always-Enabled Demo Accounts
def _parse_optional_bool_env(name: str):
    raw = os.environ.get(name, "").strip().lower()
    if raw == "":
        return None
    if raw in {"false", "0", "no", "off"}:
        return False
    if raw in {"true", "1", "yes", "on"}:
        return True
    return None


def _resolve_demo_enabled() -> bool:
    explicit = _parse_optional_bool_env("DEMO_ACCOUNT_ENABLED")
    if explicit is not None:
        return explicit
    legacy = _parse_optional_bool_env("DEMO_MODE")
    if legacy is not None:
        return legacy
    return True


JWT_SECRET_KEY = os.environ.get("JWT_SECRET_KEY", "").strip()
JWT_ACCESS_TTL_MINUTES = int(os.environ.get("JWT_ACCESS_TTL_MINUTES", "15"))
JWT_REFRESH_TTL_DAYS = int(os.environ.get("JWT_REFRESH_TTL_DAYS", "7"))
AUTH_REQUIRE_EMAIL_VERIFICATION = (
    os.environ.get("AUTH_REQUIRE_EMAIL_VERIFICATION", "False").strip().lower() == "true"
)
DEMO_ACCOUNT_ENABLED = _resolve_demo_enabled()
DEMO_MODE = DEMO_ACCOUNT_ENABLED

# CORS & CSRF configuration (explicit origin allowlist — no wildcard)
CORS_ALLOWED_ORIGINS = [
    origin.strip()
    for origin in os.environ.get(
        "CORS_ALLOWED_ORIGINS",
        "http://localhost:3000,http://127.0.0.1:3000,http://localhost:5173,http://127.0.0.1:5173",
    ).split(",")
    if origin.strip()
]
CORS_ALLOW_CREDENTIALS = True

CSRF_TRUSTED_ORIGINS = [
    origin.strip()
    for origin in os.environ.get(
        "CSRF_TRUSTED_ORIGINS",
        os.environ.get(
            "CORS_ALLOWED_ORIGINS",
            "http://localhost:3000,http://127.0.0.1:3000,http://localhost:5173,http://127.0.0.1:5173",
        ),
    ).split(",")
    if origin.strip()
]

# Baseline security headers (tightened further in staging/production)
SECURE_CONTENT_TYPE_NOSNIFF = True
SECURE_REFERRER_POLICY = "strict-origin-when-cross-origin"
X_FRAME_OPTIONS = "DENY"
SESSION_COOKIE_HTTPONLY = True
CSRF_COOKIE_HTTPONLY = True
SESSION_COOKIE_SAMESITE = "Lax"
CSRF_COOKIE_SAMESITE = "Lax"

# Phase 8: Django Channels & Redis Channel Layer
REDIS_URL = os.environ.get("REDIS_URL", "").strip()
REDIS_HOST = os.environ.get("REDIS_HOST", "127.0.0.1").strip()
REDIS_PORT = int(os.environ.get("REDIS_PORT", "6379"))
USE_INMEMORY_CHANNEL_LAYER = (
    os.environ.get("USE_INMEMORY_CHANNEL_LAYER", "False").strip().lower() == "true"
)

if USE_INMEMORY_CHANNEL_LAYER and DEBUG:
    CHANNEL_LAYERS = {
        "default": {
            "BACKEND": "channels.layers.InMemoryChannelLayer",
        }
    }
else:
    CHANNEL_LAYERS = {
        "default": {
            "BACKEND": "channels_redis.core.RedisChannelLayer",
            "CONFIG": {
                "hosts": [REDIS_URL] if REDIS_URL else [(REDIS_HOST, REDIS_PORT)],
            },
        }
    }

# Isolated development-only identity gate (strictly disabled when DEBUG=False)
TEAMFLOW_DEV_ALLOW_HEADER_IDENTITY = (
    DEBUG
    and os.environ.get("TEAMFLOW_DEV_ALLOW_HEADER_IDENTITY", "True").strip().lower() == "true"
)

# Phase 8 chat upload constraints
CHAT_MAX_ATTACHMENT_BYTES = 5 * 1024 * 1024  # 5 MB
CHAT_DEFAULT_PAGE_SIZE = 30
CHAT_MAX_PAGE_SIZE = 100

# Runtime execution profile (supports explicit TEAMFLOW_FREE_TIER=true zero-cost mode)
_RUNTIME_MODE = resolve_runtime_execution_config(os.environ)
TEAMFLOW_FREE_TIER = _RUNTIME_MODE["free_tier"]
STORAGE_IS_EPHEMERAL = _RUNTIME_MODE["storage_is_ephemeral"]
ALLOW_EPHEMERAL_UPLOADS = _RUNTIME_MODE["allow_ephemeral_uploads"]

# Phase 9: Celery & Redis scheduled reminders
CELERY_BROKER_URL = os.environ.get(
    "CELERY_BROKER_URL", REDIS_URL or f"redis://{REDIS_HOST}:{REDIS_PORT}/1"
)
CELERY_RESULT_BACKEND = os.environ.get(
    "CELERY_RESULT_BACKEND", REDIS_URL or f"redis://{REDIS_HOST}:{REDIS_PORT}/2"
)
CELERY_ACCEPT_CONTENT = ["json"]
CELERY_TASK_SERIALIZER = "json"
CELERY_RESULT_SERIALIZER = "json"
CELERY_TIMEZONE = TIME_ZONE
CELERY_TASK_ALWAYS_EAGER = _RUNTIME_MODE["celery_task_always_eager"]
CELERY_TASK_EAGER_PROPAGATES = _RUNTIME_MODE["celery_task_eager_propagates"]
CELERY_BEAT_ENABLED = _RUNTIME_MODE["celery_beat_enabled"]
CELERY_TASK_ACKS_LATE = True
CELERY_WORKER_PREFETCH_MULTIPLIER = 1
CELERY_BROKER_CONNECTION_RETRY_ON_STARTUP = True

# Phase 10 + Dual Email Provider Architecture (Resend primary; Gmail SMTP fallback disabled in free mode)
EMAIL_BACKEND = os.environ.get(
    "EMAIL_BACKEND", "django.core.mail.backends.console.EmailBackend"
)
EMAIL_PROVIDER = _RUNTIME_MODE["email_provider"]
EMAIL_FALLBACK_PROVIDER = _RUNTIME_MODE["email_fallback_provider"]

# Resend API (Primary default)
RESEND_API_KEY = os.environ.get("RESEND_API_KEY", "").strip()
RESEND_API_URL = os.environ.get("RESEND_API_URL", "https://api.resend.com/emails").strip()
RESEND_WEBHOOK_SECRET = os.environ.get("RESEND_WEBHOOK_SECRET", "").strip()

# Gmail SMTP (Secondary fallback — use Google App Password)
GMAIL_EMAIL = os.environ.get("GMAIL_EMAIL", "").strip()
GMAIL_APP_PASSWORD = os.environ.get("GMAIL_APP_PASSWORD", "").strip()
GMAIL_SMTP_HOST = os.environ.get("GMAIL_SMTP_HOST", "smtp.gmail.com").strip()
GMAIL_SMTP_PORT = int(os.environ.get("GMAIL_SMTP_PORT", "587"))
GMAIL_USE_TLS = os.environ.get("GMAIL_USE_TLS", "True").strip().lower() == "true"

# Generic SMTP fallback compatibility
EMAIL_HOST = os.environ.get("EMAIL_HOST", GMAIL_SMTP_HOST)
EMAIL_PORT = int(os.environ.get("EMAIL_PORT", str(GMAIL_SMTP_PORT)))
EMAIL_HOST_USER = os.environ.get("EMAIL_HOST_USER", GMAIL_EMAIL)
EMAIL_HOST_PASSWORD = os.environ.get("EMAIL_HOST_PASSWORD", GMAIL_APP_PASSWORD)
EMAIL_USE_TLS = os.environ.get("EMAIL_USE_TLS", "True").strip().lower() == "true"
DEFAULT_FROM_EMAIL = os.environ.get("DEFAULT_FROM_EMAIL", "no-reply@teamflow.local").strip()

# Email reliability & security policies
EMAIL_REQUEST_TIMEOUT = int(os.environ.get("EMAIL_REQUEST_TIMEOUT", "15"))
EMAIL_MAX_RETRIES = int(os.environ.get("EMAIL_MAX_RETRIES", "3"))
EMAIL_BACKOFF_BASE_SECONDS = int(os.environ.get("EMAIL_BACKOFF_BASE_SECONDS", "30"))
EMAIL_BACKOFF_MAX_SECONDS = int(os.environ.get("EMAIL_BACKOFF_MAX_SECONDS", "600"))
EMAIL_RATE_LIMIT_PER_RECIPIENT_PER_HOUR = int(
    os.environ.get("EMAIL_RATE_LIMIT_PER_RECIPIENT_PER_HOUR", "10")
)
EMAIL_RATE_LIMIT_GLOBAL_PER_MINUTE = int(
    os.environ.get("EMAIL_RATE_LIMIT_GLOBAL_PER_MINUTE", "120")
)
EMAIL_FORCE_HTTPS_LINKS = (
    os.environ.get("EMAIL_FORCE_HTTPS_LINKS", "False" if DEBUG else "True").strip().lower()
    == "true"
)
EMAIL_WEBHOOK_TOLERANCE_SECONDS = int(os.environ.get("EMAIL_WEBHOOK_TOLERANCE_SECONDS", "300"))
TEAMFLOW_APP_BASE_URL = os.environ.get("TEAMFLOW_APP_BASE_URL", "http://localhost:3000")

# OTP Verification & Dev/Test-Only Unlimited Resend Policy
# Unlimited resend is STRICTLY restricted to DEBUG=True or explicit testing env + exact TEST_OTP_EMAIL match.
# Production settings hard-disable TEST_OTP_UNLIMITED_RESEND unconditionally.
TEST_OTP_EMAIL = os.environ.get("TEST_OTP_EMAIL", "").strip().lower()
TEST_OTP_UNLIMITED_RESEND = (
    os.environ.get("TEST_OTP_UNLIMITED_RESEND", "False").strip().lower() == "true"
)
OTP_EXPIRY_MINUTES = max(1, min(int(os.environ.get("OTP_EXPIRY_MINUTES", "10")), 60))
OTP_LENGTH = max(4, min(int(os.environ.get("OTP_LENGTH", "6")), 10))
OTP_MAX_VERIFY_ATTEMPTS = max(1, min(int(os.environ.get("OTP_MAX_VERIFY_ATTEMPTS", "5")), 10))
OTP_RESEND_COOLDOWN_SECONDS = max(0, int(os.environ.get("OTP_RESEND_COOLDOWN_SECONDS", "60")))
OTP_MAX_RESENDS_PER_HOUR = max(1, int(os.environ.get("OTP_MAX_RESENDS_PER_HOUR", "5")))

# Phase 13: Configurable profile & organization logo upload size limit (2 MB default)
PROFILE_IMAGE_MAX_BYTES = int(os.environ.get("PROFILE_IMAGE_MAX_BYTES", str(2 * 1024 * 1024)))

# Phase 15: Configurable private document storage backend and upload size limit (10 MB default)
FILES_MAX_UPLOAD_BYTES = int(os.environ.get("FILES_MAX_UPLOAD_BYTES", str(10 * 1024 * 1024)))
FILES_STORAGE_ROOT = Path(os.environ.get("FILES_STORAGE_ROOT", str(MEDIA_ROOT / "documents")))

# Phase 17: AI-Powered TeamFlow Assistant (Google Gemini API — server-side only)
GEMINI_API_KEY = os.environ.get("GEMINI_API_KEY", "").strip()
GEMINI_MODEL = os.environ.get("GEMINI_MODEL", "gemini-helium").strip() or "gemini-helium"
AI_ASSISTANT_ENABLED = (
    os.environ.get("AI_ASSISTANT_ENABLED", "True").strip().lower() == "true"
)
AI_MAX_REQUESTS_PER_USER = int(os.environ.get("AI_MAX_REQUESTS_PER_USER", "30"))
AI_REQUEST_TIMEOUT = int(os.environ.get("AI_REQUEST_TIMEOUT", "60"))
AI_MAX_INPUT_CHARS = int(os.environ.get("AI_MAX_INPUT_CHARS", "12000"))
AI_MAX_OUTPUT_TOKENS = int(os.environ.get("AI_MAX_OUTPUT_TOKENS", "2048"))

# Phase 18: Advanced Integrations & External Services
INTEGRATIONS_ENABLED = (
    os.environ.get("INTEGRATIONS_ENABLED", "True").strip().lower() == "true"
)
INTEGRATION_ENCRYPTION_KEY = os.environ.get("INTEGRATION_ENCRYPTION_KEY", "").strip()

# Phase 19: Monitoring, Error Tracking & Structured Logging
LOG_LEVEL = os.environ.get("DJANGO_LOG_LEVEL", "INFO").strip().upper()
SENTRY_DSN = os.environ.get("SENTRY_DSN", "").strip()
TEAMFLOW_APP_VERSION = os.environ.get("TEAMFLOW_APP_VERSION", "1.0.0-phase19").strip()

LOGGING = {
    "version": 1,
    "disable_existing_loggers": False,
    "filters": {
        "redact_secrets": {
            "()": "apps.health.logging_utils.RedactingLogFilter",
        },
    },
    "formatters": {
        "json": {
            "()": "apps.health.logging_utils.JsonLogFormatter",
        },
        "console": {
            "format": "[%(asctime)s] %(levelname)s %(name)s: %(message)s",
        },
    },
    "handlers": {
        "console": {
            "class": "logging.StreamHandler",
            "filters": ["redact_secrets"],
            "formatter": os.environ.get("DJANGO_LOG_FORMAT", "json" if not DEBUG else "console"),
        },
    },
    "root": {
        "handlers": ["console"],
        "level": LOG_LEVEL,
    },
    "loggers": {
        "django": {
            "handlers": ["console"],
            "level": LOG_LEVEL,
            "propagate": False,
        },
        "django.security": {
            "handlers": ["console"],
            "level": "WARNING",
            "propagate": False,
        },
        "teamflow": {
            "handlers": ["console"],
            "level": LOG_LEVEL,
            "propagate": False,
        },
    },
}
