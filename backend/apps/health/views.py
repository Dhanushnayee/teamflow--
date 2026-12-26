"""Health, liveness, and readiness endpoints for TeamFlow.

Note: These endpoints never return database credentials, secret keys, or internal URLs.
"""
import logging
import os

from django.conf import settings
from django.db import connections
from rest_framework import status
from rest_framework.decorators import api_view, permission_classes, throttle_classes
from rest_framework.permissions import AllowAny
from rest_framework.response import Response

logger = logging.getLogger("teamflow.health")


def _check_database() -> dict:
    try:
        conn = connections["default"]
        with conn.cursor() as cursor:
            cursor.execute("SELECT 1")
            cursor.fetchone()
        return {"status": "ok", "engine": "mysql"}
    except Exception:
        logger.warning("Readiness check: database connectivity failed.")
        return {"status": "error", "engine": "mysql"}


def _check_redis() -> dict:
    redis_url = getattr(settings, "REDIS_URL", "").strip()
    redis_host = getattr(settings, "REDIS_HOST", "127.0.0.1").strip()
    redis_port = int(getattr(settings, "REDIS_PORT", 6379))
    try:
        import redis

        client = (
            redis.from_url(redis_url, socket_connect_timeout=2, socket_timeout=2)
            if redis_url
            else redis.Redis(host=redis_host, port=redis_port, socket_connect_timeout=2, socket_timeout=2)
        )
        ok = bool(client.ping())
        return {"status": "ok" if ok else "error"}
    except Exception:
        logger.warning("Readiness check: Redis connectivity failed.")
        return {"status": "error"}


def _check_celery() -> dict:
    free_tier = bool(getattr(settings, "TEAMFLOW_FREE_TIER", False))
    beat_enabled = bool(getattr(settings, "CELERY_BEAT_ENABLED", True))
    if getattr(settings, "CELERY_TASK_ALWAYS_EAGER", False):
        return {
            "status": "ok",
            "mode": "eager",
            "free_tier": free_tier,
            "beat_enabled": beat_enabled,
        }
    if os.environ.get("HEALTH_CHECK_CELERY_PING", "False").strip().lower() != "true":
        return {
            "status": "configured",
            "mode": "async",
            "free_tier": free_tier,
            "beat_enabled": beat_enabled,
        }
    try:
        from config.celery import app as celery_app

        replies = celery_app.control.inspect(timeout=1.5).ping() or {}
        return {
            "status": "ok" if replies else "unavailable",
            "workers": len(replies),
            "free_tier": free_tier,
            "beat_enabled": beat_enabled,
        }
    except Exception:
        logger.warning("Readiness check: Celery worker ping failed.")
        return {
            "status": "unavailable",
            "workers": 0,
            "free_tier": free_tier,
            "beat_enabled": beat_enabled,
        }


@api_view(["GET"])
@permission_classes([AllowAny])
@throttle_classes([])
def health_check(request):
    """Preserve Phase 1 contract confirming the TeamFlow API is running."""
    return Response(
        {
            "status": "success",
            "message": "TeamFlow API is running",
        },
        status=status.HTTP_200_OK,
    )


@api_view(["GET"])
@permission_classes([AllowAny])
@throttle_classes([])
def liveness_check(request):
    """Lightweight liveness probe with no external dependency checks."""
    return Response(
        {
            "status": "ok",
            "service": "teamflow-api",
            "version": getattr(settings, "TEAMFLOW_APP_VERSION", "1.0.0-phase19"),
        },
        status=status.HTTP_200_OK,
    )


@api_view(["GET"])
@permission_classes([AllowAny])
@throttle_classes([])
def readiness_check(request):
    """Readiness probe checking MySQL, Redis, and Celery configuration."""
    db_status = _check_database()
    redis_status = _check_redis()
    celery_status = _check_celery()

    storage_is_ephemeral = bool(getattr(settings, "STORAGE_IS_EPHEMERAL", False))
    allow_ephemeral = bool(getattr(settings, "ALLOW_EPHEMERAL_UPLOADS", True))
    storage_status = {
        "status": "ephemeral" if storage_is_ephemeral else "persistent",
        "persistent_uploads_enabled": (not storage_is_ephemeral),
        "ephemeral_uploads_allowed": allow_ephemeral,
    }

    all_ready = db_status["status"] == "ok" and redis_status["status"] == "ok"
    http_code = status.HTTP_200_OK if all_ready else status.HTTP_503_SERVICE_UNAVAILABLE
    return Response(
        {
            "status": "ready" if all_ready else "degraded",
            "environment": getattr(settings, "TEAMFLOW_ENV", "unknown"),
            "free_tier": bool(getattr(settings, "TEAMFLOW_FREE_TIER", False)),
            "checks": {
                "database": db_status,
                "redis": redis_status,
                "celery": celery_status,
                "storage": storage_status,
            },
        },
        status=http_code,
    )
