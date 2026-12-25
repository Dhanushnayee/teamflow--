# TeamFlow — Production Deployment Guide (Render + External MySQL 8.0)

> **Critical Deployment Blocker (Phase 20 Pending):**
> Login, Signup, and final production user authentication are intentionally reserved for **Phase 20**.
> Development header-identity fallbacks are strictly disabled when `DJANGO_ENV=production` / `DEBUG=False`,
> but do **not** open TeamFlow to public production traffic until Phase 20 authentication is completed.

## 1. Expected Architecture
- **Frontend:** Render Static Site serving `dist/` (built with Vite, SPA rewrite `/* -> /index.html`).
- **Backend API & WebSockets:** Render Docker Web Service running **Daphne** (`config.asgi:application`).
- **Background Jobs:** Two separate Render Docker Background Workers:
  - `teamflow-celery-worker` (`celery -A config worker -l info --concurrency=2`)
  - `teamflow-celery-beat` (`celery -A config beat -l info` — **exactly 1 instance**)
- **Redis:** Render Key Value / Redis (or external managed Redis) for Django Channels + Celery broker.
- **Database:** **External managed MySQL 8.0** (e.g., AWS RDS MySQL, Aiven MySQL, DigitalOcean Managed MySQL, Railway MySQL). Render does not provide native managed MySQL.

## 2. Pre-Deployment Checklist
1. Provision an external **MySQL 8.0** database with `utf8mb4` / `utf8mb4_unicode_ci` and TLS enabled.
2. Take a full `mysqldump` backup (see `docs/DATABASE_MYSQL.md`).
3. Configure a **50+ character** `DJANGO_SECRET_KEY` (never reuse dev keys).
4. Generate a persistent 32-byte `INTEGRATION_ENCRYPTION_KEY` for Phase 18 encrypted OAuth tokens.
5. Set explicit `DJANGO_ALLOWED_HOSTS`, `CORS_ALLOWED_ORIGINS`, and `CSRF_TRUSTED_ORIGINS` (no wildcards).
6. Set `VITE_API_BASE_URL` (e.g., `https://api.yourdomain.com/api`) and `VITE_WS_BASE_URL` (e.g., `wss://api.yourdomain.com`) on the frontend service.
7. Never place private keys (`DB_PASSWORD`, `GEMINI_API_KEY`, `GOOGLE_CLIENT_SECRET`, etc.) in `VITE_*` variables.

## 3. Ephemeral Filesystem & Media Storage Limitation
Render container filesystems are **ephemeral** — any files saved to `private_media/` (Phase 15 documents, chat attachments, avatars, organization logos) are lost on restart or redeploy.

For production uploads, choose one:
- Mount a **Render Persistent Disk** at `/app/private_media` on the backend (and attach object storage if Celery workers need direct file access), OR
- Configure S3-compatible object storage (AWS S3, Cloudflare R2, DigitalOcean Spaces) via Django storage backend before enabling production file uploads.

## 4. Migration & Release Steps
Never run destructive migrations automatically. Run migrations explicitly before promoting traffic:
```bash
# In Render backend Shell or pre-deploy command
DJANGO_ENV=production python manage.py check --deploy
DJANGO_ENV=production python manage.py migrate --plan
DJANGO_ENV=production python manage.py migrate --noinput
DJANGO_ENV=production python manage.py collectstatic --noinput
```

## 5. Health & Readiness Checks
- **Liveness:** `GET /api/health/live/` (fast, no external checks)
- **Readiness:** `GET /api/health/ready/` (verifies MySQL `SELECT 1`, Redis `PING`, Celery status; returns `503` if degraded)
- **Legacy Health:** `GET /api/health/` (`{"status": "success", "message": "TeamFlow API is running"}`)
- **Frontend:** `GET /healthz` (when running via Docker Nginx)

## 6. OAuth Callback URLs (When External Integrations Are Enabled)
Register exact HTTPS callback URLs matching your deployed domain:
- `<FRONTEND_ORIGIN>/auth/callback`
- `<BACKEND_ORIGIN>/api/integrations/<provider>/oauth/callback`

## 7. Rollback Procedure
1. Revert to the previous deploy in Render dashboard (zero downtime for frontend static assets).
2. If a schema migration caused issues, stop workers, restore from the pre-deploy `mysqldump` snapshot or run the targeted backward migration (`python manage.py migrate <app> <previous_number>`), then redeploy.
3. Confirm `GET /api/health/ready/` returns `200 OK` before resuming normal traffic.
