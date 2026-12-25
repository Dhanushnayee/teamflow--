"""Staging Django settings mirroring production with softer HSTS defaults."""
import os

from .production import *  # noqa: F401, F403

TEAMFLOW_ENV = "staging"
SECURE_HSTS_SECONDS = int(os.environ.get("SECURE_HSTS_SECONDS", "300"))
SECURE_HSTS_PRELOAD = False
