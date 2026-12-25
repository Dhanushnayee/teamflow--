#!/bin/sh
set -e

case "$*" in
  *daphne*|*runserver*|*uvicorn*|*gunicorn*)
    RUN_INIT="${RUN_DB_INIT:-true}"
    ;;
  *)
    RUN_INIT="${RUN_DB_INIT:-false}"
    ;;
esac

if [ "$RUN_INIT" = "true" ]; then
  echo "[teamflow-entrypoint] Applying database migrations..."
  python manage.py migrate --noinput

  echo "[teamflow-entrypoint] Ensuring isolated demo workspace accounts and sample data..."
  python manage.py ensure_demo_accounts
fi

echo "[teamflow-entrypoint] Executing: $*"
exec "$@"
