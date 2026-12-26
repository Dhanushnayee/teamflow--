"""Pure-stdlib runtime execution mode resolver for TeamFlow.

Controls the optional zero-cost Render Free Tier strategy via `TEAMFLOW_FREE_TIER=true`
without altering normal paid production deployments or bypassing any security invariants.
"""
from __future__ import annotations

import os
from collections.abc import Mapping


_TRUE_VALUES = frozenset({"true", "1", "yes", "on"})
_FALSE_VALUES = frozenset({"false", "0", "no", "off"})


def parse_optional_bool(env: Mapping[str, str], key: str) -> bool | None:
    raw = str(env.get(key, "")).strip().lower()
    if not raw:
        return None
    if raw in _TRUE_VALUES:
        return True
    if raw in _FALSE_VALUES:
        return False
    return None


def parse_bool(env: Mapping[str, str], key: str, default: bool = False) -> bool:
    parsed = parse_optional_bool(env, key)
    return default if parsed is None else parsed


def is_free_tier_enabled(env: Mapping[str, str] | None = None) -> bool:
    source = os.environ if env is None else env
    return parse_bool(source, "TEAMFLOW_FREE_TIER", default=False)


def is_external_storage_configured(env: Mapping[str, str] | None = None) -> bool:
    source = os.environ if env is None else env
    for key in (
        "S3_BUCKET_NAME",
        "AWS_STORAGE_BUCKET_NAME",
        "R2_BUCKET_NAME",
        "OBJECT_STORAGE_BUCKET",
    ):
        if str(source.get(key, "")).strip():
            return True
    return False


def resolve_runtime_execution_config(env: Mapping[str, str] | None = None) -> dict:
    """Resolve Celery, Beat, Email fallback, and ephemeral upload policy settings.

    When TEAMFLOW_FREE_TIER=true:
    - Celery tasks run synchronously in-process (CELERY_TASK_ALWAYS_EAGER=True,
      CELERY_TASK_EAGER_PROPAGATES=False) so no paid Background Worker is required.
    - Celery Beat schedules are disabled (CELERY_BEAT_ENABLED=False).
    - Resend API stays primary; Gmail SMTP fallback is strictly disabled
      (EMAIL_FALLBACK_PROVIDER="").
    - Permanent uploads to the ephemeral filesystem are blocked unless external
      object storage is configured or ALLOW_EPHEMERAL_UPLOADS=true is set explicitly.
    """
    source = os.environ if env is None else env
    free_tier = is_free_tier_enabled(source)

    email_provider = str(source.get("EMAIL_PROVIDER", "resend")).strip().lower() or "resend"
    default_fallback = "" if free_tier else ("gmail" if email_provider == "resend" else "resend")
    raw_fallback = source.get("EMAIL_FALLBACK_PROVIDER", None)
    if free_tier:
        # In free-tier mode, strictly disable Gmail SMTP fallback while keeping Resend API.
        email_fallback = ""
    elif raw_fallback is None:
        email_fallback = default_fallback
    else:
        normalized_fallback = str(raw_fallback).strip().lower()
        email_fallback = "" if normalized_fallback in {"none", "disabled", "false", "off"} else normalized_fallback

    explicit_eager = parse_optional_bool(source, "CELERY_TASK_ALWAYS_EAGER")
    celery_eager = True if free_tier else (explicit_eager if explicit_eager is not None else False)

    explicit_propagates = parse_optional_bool(source, "CELERY_TASK_EAGER_PROPAGATES")
    celery_eager_propagates = (
        False if celery_eager else (explicit_propagates if explicit_propagates is not None else False)
    )

    explicit_beat = parse_optional_bool(source, "CELERY_BEAT_ENABLED")
    celery_beat_enabled = False if free_tier else (explicit_beat if explicit_beat is not None else True)

    external_storage = is_external_storage_configured(source)
    storage_is_ephemeral = free_tier and not external_storage
    explicit_allow_ephemeral = parse_optional_bool(source, "ALLOW_EPHEMERAL_UPLOADS")
    if storage_is_ephemeral:
        allow_ephemeral_uploads = (
            explicit_allow_ephemeral if explicit_allow_ephemeral is not None else False
        )
    else:
        allow_ephemeral_uploads = True

    return {
        "free_tier": free_tier,
        "celery_task_always_eager": celery_eager,
        "celery_task_eager_propagates": celery_eager_propagates,
        "celery_beat_enabled": celery_beat_enabled,
        "email_provider": email_provider,
        "email_fallback_provider": email_fallback,
        "external_storage_configured": external_storage,
        "storage_is_ephemeral": storage_is_ephemeral,
        "allow_ephemeral_uploads": allow_ephemeral_uploads,
    }


def is_celery_beat_enabled(django_settings=None, env: Mapping[str, str] | None = None) -> bool:
    """Helper used by config/celery.py so tests can validate beat gating cleanly."""
    if django_settings is not None and hasattr(django_settings, "CELERY_BEAT_ENABLED"):
        return bool(django_settings.CELERY_BEAT_ENABLED)
    return resolve_runtime_execution_config(env)["celery_beat_enabled"]
