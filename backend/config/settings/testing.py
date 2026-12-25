"""Testing Django settings for automated CI and unit test suites."""
from .base import *  # noqa: F401, F403

TEAMFLOW_ENV = "testing"
DEBUG = False
TEAMFLOW_DEV_ALLOW_HEADER_IDENTITY = False

ALLOWED_HOSTS = ["testserver", "localhost", "127.0.0.1"]

# Speed up tests safely without touching production settings
PASSWORD_HASHERS = [
    "django.contrib.auth.hashers.MD5PasswordHasher",
]

CACHES = {
    "default": {
        "BACKEND": "django.core.cache.backends.locmem.LocMemCache",
        "LOCATION": "teamflow-test-cache",
    }
}

CHANNEL_LAYERS = {
    "default": {
        "BACKEND": "channels.layers.InMemoryChannelLayer",
    }
}

EMAIL_BACKEND = "django.core.mail.backends.locmem.EmailBackend"
CELERY_TASK_ALWAYS_EAGER = True
CELERY_TASK_EAGER_PROPAGATES = True

LOGGING["root"]["level"] = "WARNING"  # noqa: F405
LOGGING["loggers"]["django"]["level"] = "WARNING"  # noqa: F405
LOGGING["loggers"]["teamflow"]["level"] = "WARNING"  # noqa: F405
