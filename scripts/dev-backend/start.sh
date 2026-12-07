#!/usr/bin/env bash
# Start PostgreSQL (if down) and the API (uvicorn, plain HTTP, 127.0.0.1:$API_PORT). Idempotent.
set -euo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
. "$HERE/lib.sh"
[ -f "$PGDATA_DIR/PG_VERSION" ] || { echo "run setup.sh first" >&2; exit 1; }

if ! as_pg "$PG_BIN/pg_isready" -q -h 127.0.0.1 -p "$PG_PORT"; then
  as_pg "$PG_BIN/pg_ctl" -D "$PGDATA_DIR" -l "$LOG_DIR/postgres.log" -w -t 60 start >/dev/null
  echo "postgres started"
fi

PIDFILE="$DEV_ROOT/api.pid"
if [ -f "$PIDFILE" ] && kill -0 "$(cat "$PIDFILE")" 2>/dev/null; then
  echo "api already running (pid $(cat "$PIDFILE"))"
else
  load_env
  # Only the two DSNs the API reads in the default (bound) tenant mode, plus the key shares. Drop the rest from its env.
  unset CLINICAL_DSN CLINICAL_BOOTSTRAP_DSN CLINICAL_WORKER_DSN CLINICAL_FIRST_ADMIN_PASSWORD \
        CLINICAL_APP_PASSWORD CLINICAL_RETENTION_PASSWORD CLINICAL_WEB_PASSWORD CLINICAL_WORKER_PASSWORD CLINICAL_AUTH_PASSWORD
  # DEV-ONLY settings (see README): origin allow-list for the Vite dev server, OpenAPI docs on, no readyz cache.
  export CLINICAL_ALLOWED_ORIGINS="${CLINICAL_ALLOWED_ORIGINS:-http://localhost:5173,http://127.0.0.1:5173,http://localhost:3000,http://127.0.0.1:3000}"
  export CLINICAL_ENABLE_DOCS="${CLINICAL_ENABLE_DOCS:-1}"
  export CLINICAL_LOGIN_MAX_ATTEMPTS_PER_WINDOW="${CLINICAL_LOGIN_MAX_ATTEMPTS_PER_WINDOW:-1000}"
  cd "$GEPER_SRC"
  nohup "$VENV/bin/python" -m uvicorn clinical.app:app --host "$API_HOST" --port "$API_PORT" --workers 1 \
        --no-server-header >"$LOG_DIR/api.log" 2>&1 &
  echo $! > "$PIDFILE"
  echo "api started (pid $(cat "$PIDFILE"))"
fi

for _ in $(seq 1 60); do
  if curl -fsS "http://$API_HOST:$API_PORT/readyz" >/dev/null 2>&1; then
    echo "ready: http://$API_HOST:$API_PORT  (docs: /docs)"; exit 0
  fi
  sleep 0.5
done
echo "API did not become ready; see $LOG_DIR/api.log" >&2
tail -20 "$LOG_DIR/api.log" >&2 || true
exit 1
