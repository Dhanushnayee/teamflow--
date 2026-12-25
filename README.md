# TeamFlow — Team Collaboration & Project Management Platform

TeamFlow is a full-stack Team Collaboration & Project Management Platform built incrementally across **all 20 development phases (Phases 1–20 complete)**.

## 1. Completed Phases Overview (1–20)
- **Phases 1–3:** Foundation, Dashboard, Permanent Sidebar & Navigation Shell
- **Phases 4–7:** Organizations, Teams, Projects & Milestones, Tasks & Kanban Board (`@dnd-kit`)
- **Phases 8–10:** Real-Time Chat (WebSockets/Redis), Calendar & Meetings (FullCalendar/Celery), Notifications & Activity Center
- **Phases 11–13:** Analytics & Exportable Reports, Global Search & Smart Filters, Profile/Preferences/Theme/Branding
- **Phases 14–16:** Task Automations & Workflows, Private Document Management, Meeting Intelligence (Agendas, Minutes, Decisions, Action Items)
- **Phases 17–18:** Google Gemini AI Assistant (server-side proxy), Advanced External Integrations & Webhooks (Google Calendar, Gmail, Slack, Teams, GitHub, Drive, OneDrive)
- **Phase 19:** Production Readiness, Multi-Environment Settings, Security Hardening, Health/Readiness Probes, Frontend Lazy-Loading & Error Boundaries, Docker, GitHub Actions CI/CD, Render Blueprint & MySQL Readiness
- **Phase 20:** Complete Authentication & Authorization System (JWT access tokens in memory, rotated `HttpOnly` refresh cookies with reuse detection, CSRF protection, 7-role RBAC, Login/Signup/Verify Email/Forgot & Reset Password/401/403 pages, Active Session & Security Management, Audit Logs, Demo Mode)

## 2. Technology Stack
- **Frontend:** React 19 (JavaScript only, no TypeScript), Vite 8, Tailwind CSS v4, React Router DOM v7, Axios, Lucide React, `@dnd-kit`, FullCalendar v6, Recharts
- **Backend (Primary):** Python 3.12, Django 5, Django REST Framework, Django Channels (Daphne ASGI), Celery + Celery Beat, Redis 7
- **Database:** **MySQL 8.0 (`utf8mb4`)** — do not migrate to PostgreSQL
- **Preview Runtime Mirror:** Node.js + Express + `ws` (`server.js` + `server/*`) serving the SPA and mirroring all `/api/*` and WebSocket contracts on port `3000`

## 3. Authentication & Authorization Architecture (Phase 20)
- **Token Strategy:** Short-lived HS256 JWT access tokens (`15 min` default) held **strictly in memory** (never stored in `localStorage` or `sessionStorage`). Refresh tokens are stored in rotated `HttpOnly` cookies (`SameSite=None; Secure; Partitioned` over HTTPS, `Lax` on local HTTP) with family-level reuse detection.
- **CSRF Protection:** Cookie-mutating auth routes (`/api/auth/refresh/`, `/api/auth/logout/`) verify the `X-Requested-With: TeamFlow-App` header or an allowlisted `Origin`.
- **Account Security:** Salted `scrypt` password hashing (Express mirror) / Django password hashers (Django backend), progressive login lockout (5 failed attempts -> 15 min), SHA-256 hashed single-use email verification tokens (24h) and password reset tokens (1h), anti-enumeration responses on forgot-password/resend-verification, password change, session revocation, logout from all devices, audit logs, and account deactivation/deletion.
- **Self-Registration:** Always assigns the non-privileged `employee` role (never grants admin privileges).
- **7-Role RBAC Hierarchy:**
  `super_admin` (70) > `organization_owner` (60) > `organization_admin` (50) > `manager` / `project_manager` (40) > `team_leader` (30) > `employee` (20) > `guest` (10).
  Role updates strictly prevent privilege escalation and reuse the existing `OrganizationMembership` model.
- **Auth Pages:** `/login`, `/signup`, `/verify-email`, `/forgot-password`, `/reset-password`, `/unauthorized`, `/forbidden`. All workspace routes are guarded by `<ProtectedRoute>`, and admin routes (`/integrations*`, `/tasks/workflows`, `/tasks/automations`) enforce `minRole="organization_admin"`.
- **Demo Accounts (`DEMO_MODE`):** Disabled automatically in production unless `DEMO_MODE=true`. When enabled in dev/preview, three seeded demo personas (`Demo Admin`, `Demo Manager`, `Demo Employee`) are available via the dedicated `/api/auth/demo-login/` endpoint with **no hardcoded passwords**.

