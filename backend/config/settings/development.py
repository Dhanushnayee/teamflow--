"""Development Django settings for local TeamFlow work."""
import os

from .base import *  # noqa: F401, F403

TEAMFLOW_ENV = "development"
DEBUG = os.environ.get("DJANGO_DEBUG", "True").strip().lower() == "true"

# Isolated development-only identity gate (automatically disabled if DEBUG=False)
TEAMFLOW_DEV_ALLOW_HEADER_IDENTITY = (
    DEBUG
    and os.environ.get("TEAMFLOW_DEV_ALLOW_HEADER_IDENTITY", "True").strip().lower() == "true"
)

ALLOWED_HOSTS = [
    host.strip()
    for host in os.environ.get("DJANGO_ALLOWED_HOSTS", "localhost,127.0.0.1,0.0.0.0").split(",")
    if host.strip()
]

# Development convenience: optional in-memory channel layer when Redis is unavailable locally
if os.environ.get("USE_INMEMORY_CHANNEL_LAYER", "False").strip().lower() == "true":
    CHANNEL_LAYERS = {
        "default": {
            "BACKEND": "channels.layers.InMemoryChannelLayer",
        }
    }

EMAIL_BACKEND = os.environ.get(
    "EMAIL_BACKEND", "django.core.mail.backends.console.EmailBackend"
)
