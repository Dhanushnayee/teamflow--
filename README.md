# TeamFlow — Team Collaboration & Project Management Platform

TeamFlow is a full-stack Team Collaboration & Project Management Platform combining a **React (JavaScript) + Vite** frontend with a **Django + DRF + Channels + Daphne + Celery** backend, **TiDB Cloud Starter** (MySQL-compatible, mandatory TLS), and **Redis**.

In production on Render, **one Web Service** (`teamflow`, built from the root `Dockerfile`) serves both the compiled React SPA (`dist/`) and the Django API/Admin/WebSocket routes (`/api/`, `/admin/`, `/ws/`) from a single origin.

## 1. Technology Stack
- **Frontend:** React 19 (pure JavaScript in `src/` — no `.ts`/`.tsx` files), Vite, Tailwind CSS v4, React Router DOM, Axios, Lucide React, `@dnd-kit`, FullCalendar, Recharts
- **Backend:** Python 3.12, Django, Django REST Framework, Django Channels (Daphne ASGI), WhiteNoise, Celery + Celery Beat
- **Database:** **TiDB Cloud Starter** (MySQL-compatible, `teamflow_db`, port `4000`, `mysqlclient`, mandatory verified TLS) — local MySQL 8.0 supported for development
- **Cache / Broker:** Redis (Django Channels layer + Celery broker/result backend)
- **Email:** Resend (primary) with Gmail SMTP fallback via Celery async tasks
- **AI:** Google Gemini (server-side proxy only)
- **Preview Runtime:** Node.js + Express (`server.js` + `server/*`) mirrors API/WS contracts on port `3000` for instant local preview

## 2. Core Features
- Organizations, Teams, Projects, Milestones, Tasks & Kanban Board (`@dnd-kit`)
- Real-Time Chat (WebSockets via Django Channels / Redis), Calendar & Meetings (FullCalendar)
- Notifications & Activity Center, Global Search & Smart Filters, Analytics & Exportable Reports
- Task Automations & Workflows, Private Document Management, Meeting Intelligence
- Google Gemini AI Assistant and External Integrations & Webhooks (Google Workspace, GitHub, Slack, Microsoft Teams/OneDrive)
- Complete Authentication & 7-role RBAC (`super_admin`, `organization_owner`, `organization_admin`, `manager`/`project_manager`, `team_leader`, `employee`, `guest`)
- Short-lived HS256 JWT access tokens held in memory + rotated `HttpOnly` refresh cookies with reuse detection and CSRF origin/header verification
- **Always-enabled Demo Mode** (enabled by default in dev and production via `DEMO_ACCOUNT_ENABLED=true`): isolated `teamflow-demo-workspace` accounts for Admin, Manager, and Employee with idempotent seeding on startup (`ensure_demo_accounts`)

## 3. Repository Structure
```text
TeamFlow/
  Dockerfile                  # Multi-stage single-service build (React dist + Django/Daphne)
  render.yaml                 # Render Blueprint: teamflow web + celery worker/beat + redis
  package.json                # Frontend + Express preview dependencies & npm test suite
  src/                        # React SPA (100% JavaScript: components, context, data, pages, services, utils)
  server/                     # Express preview API/WS mirror (dev/preview only)
  backend/
    config/
      db_config.py            # TiDB Cloud Starter TLS & MySQL connection builder (pure stdlib)
      test_db_config.py       # Unit tests for DB/TLS configuration rules
      urls.py                 # API, Admin, WS, and SPA catch-all routing
      settings/               # base.py, development.py, testing.py, staging.py, production.py
    apps/
      accounts/               # Auth, JWT, OTP, sessions, RBAC, demo_service, ensure_demo_accounts
      health/                 # /api/health/* probes, spa_views.py, verify_database command
      ...                     # Domain apps (organizations, teams, projects, tasks, chat, calendar, etc.)
    entrypoint.sh             # Runs migrate --noinput & ensure_demo_accounts for web processes
    requirements.txt
  docs/
    ARCHITECTURE.md
    DATABASE_MYSQL.md
    DEPLOYMENT.md
    ENVIRONMENT_VARIABLES.md
    TESTING.md
```

## 4. Local Setup

### Express Preview Mode (Quick UI Preview)
```bash
npm install
npm run dev        # Vite + Express API mirror on http://localhost:3000
npm run build      # Builds production SPA into dist/
npm test           # Runs Node unit tests across src/utils/*.test.js and server/*.test.js
```

### Django Backend (Local MySQL or TiDB Cloud Starter)
```bash
cd backend
python -m venv venv
source venv/bin/activate
pip install -r requirements.txt
cp .env.example .env   # Fill DB_*, DJANGO_SECRET_KEY, JWT_SECRET_KEY (never commit .env)

# Verify DB connection, TLS cipher, tables, migrations & rolled-back CRUD probe
DJANGO_ENV=development python manage.py verify_database

# Apply migrations & ensure isolated demo accounts
DJANGO_ENV=development python manage.py migrate --noinput
DJANGO_ENV=development python manage.py ensure_demo_accounts

# Run ASGI server (HTTP + WebSockets)
daphne -b 0.0.0.0 -p 8000 config.asgi:application

# Celery worker & beat (separate terminals)
celery -A config worker -l info
celery -A config beat -l info
```

## 5. Health & Readiness Endpoints
- `GET /api/health/` — Basic health check
- `GET /api/health/live/` — Fast liveness probe (container/Docker healthcheck)
- `GET /api/health/ready/` — Dependency readiness probe (DB `SELECT 1`, Redis `PING`, Celery status; returns `503` when degraded)

## 6. Documentation
- [Architecture Overview](docs/ARCHITECTURE.md)
- [TiDB Cloud Starter & MySQL Guide](docs/DATABASE_MYSQL.md)
- [Render Deployment Guide](docs/DEPLOYMENT.md)
- [Environment Variables Reference](docs/ENVIRONMENT_VARIABLES.md)
- [Testing & Verification Guide](docs/TESTING.md)
