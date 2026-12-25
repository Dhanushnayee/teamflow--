# TeamFlow — MySQL 8.0 Production Readiness Guide

TeamFlow uses **MySQL 8.0 (`utf8mb4`)** as its primary relational database. Do **not** migrate to PostgreSQL.

## 1. Character Set & SQL Mode
Create the production database with full Unicode support:
```sql
CREATE DATABASE teamflow_db
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;
```
Django configures `STRICT_TRANS_TABLES` via `OPTIONS.init_command` and connection health checks (`CONN_HEALTH_CHECKS=True`) with `CONN_MAX_AGE=60` seconds.

## 2. Recommended Production User (Least Privilege)
Never connect with `root` in staging or production:
```sql
CREATE USER 'teamflow_app'@'%' IDENTIFIED BY '<STRONG_UNIQUE_PASSWORD>';
GRANT SELECT, INSERT, UPDATE, DELETE, CREATE, ALTER, INDEX, REFERENCES, DROP
  ON teamflow_db.* TO 'teamflow_app'@'%';
FLUSH PRIVILEGES;
```
Remove `DROP` on steady-state runtime users if your deployment pipeline uses a separate migration account.

## 3. Existing Index & Query Audit Summary
- **Organizations, Teams, Projects, Tasks**: Composite indexes are defined on `(organization, status)`, `(organization, created_at)`, `(project, status)`, and foreign keys.
- **Notifications & Calendar**: Indexed on `(recipient, is_read, created_at)`, `(event, remind_at, is_sent)`, and unique deduplication keys.
- **Files, Search, Automation, Meetings, AI, Integrations**: Indexed on organization, owner, timestamps, and unique external provider keys.
- **N+1 Protection**: `backend/apps/*/views.py` applies 69 `select_related` / `prefetch_related` optimizations across list and detail endpoints.

Verify index usage on slow endpoints with:
```sql
EXPLAIN ANALYZE SELECT * FROM tasks_task WHERE organization_id = 1 AND status = 'in_progress';
```

## 4. Safe Migration Validation & Rollback
Always inspect pending migrations before applying:
```bash
cd backend
DJANGO_ENV=production python manage.py showmigrations
DJANGO_ENV=production python manage.py makemigrations --check --dry-run
DJANGO_ENV=production python manage.py migrate --plan
DJANGO_ENV=production python manage.py migrate --noinput
```
To roll back a specific app safely (only after taking a verified backup):
```bash
DJANGO_ENV=production python manage.py migrate <app_name> <previous_migration_number>
```

## 5. Automated Backups (`mysqldump`)
Take a consistent non-locking InnoDB backup before every deployment:
```bash
mysqldump \
  --single-transaction \
  --routines \
  --triggers \
  --set-gtid-purged=OFF \
  -h "$DB_HOST" -P "${DB_PORT:-3306}" -u "$DB_USER" -p \
  "$DB_NAME" | gzip > "teamflow_backup_$(date -u +%Y%m%dT%H%M%SZ).sql.gz"
```
Store backups in encrypted off-site object storage (e.g., S3/R2/GCS) with a retention policy and test restores regularly.

## 6. Database Restore Drill
```bash
# 1. Restore into a clean staging database first to verify integrity
gunzip -c teamflow_backup_YYYYMMDDTHHMMSSZ.sql.gz | \
  mysql -h "$STAGING_DB_HOST" -P "${STAGING_DB_PORT:-3306}" -u "$STAGING_DB_USER" -p "$STAGING_DB_NAME"

# 2. Verify row counts and Django check
DJANGO_ENV=staging python manage.py showmigrations
DJANGO_ENV=staging python manage.py check --deploy
```

## 7. Production Connection Sizing
- Use managed MySQL TLS (`ssl_mode=REQUIRED` or provider CA cert) when connecting over public networks.
- Keep `DB_CONN_MAX_AGE=60` and size `max_connections` >= `(web_workers + celery_workers) * 2 + headroom`.
- Never execute destructive SQL (`DROP TABLE`, `TRUNCATE`, mass `DELETE`) automatically inside CI/CD pipelines.
