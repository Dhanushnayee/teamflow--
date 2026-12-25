export const PHASE_METADATA = {
  title: 'TeamFlow',
  phaseLabel: 'Phase 1 · Project Setup & Foundation',
  nextCommand: 'START PHASE 2 – PERMANENT SIDEBAR',
  endpoint: '/api/health/',
};

export const STACK_SUMMARY = [
  {
    layer: 'Frontend',
    details: 'React 19 · JavaScript (JSX) · Vite · Tailwind CSS · React Router DOM · Axios · Lucide React',
  },
  {
    layer: 'Backend',
    details: 'Python 3.11+ · Django 5 · Django REST Framework · django-cors-headers · mysqlclient',
  },
  {
    layer: 'Database',
    details: 'MySQL · teamflow_db · Environment-driven credentials (localhost:3306)',
  },
  {
    layer: 'Roadmap',
    details: 'Phase 2 Sidebar · Later phases: JWT Auth, Django Channels, WebSockets, Redis, Celery',
  },
];

export const PROJECT_STRUCTURE = [
  { path: 'src/assets/', category: 'frontend', layer: 'Frontend', role: 'Brand marks and static visual assets' },
  { path: 'src/components/', category: 'frontend', layer: 'Frontend', role: 'Reusable UI sections and interactive controls' },
  { path: 'src/layouts/', category: 'frontend', layer: 'Frontend', role: 'Application shell layouts (foundation now, sidebar in Phase 2)' },
  { path: 'src/pages/', category: 'frontend', layer: 'Frontend', role: 'Route-level page views (Foundation and Not Found)' },
  { path: 'src/routes/', category: 'frontend', layer: 'Frontend', role: 'Central React Router DOM route definitions' },
  { path: 'src/services/api.js', category: 'frontend', layer: 'Frontend', role: 'Configured Axios client communicating with /api/health/' },
  { path: 'src/hooks/useHealthCheck.js', category: 'frontend', layer: 'Frontend', role: 'Live health-check state hook with cleanup and retry' },
  { path: 'src/utils/', category: 'frontend', layer: 'Frontend', role: 'Pure JavaScript helpers, data definitions, and unit tests' },
  { path: 'src/App.jsx', category: 'frontend', layer: 'Frontend', role: 'Root application component mounting BrowserRouter' },
  { path: 'src/main.jsx', category: 'frontend', layer: 'Frontend', role: 'Vite JavaScript entry point mounting React root' },
  { path: 'backend/config/settings.py', category: 'backend', layer: 'Backend', role: 'Django settings with MySQL teamflow_db, DRF, and CORS' },
  { path: 'backend/config/urls.py', category: 'backend', layer: 'Backend', role: 'Root URL routing exposing /api/health/ and /admin/' },
  { path: 'backend/config/asgi.py', category: 'backend', layer: 'Backend', role: 'ASGI entrypoint ready for Django Channels' },
  { path: 'backend/apps/health/views.py', category: 'backend', layer: 'Backend', role: 'DRF health_check endpoint returning expected JSON' },
  { path: 'backend/apps/health/tests.py', category: 'backend', layer: 'Backend', role: 'Django APIClient test verifying /api/health/' },
  { path: 'backend/manage.py', category: 'backend', layer: 'Backend', role: 'Django administrative command-line utility' },
  { path: 'backend/requirements.txt', category: 'backend', layer: 'Backend', role: 'Pinned Django, DRF, CORS, mysqlclient, and dotenv packages' },
  { path: 'server.js', category: 'config', layer: 'Config', role: 'Express preview server exposing /api/health/ alongside Vite' },
  { path: '.env.example', category: 'config', layer: 'Config', role: 'Environment variable placeholders without secrets' },
  { path: 'backend/.env.example', category: 'config', layer: 'Config', role: 'Django and MySQL environment variable template' },
  { path: '.gitignore', category: 'config', layer: 'Config', role: 'Excludes node_modules, venv, .env files, and build outputs' },
  { path: 'README.md', category: 'config', layer: 'Config', role: 'Setup guide, MySQL instructions, and run commands' },
];

export const SETUP_STEPS = [
  {
    id: 'mysql',
    title: '01. Create MySQL database',
    note: 'Run inside your local MySQL shell before running Django migrations.',
    command: 'CREATE DATABASE teamflow_db CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;',
  },
  {
    id: 'backend-env',
    title: '02. Set up Python environment & install backend packages',
    note: 'Create a virtual environment inside backend/ and install Django, DRF, CORS, and mysqlclient.',
    command: 'cd backend && python -m venv venv && source venv/bin/activate && pip install -r requirements.txt',
  },
  {
    id: 'backend-run',
    title: '03. Configure backend/.env, migrate, and start Django',
    note: 'Copy backend/.env.example to backend/.env with your local MySQL password first.',
    command: 'cp .env.example .env && python manage.py migrate && python manage.py runserver 8000',
  },
  {
    id: 'frontend-run',
    title: '04. Start the React + Vite frontend',
    note: 'Runs the React JavaScript frontend and live /api/health/ preview endpoint on port 3000.',
    command: 'npm install && npm run dev',
  },
];

export const MYSQL_SETTINGS_ROWS = [
  { key: 'ENGINE', value: 'django.db.backends.mysql' },
  { key: 'NAME', value: 'teamflow_db (DB_NAME)' },
  { key: 'USER', value: 'root (DB_USER)' },
  { key: 'PASSWORD', value: 'Loaded from .env (DB_PASSWORD)' },
  { key: 'HOST', value: 'localhost (DB_HOST)' },
  { key: 'PORT', value: '3306 (DB_PORT)' },
];
