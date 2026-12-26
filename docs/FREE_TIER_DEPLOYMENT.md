# TeamFlow — Zero-Cost (₹0/month) Render Deployment Guide

This guide covers deploying **TeamFlow** at **₹0/month** on Render without paid Background Workers, Celery Beat, or persistent disks, using **`render.free.yaml`**.

> For the standard paid production deployment with dedicated Celery worker/beat containers, see [`render.yaml`](../render.yaml) and [`docs/DEPLOYMENT.md`](DEPLOYMENT.md).

## 1. Zero-Cost Target Architecture
- **1 × Render Free Docker Web Service (`teamflow`)**: Built from root `./Dockerfile`, serving both the React SPA (`dist/`) and Django ASGI/Channels (`/api/`, `/admin/`, `/ws/`) from a single origin via Daphne.
- **1 × Render Free Key Value (`teamflow-redis`)**: Valkey (Redis-compatible) instance configured with `type: keyvalue`, `plan: free`, `maxmemoryPolicy: allkeys-lru`, and internal-only `ipAllowList: []` for Django Channels WebSockets.
- **External TiDB Cloud Starter Database (`teamflow_db`)**: MySQL-compatible cluster on port `4000` with mandatory verified TLS (`DB_SSL_MODE=VERIFY_IDENTITY`, `DB_SSL_CA=/etc/ssl/certs/ca-certificates.crt`).
- **NO** paid Background Worker (`teamflow-celery-worker`).
- **NO** paid Celery Beat scheduler (`teamflow-celery-beat`).
- **NO** paid Persistent Disk.

## 2. How `TEAMFLOW_FREE_TIER=true` Works
`backend/config/runtime_mode.py` is read by `backend/config/settings/base.py`, `backend/config/settings/production.py`, and `backend/config/celery.py`:
- **Synchronous Celery Execution:** Forces `CELERY_TASK_ALWAYS_EAGER=True` and `CELERY_TASK_EAGER_PROPAGATES=False` so triggered tasks (such as sending emails via Resend) run directly in-process without a Celery worker and without crashing user HTTP requests on transient provider errors.
- **Safe Eager Retries:** `send_email_task`, `send_notification_email`, and `send_single_reminder` skip blocking `self.retry(countdown=...)` loops in eager mode and return a clean `"retryable_failed"` status.
- **Celery Beat Disabled:** Sets `CELERY_BEAT_ENABLED=False` and leaves `app.conf.beat_schedule = {}`.
- **Email Delivery:** Keeps **Resend API** as the sole active provider and strictly disables **Gmail SMTP fallback** (`EMAIL_FALLBACK_PROVIDER=""`).
- **Ephemeral Upload Guard:** Sets `STORAGE_IS_EPHEMERAL=True` and `ALLOW_EPHEMERAL_UPLOADS=False` (unless an external object storage bucket env var like `S3_BUCKET_NAME`, `AWS_STORAGE_BUCKET_NAME`, `R2_BUCKET_NAME`, or `OBJECT_STORAGE_BUCKET` is configured). Document and whiteboard asset uploads return HTTP `503` instead of silently losing permanent files on container restart.
- **Security Preserved:** Does **not** bypass `DEBUG=False`, `DJANGO_SECRET_KEY`, `ALLOWED_HOSTS`, `CORS_ALLOWED_ORIGINS`, `CSRF_TRUSTED_ORIGINS`, JWT auth, TiDB TLS verification, or `TEST_OTP_UNLIMITED_RESEND=False`.

## 3. Free-Tier Limitations (Temporary Trade-Offs)
| Capability | Zero-Cost Mode (`render.free.yaml`) | Paid Mode (`render.yaml`) |
| --- | --- | --- |
| **Web Service Uptime** | Spins down after inactivity; first request experiences a cold start. | Always on (`starter` plan). |
| **Key Value (Redis/Valkey)** | In-memory only (no disk persistence; cleared on restart/maintenance). | Managed persistence/higher memory. |
| **Background Tasks** | Synchronous inside web requests (`CELERY_TASK_ALWAYS_EAGER=true`); no automatic retry queue. | Dedicated `teamflow-celery-worker` with exponential backoff retries. |
| **Scheduled Tasks (Celery Beat)** | **Disabled** (`dispatch_due_event_reminders`, `dispatch_deadline_reminders`, `generate_recurring_tasks`, `evaluate_task_sla_and_reminders`, `retry_failed_webhooks`, `sync_connected_calendars` do not run automatically). | Dedicated `teamflow-celery-beat` instance. |
| **Email Fallback** | Resend API only; Gmail SMTP fallback disabled. | Resend primary + Gmail SMTP fallback. |
| **File & Whiteboard Uploads** | Permanent disk writes disabled (`503`) unless external S3/R2 storage is configured (or temporary testing opt-in `ALLOW_EPHEMERAL_UPLOADS=true`). | Configure persistent disk or S3-compatible storage. |

