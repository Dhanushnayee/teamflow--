# TeamFlow — Testing & Verification Guide

## 1. Frontend & Express Preview Checks (Runs Without Python/MySQL)
```bash
npm test         # Runs Node unit tests (src/utils/*.test.js and server/*.test.js)
npm run lint     # Runs TypeScript check (tsc --noEmit) across config/tooling
npm run build    # Compiles production React SPA into dist/
```
Verify `src/` contains pure JavaScript only:
```bash
find src/ -name "*.ts" -o -name "*.tsx"
```

## 2. Pure-Stdlib Python Unit Tests (No Django Required)
These validate TiDB TLS rules, safe SPA path resolution, Python syntax, and entrypoint shell syntax:
```bash
PYTHONPATH=backend/config python3 -m unittest -v test_db_config
PYTHONPATH=backend python3 -m unittest -v apps.health.test_spa_views
python3 -m compileall -q backend/
sh -n backend/entrypoint.sh
```

## 3. Full Django Test Suite & System Checks (Requires Python Venv or Docker)
Run inside an environment with `backend/requirements.txt` installed:
```bash
cd backend
DJANGO_ENV=testing python manage.py check
DJANGO_ENV=production python manage.py check --deploy
DJANGO_ENV=testing python manage.py makemigrations --check --dry-run
DJANGO_ENV=testing python manage.py test --noinput
```
Targeted suites:
```bash
DJANGO_ENV=testing python manage.py test apps.accounts
DJANGO_ENV=testing python manage.py test apps.notifications
```

## 4. Live TiDB Cloud Starter Verification
Once `DB_HOST`, `DB_PORT=4000`, `DB_NAME=teamflow_db`, `DB_USER`, and `DB_PASSWORD` are configured in your environment:
```bash
cd backend
DJANGO_ENV=production python manage.py verify_database
DJANGO_ENV=production python manage.py migrate --plan
DJANGO_ENV=production python manage.py migrate --noinput
DJANGO_ENV=production python manage.py ensure_demo_accounts
DJANGO_ENV=production python manage.py ensure_demo_accounts  # Confirm idempotency (no duplicates)
```

## 5. Docker Build Verification
```bash
docker build -t teamflow:prod .
```

## 6. Runtime Smoke Checklist (Staging / Production)
- [ ] `GET /api/health/live/` returns `200 OK`
- [ ] `GET /api/health/ready/` returns `200 OK` (database & Redis healthy)
- [ ] Unknown `/api/does-not-exist/` returns JSON `404` (not HTML)
- [ ] `/login` loads cleanly without a false "Your session has expired" banner
- [ ] Demo Login works for Admin, Manager, and Employee with proper role sidebars/permissions
- [ ] Employee `/workspace` hides `New task` / `New project` actions
- [ ] Page reload preserves authenticated session; Sign out clears session cleanly
- [ ] Real-time WebSocket updates connect over `wss://<host>/ws/...`
- [ ] Celery worker sends transactional email via Resend (or falls back to Gmail SMTP on simulated failure)
