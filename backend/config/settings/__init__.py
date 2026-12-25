"""Environment-aware Django settings loader for TeamFlow.

Supports DJANGO_ENV values:
- development (default)
- testing
- staging
- production

Existing deployments using DJANGO_SETTINGS_MODULE=config.settings continue to work
without changes. Operators may also target config.settings.<env> explicitly.
"""
import os

_ENV_ALIAS = {
    "dev": "development",
    "development": "development",
    "test": "testing",
    "testing": "testing",
    "stage": "staging",
    "staging": "staging",
    "prod": "production",
    "production": "production",
}

_RAW_ENV = os.environ.get("DJANGO_ENV", "").strip().lower()
_DEBUG_FALLBACK = os.environ.get("DJANGO_DEBUG", "").strip().lower()

if _RAW_ENV in _ENV_ALIAS:
    ACTIVE_ENV = _ENV_ALIAS[_RAW_ENV]
elif _DEBUG_FALLBACK == "false":
    ACTIVE_ENV = "production"
else:
    ACTIVE_ENV = "development"

if ACTIVE_ENV == "production":
    from .production import *  # noqa: F401, F403
elif ACTIVE_ENV == "staging":
    from .staging import *  # noqa: F401, F403
elif ACTIVE_ENV == "testing":
    from .testing import *  # noqa: F401, F403
else:
    from .development import *  # noqa: F401, F403
