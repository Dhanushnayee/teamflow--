# syntax=docker/dockerfile:1
# TeamFlow — Single Render Web Service Dockerfile
# Builds React + Vite frontend (dist/) and serves both frontend SPA and Django ASGI backend
# (/api/, /admin/, /ws/) from one Daphne process with TiDB Cloud Starter as external database.

# Stage 1: Build React + Vite frontend (same-origin API/WS by default)
# Use node:22-bookworm-slim (glibc) instead of alpine (musl) so npm ci matches
# package-lock.json native optional bindings (rolldown, @tailwindcss/oxide, lightningcss)
# and Stages 2-3 (python:3.12-slim, also Debian bookworm glibc).
FROM node:22-bookworm-slim AS frontend-builder

WORKDIR /frontend

COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

COPY index.html vite.config.ts tsconfig.json ./
COPY src ./src

ARG VITE_API_BASE_URL=/api
ARG VITE_WS_BASE_URL=
ENV VITE_API_BASE_URL=$VITE_API_BASE_URL \
    VITE_WS_BASE_URL=$VITE_WS_BASE_URL

RUN npm run build

# Stage 2: Build Python dependencies (mysqlclient, cryptography, etc.)
FROM python:3.12-slim AS python-builder

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1

WORKDIR /build

RUN apt-get update && apt-get install -y --no-install-recommends \
    build-essential \
    default-libmysqlclient-dev \
    pkg-config \
    && rm -rf /var/lib/apt/lists/*

COPY backend/requirements.txt .
RUN pip install --no-cache-dir --prefix=/install -r requirements.txt

# Stage 3: Minimal production runtime serving React SPA + Django ASGI + Channels
FROM python:3.12-slim AS runtime

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    DJANGO_SETTINGS_MODULE=config.settings \
    FRONTEND_DIST_DIR=/app/frontend_dist \
    PORT=8000

RUN apt-get update && apt-get install -y --no-install-recommends \
    ca-certificates \
    default-libmysqlclient-dev \
    curl \
    && rm -rf /var/lib/apt/lists/*

RUN addgroup --system teamflow && adduser --system --ingroup teamflow teamflow

WORKDIR /app

COPY --from=python-builder /install /usr/local
COPY --chown=teamflow:teamflow backend/ .
COPY --from=frontend-builder --chown=teamflow:teamflow /frontend/dist /app/frontend_dist

RUN chmod +x /app/entrypoint.sh \
    && mkdir -p /app/staticfiles /app/private_media \
    && DJANGO_ENV=development DJANGO_DEBUG=False python manage.py collectstatic --noinput --clear \
    && chown -R teamflow:teamflow /app/staticfiles /app/private_media

USER teamflow

EXPOSE 8000

HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \
  CMD curl -fsS "http://127.0.0.1:${PORT:-8000}/api/health/live/" || exit 1

ENTRYPOINT ["/app/entrypoint.sh"]
CMD ["sh", "-c", "daphne -b 0.0.0.0 -p ${PORT:-8000} config.asgi:application"]