## 4. Folder Structure
```text
TeamFlow/
  src/
    components/auth/          # AuthLayout, PasswordInput, PasswordStrengthMeter, ProtectedRoute, RoleGate, SessionSecurityPanel
    context/AuthContext.jsx   # Session bootstrap, login/demoLogin/register/logout, RBAC helpers
    pages/auth/               # Login, Signup, VerifyEmail, ForgotPassword, ResetPassword, Unauthorized, Forbidden
    services/authService.js   # In-memory Bearer token + single-flight 401 refresh interceptor
    utils/authHelpers.js      # RBAC matrix, validators, password strength, safe redirect check
  server/
    authStore.js              # Express mirror auth engine (scrypt, JWT, rotation, lockout, RBAC, audit)
    authRouter.js             # /api/auth/* routes with HttpOnly refresh cookies & CSRF verification
    productionMiddleware.js   # Security headers, redacted JSON logging, rate limits, safe error handler
  backend/
    config/settings/          # base.py, development.py, testing.py, staging.py, production.py
    apps/accounts/            # Django accounts app (models, jwt_service, permissions, serializers, views, tests)
    apps/                     # 17 domain apps (accounts, health, organizations, teams, projects, tasks, ...)
```

## 5. Local Setup

### Express Preview Server (Runs Out of the Box)
```bash
npm install
npm run dev        # Starts Vite + Express API mirror on http://localhost:3000
npm run build      # Builds production SPA into dist/
npm start          # Runs production Express server serving dist/
```

### Django + MySQL 8.0 + Redis + Celery (Local Backend)
1. Create the MySQL database:
   ```sql
   CREATE DATABASE teamflow_db CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
   ```
2. Configure backend environment:
   ```bash
   cd backend
   python -m venv venv
   source venv/bin/activate
   pip install -r requirements.txt
   cp .env.example .env   # Fill DB_PASSWORD, DJANGO_SECRET_KEY, JWT_SECRET_KEY
   ```
3. Migrate & run:
   ```bash
   DJANGO_ENV=development python manage.py migrate
   DJANGO_ENV=development python manage.py runserver 8000
   # Or full ASGI WebSocket server:
   daphne -b 0.0.0.0 -p 8000 config.asgi:application
   # Celery worker & scheduler (separate terminals):
   celery -A config worker -l info
   celery -A config beat -l info
   ```

## 6. Key Auth Environment Variables
See `.env.example` and `backend/.env.example` for the full list (no real secrets committed):
- `JWT_SECRET_KEY` — Server-side signing secret for HS256 JWTs (required in production)
- `JWT_ACCESS_TTL_SECONDS` / `JWT_ACCESS_TTL_MINUTES` — Access token lifetime (default `15m`)
- `JWT_REFRESH_TTL_DAYS` — Refresh cookie lifetime (default `7d`; remember-me `30d`)
- `AUTH_REQUIRE_EMAIL_VERIFICATION` — Require verified email before workspace access (`True` in production)
- `AUTH_RATE_LIMIT_MAX` / `API_THROTTLE_AUTH` — Auth endpoint rate limit (`30/minute`)
- `DEMO_MODE` — Enable seeded demo sign-in (`false` in production unless explicitly set to `true`)

## 7. Automated Testing & Checks
```bash
# Frontend + Express mirror tests, lint, and production build
npm test
npm run lint
npm run build

# Django backend checks & tests (requires MySQL/Redis environment)
cd backend
python -m compileall -q apps config manage.py
DJANGO_ENV=testing python manage.py check
DJANGO_ENV=testing python manage.py makemigrations --check --dry-run
DJANGO_ENV=testing python manage.py test --noinput
```

## 8. Health & Readiness Endpoints
- `GET /api/health/` — Legacy health check (`{"status": "success", "message": "TeamFlow API is running"}`)
- `GET /api/health/live/` — Lightweight liveness probe
- `GET /api/health/ready/` — Dependency readiness probe (MySQL, Redis, Celery status; returns `503` if degraded)

## 9. Deployment & Operations
- **Docker Compose:** `docker compose up --build -d` starts MySQL 8.0, Redis 7, Django/Daphne, Celery Worker/Beat, and Nginx.
- **GitHub Actions (`.github/workflows/ci.yml`):** Frontend lint/tests/build, Django checks/migrations/tests against MySQL 8.0 + Redis, dependency audits, and Docker validation.
- **Render (`render.yaml` & `docs/DEPLOYMENT.md`):** Frontend Static Site, Django/Daphne Docker Web Service, Celery workers, managed Redis, and **external managed MySQL 8.0**.
- **MySQL Backups & Restore:** See `docs/DATABASE_MYSQL.md`.

## 10. Security Safeguards & Known Advisories
- Multi-environment Django settings enforce `DEBUG=False`, 50+ char `SECRET_KEY`, explicit `ALLOWED_HOSTS`/CORS/CSRF origins, HSTS, HTTPS redirect, secure/HttpOnly cookies, proxy SSL headers, `IsAuthenticated` default DRF permissions, and disabled dev identity headers in `staging`/`production`.
- Tokens, passwords, and stack traces are redacted from logs and masked from production error responses.
- Two transitive dependency advisories exist inside `exceljs` (`unzipper@0.10.14` and `uuid@8.3.2`); TeamFlow only uses `exceljs` to generate/export spreadsheets rather than extracting untrusted zip archives.