## 4. Database Migrations & Idempotent Demo Seeding
On every container boot, `backend/entrypoint.sh` runs:
1. `python manage.py migrate --noinput` (applies only unapplied migrations; safe on repeated restarts).
2. `python manage.py ensure_demo_accounts` (uses `get_or_create` inside `@transaction.atomic` for the isolated `teamflow-demo-workspace` org and Admin/Manager/Employee accounts — never duplicates rows or touches real user data).

## 5. Exact Manual Render Setup Steps (No Paid Services)
1. **Verify TiDB Cloud Starter:** Confirm `teamflow_db` exists, TLS is enabled, and you have your `DB_HOST`, `DB_USER`, and `DB_PASSWORD` ready. Allow Render egress IPs in TiDB Cloud network access settings.
2. **Create Free Key Value Service (if setting up manually):**
   - Render Dashboard → **New** → **Key Value**.
   - Name: `teamflow-redis` | Plan: **Free** | Maxmemory Policy: `allkeys-lru` | IP Allow List: leave empty (internal access only).
   - Copy its **Internal Connection String** (`redis://...` or `rediss://...`).
3. **Create Free Docker Web Service:**
   - Render Dashboard → **New** → **Web Service** → Connect your `TeamFlow` GitHub repository.
   - Name: `teamflow` | Runtime: **Docker** | Root Directory: `.` | Dockerfile Path: `./Dockerfile` | Plan: **Free**.
   - Health Check Path: `/api/health/ready/`.
4. **Set Environment Variables on `teamflow` (never commit secrets):**
   - `DJANGO_ENV=production`
   - `DJANGO_DEBUG=False`
   - `TEAMFLOW_FREE_TIER=true`
   - `CELERY_TASK_ALWAYS_EAGER=true`
   - `CELERY_BEAT_ENABLED=false`
   - `ALLOW_EPHEMERAL_UPLOADS=false`
   - `DEMO_ACCOUNT_ENABLED=true`
   - `DJANGO_SECRET_KEY=<generate 50+ char random secret>`
   - `DJANGO_ALLOWED_HOSTS=<your-service>.onrender.com`
   - `CORS_ALLOWED_ORIGINS=https://<your-service>.onrender.com`
   - `CSRF_TRUSTED_ORIGINS=https://<your-service>.onrender.com`
   - `TEAMFLOW_APP_BASE_URL=https://<your-service>.onrender.com`
   - `DB_NAME=teamflow_db`
   - `DB_PORT=4000`
   - `DB_HOST=<your-tidb-host>`
   - `DB_USER=<your-tidb-user>`
   - `DB_PASSWORD=<your-tidb-password>`
   - `DB_SSL_MODE=VERIFY_IDENTITY`
   - `DB_SSL_CA=/etc/ssl/certs/ca-certificates.crt`
   - `DB_CONN_MAX_AGE=60`
   - `DB_CONNECT_TIMEOUT=10`
   - `DB_READ_TIMEOUT=30`
   - `DB_WRITE_TIMEOUT=30`
   - `REDIS_URL=<internal Key Value connection string>`
   - `CELERY_BROKER_URL=<internal Key Value connection string>`
   - `CELERY_RESULT_BACKEND=<internal Key Value connection string>`
   - `EMAIL_PROVIDER=resend`
   - `EMAIL_FALLBACK_PROVIDER=` *(leave empty)*
   - `RESEND_API_KEY=<your-resend-api-key>`
   - `DEFAULT_FROM_EMAIL=<verified-sender-email>`
   - Optional: `GEMINI_API_KEY`, `INTEGRATION_ENCRYPTION_KEY`, `SENTRY_DSN`.
   - **Alternative:** Upload/use `render.free.yaml` as a Blueprint (note: Render auto-detects `render.yaml`, so select `render.free.yaml` explicitly or create manually above to avoid provisioning paid starter services).
5. **Post-Deploy Verification:**
   - Open `https://<your-service>.onrender.com/api/health/live/` → expect `200 OK`.
   - Open `https://<your-service>.onrender.com/api/health/ready/` → expect `200 OK` with `"free_tier": true`, `"celery": {"status": "ok", "mode": "eager", "beat_enabled": false}`, and `"storage": {"status": "ephemeral", "persistent_uploads_enabled": false}`.
   - In Render Shell (if available on your plan) or local venv pointing at TiDB:
     `DJANGO_ENV=production python manage.py check --deploy`
     `DJANGO_ENV=production python manage.py verify_database`
   - Verify `/login`, Demo Login (Admin/Manager/Employee), and WebSocket connections (`wss://<your-service>.onrender.com/ws/...`).

## 6. Switching Back to Paid Production
When ready for dedicated workers, Beat scheduling, and always-on uptime, deploy from the existing `render.yaml` Blueprint with `TEAMFLOW_FREE_TIER=false` (default) and `EMAIL_FALLBACK_PROVIDER=gmail`.
