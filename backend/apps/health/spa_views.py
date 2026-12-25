"""Safe SPA & static-asset fallback views for single-service deployment.

Serves the built React/Vite bundle (FRONTEND_DIST_DIR) from the same Daphne/Django
process as /api/ and /ws/, while preventing path traversal and ensuring unknown
API routes always return JSON 404 rather than HTML.
"""
from __future__ import annotations

import mimetypes
from pathlib import Path


def resolve_safe_spa_path(dist_dir: Path, request_path: str) -> Path | None:
    """Resolve a relative asset path strictly inside dist_dir (no traversal)."""
    cleaned = (request_path or "").lstrip("/")
    if not cleaned or "\x00" in cleaned:
        return None
    base = dist_dir.resolve()
    candidate = (base / cleaned).resolve()
    try:
        candidate.relative_to(base)
    except ValueError:
        return None
    if candidate.is_file():
        return candidate
    return None


def _get_dist_dir() -> Path:
    from django.conf import settings

    configured = getattr(settings, "FRONTEND_DIST_DIR", None)
    if configured:
        return Path(configured)
    return Path(settings.BASE_DIR) / "frontend_dist"


def api_not_found(request, path: str = ""):
    """Return consistent JSON 404 for unknown /api/* paths."""
    from django.http import JsonResponse

    return JsonResponse(
        {
            "status": "error",
            "detail": f"API endpoint '/api/{path}' was not found.",
        },
        status=404,
    )


def serve_spa(request, path: str = ""):
    """Serve built frontend asset if present, otherwise return SPA index.html."""
    from django.http import FileResponse, HttpResponseNotFound

    dist_dir = _get_dist_dir()
    if not dist_dir.is_dir():
        return HttpResponseNotFound(
            "TeamFlow frontend bundle is not built in this container.",
            content_type="text/plain; charset=utf-8",
        )

    asset_path = resolve_safe_spa_path(dist_dir, path)
    if asset_path is not None:
        content_type, _ = mimetypes.guess_type(str(asset_path))
        response = FileResponse(
            asset_path.open("rb"),
            content_type=content_type or "application/octet-stream",
        )
        if path.startswith("assets/"):
            response["Cache-Control"] = "public, max-age=31536000, immutable"
        else:
            response["Cache-Control"] = "public, max-age=3600"
        return response

    index_file = dist_dir / "index.html"
    if not index_file.is_file():
        return HttpResponseNotFound(
            "TeamFlow index.html not found in frontend bundle.",
            content_type="text/plain; charset=utf-8",
        )

    response = FileResponse(
        index_file.open("rb"),
        content_type="text/html; charset=utf-8",
    )
    response["Cache-Control"] = "no-cache"
    return response
