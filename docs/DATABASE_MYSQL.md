# TeamFlow — TiDB Cloud Starter & MySQL Database Guide

TeamFlow uses **TiDB Cloud Starter** (MySQL-compatible, database `teamflow_db`, port `4000`, `mysqlclient` driver, mandatory verified TLS) in production, and continues to support local **MySQL 8.0 (`utf8mb4`)** for development.

## 1. Configuration Module (`backend/config/db_config.py`)
`backend/config/settings/base.py` builds `DATABASES["default"]` via `build_mysql_database_config(os.environ)`:
- Reads `DB_NAME`, `DB_USER`, `DB_PASSWORD`, `DB_HOST`, `DB_PORT` strictly from environment variables (never hardcoded).
- Enforces `utf8mb4` charset and `init_command: SET sql_mode='STRICT_TRANS_TABLES'`.
- Persistent connections: `CONN_MAX_AGE=60` (configurable via `DB_CONN_MAX_AGE`) with `CONN_HEALTH_CHECKS=True`.
- Timeouts: `connect_timeout=10`, `read_timeout=30`, `write_timeout=30` (configurable via `DB_CONNECT_TIMEOUT`, `DB_READ_TIMEOUT`, `DB_WRITE_TIMEOUT`).
- **Automatic Mandatory TLS for TiDB Cloud:**
  - Automatically activates verified TLS (`OPTIONS["ssl"] = {"ca": <path>}`) whenever `DB_HOST` ends with `.tidbcloud.com` or `DB_PORT == 4000`.
  - Rejects `DB_SSL_MODE=DISABLED` / `DB_SSL_ENABLE=false` on TiDB Cloud hosts with a configuration error.
  - Resolves CA certificates in order: explicit `DB_SSL_CA` → system CA bundle (`/etc/ssl/certs/ca-certificates.crt`) → `certifi.where()`.
  - Uses `{"ca": ...}` format so it works reliably on both `libmysqlclient` and Debian MariaDB Connector/C.
- **Local MySQL:** Works without TLS by default when `DB_HOST` is `localhost`/`127.0.0.1` and `DB_PORT` is `3306`.

## 2. Database Creation
```sql
CREATE DATABASE IF NOT EXISTS teamflow_db
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;
```

## 3. Environment Variables (No Secrets in Git)
```env
# TiDB Cloud Starter (Production / Render)
DB_HOST=gateway01.ap-southeast-1.prod.aws.tidbcloud.com
DB_PORT=4000
DB_NAME=teamflow_db
DB_USER=<your-tidb-cloud-user>
DB_PASSWORD=<your-tidb-cloud-password>
DB_SSL_MODE=VERIFY_IDENTITY
DB_SSL_CA=/etc/ssl/certs/ca-certificates.crt
DB_CONN_MAX_AGE=60
DB_CONNECT_TIMEOUT=10
DB_READ_TIMEOUT=30
DB_WRITE_TIMEOUT=30
```
In `backend/config/settings/production.py`, missing or `localhost`/`127.0.0.1` values for `DB_HOST` raise `ImproperlyConfigured` so production never silently falls back to a local database.

## 4. Verification & Safe Migrations
Use the built-in management command `verify_database` (located in `backend/apps/health/management/commands/verify_database.py`):
```bash
cd backend
DJANGO_ENV=production python manage.py verify_database
```
It checks:
1. Live database connectivity and server version.
2. Active TLS cipher (`SHOW STATUS LIKE 'Ssl_cipher'`).
3. Unapplied Django migrations.
4. Presence of all concrete Django model tables.
5. A rolled-back CRUD + transaction probe.

Run migrations safely:
```bash
DJANGO_ENV=production python manage.py showmigrations
DJANGO_ENV=production python manage.py migrate --plan
DJANGO_ENV=production python manage.py migrate --noinput
DJANGO_ENV=production python manage.py ensure_demo_accounts
```
On container boot, `backend/entrypoint.sh` automatically runs `migrate --noinput` and idempotent `ensure_demo_accounts` for web processes (`daphne`, `runserver`, `uvicorn`, `gunicorn`), and skips them for Celery worker/beat containers unless `RUN_DB_INIT=true`.

## 5. Static TiDB Compatibility Audit Findings
An audit across all 20 existing migrations and models found:
- **No incompatible SQL patterns:** Zero `RunSQL` migrations, `FULLTEXT`, `SPATIAL`, `SET_DEFAULT`, `deferrable`, `skip_locked`/`nowait`, unique `TextField`/`JSONField`, or `CharField(max_length > 768)`. The only raw SQL is `SELECT 1` in `apps/health/views.py`.
- **4 Conditional `UniqueConstraint`s (`condition=...`):** MySQL and TiDB do not enforce partial unique indexes; Django emits `models.W036` and skips creating them at the DB level. Application logic must continue enforcing uniqueness for:
  - `Notification` (`tf_notif_unique_dedup_per_recipient`)
  - `EmailDelivery` (`tf_email_unique_idempotency_key`)
  - `Conversation` (`tf_unique_direct_conv_per_org`)
  - `ConversationParticipant` (`tf_unique_active_conv_participant`)
- **41 Descending Indexes:** Uses MySQL 8.0-compatible syntax (`-created_at`, etc.). Verify index creation on TiDB Cloud Starter during the first live `migrate --noinput`.
- **10 `select_for_update()` Calls:** Compatible with TiDB's default pessimistic transaction mode (none use `skip_locked` or `nowait`). Monitor `get_or_create()` inside `select_for_update()` in `apps/notifications/tasks.py` under concurrent load.
- **SQL Mode:** `STRICT_TRANS_TABLES` is supported by TiDB Cloud Starter.

## 6. Backups & Operations
- Export logical snapshots before major migrations using `mysqldump --single-transaction --set-gtid-purged=OFF` (or TiDB Cloud automated/on-demand backups in the TiDB Cloud Console).
- Size connection pools carefully across web + Celery workers to stay well within TiDB Cloud Starter connection limits.
- Never commit database passwords or run destructive SQL automatically during CI/CD.
