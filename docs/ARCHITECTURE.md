# TeamFlow — Architecture Overview

## 1. Production Topology (Single Render Web Service)
```text
Browser (React SPA, pure JS in src/)
        │
        │  HTTPS (/ , /assets/* , /api/* , /admin/*)
        │  WSS   (/ws/*)
        ▼
┌──────────────────────────────────────────────────────────┐
│ Render Web Service: `teamflow` (root Dockerfile)         │
│  Daphne ASGI (config.asgi:application)                   │
│   ├── WhiteNoise staticfiles (/static/*)                 │
│   ├── Django REST API (/api/*) + api_not_found JSON 404  │
│   ├── Django Admin (/admin/*)                            │
│   ├── Django Channels WebSockets (/ws/*)                 │
│   └── SPA View (spa_views.py -> /app/frontend_dist/)     │
└──────────────┬───────────────────────────┬───────────────┘
               │ TLS (port 4000)           │ Redis protocol
               ▼                           ▼
  TiDB Cloud Starter                Render Redis (`teamflow-redis`)
  (`teamflow_db`, MySQL-compat)     ├── Channels layer
                                    └── Celery broker / result backend
                                           ▲
                          ┌────────────────┴────────────────┐
                          │                                 │
              `teamflow-celery-worker`          `teamflow-celery-beat`
              (async email, reminders,          (scheduled tasks,
               webhooks)                         strictly 1 instance)
```

## 2. Key Architectural Decisions
- **Same-Origin Serving:** Building `dist/` directly into `/app/frontend_dist` eliminates cross-origin cookie complications for `HttpOnly` refresh tokens and lets WebSockets derive `ws://` or `wss://` from `window.location.host` automatically.
- **Fail-Closed Database & Redis:** `backend/config/db_config.py` forces verified TLS on TiDB Cloud (`*.tidbcloud.com` or port `4000`). `backend/config/settings/production.py` raises `ImproperlyConfigured` if `DB_HOST` or `REDIS_URL`/`REDIS_HOST` is missing or points to `localhost`/`127.0.0.1`.
- **Safe SPA Path Resolution:** `backend/apps/health/spa_views.py` resolves requested assets strictly inside `FRONTEND_DIST_DIR`, blocks path traversal/null bytes, returns JSON `404` for unknown `/api/*` routes, and serves `index.html` with `no-cache` for client-side routes.
- **Startup Initialization:** `backend/entrypoint.sh` executes `migrate --noinput` and idempotent `ensure_demo_accounts` only when starting a web server (`daphne`, `runserver`, `uvicorn`, `gunicorn`), skipping them on Celery workers unless `RUN_DB_INIT=true`.
- **Authentication & Isolation:**
  - Short-lived HS256 JWT access tokens live strictly in memory (`src/services/authService.js`).
  - Refresh tokens live in rotated `HttpOnly` cookies with reuse detection.
  - Initial unauthenticated bootstrap calls `refreshAccessToken({ silent: true })` so visitors on `/login` never see a false "session expired" banner.
  - Demo accounts (`Admin`, `Manager`, `Employee`) are isolated inside the `teamflow-demo-workspace` organization with role-based permissions and mutation guards.
- **Preview Runtime Note:** For zero-dependency local UI preview inside Node.js environments, `server.js` + `server/*` mirrors API/WS routes on port `3000` backed by `data/*.store.json`. Production uses Django + TiDB Cloud Starter + Redis.

## 3. External Services
- **Email:** `backend/apps/notifications/email/manager.py` sends via Resend primary with Gmail SMTP fallback, idempotency keys, delivery attempt logging, and exponential backoff via Celery.
- **AI:** Google Gemini calls execute server-side only (API key never shipped to frontend).
- **OTP Policy:** `backend/apps/accounts/otp_service.py` uses CSPRNG codes, salted HMAC-SHA256 digests, constant-time comparison, single-use expiry, and attempt limits. Unlimited resend for `TEST_OTP_EMAIL` is restricted strictly to non-production debug/testing environments.
