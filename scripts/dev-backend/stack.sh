#!/usr/bin/env bash
# A disposable GEPER backend for development and testing: PostgreSQL held in memory plus the real clinical.app.
# It uses its own containers, network and port (8765). It never touches any other container or volume.
#
#   ./stack.sh up       build, start an EMPTY database, seed synthetic data, start the API
#   ./stack.sh api [n]  restart only the API (clears the in-memory login throttle); n = login attempts per minute
#   ./stack.sh down     remove the containers and network this script created
#
# GEPER_DEV_NAME, GEPER_DEV_API_PORT and GEPER_DEV_STATE start a SECOND stack beside the first, leaving the first as it is.
# GEPER_BACKEND_DIR points at a checkout of kislay-prasad/GEPER (default: ../GEPER beside this repository).
set -euo pipefail
export MSYS_NO_PATHCONV=1

HERE="$(cd "$(dirname "$0")" && pwd)"
REPO="$(cd "$HERE/../.." && pwd)"
BACKEND="$(cd "${GEPER_BACKEND_DIR:-$REPO/../GEPER}" && pwd)"
NAME="${GEPER_DEV_NAME:-geper-patient-dev}"
NET="$NAME"
DB="$NAME-db"
API="$NAME-api"
IMAGE="$NAME"
STATE="$REPO/${GEPER_DEV_STATE:-.dev-stack}"
PORT="${GEPER_DEV_API_PORT:-8765}"
# Throw-away values for a database that lives in memory and is reachable only on the private network above.
PG_PASSWORD=disposable_dev_only
ROLE_PASSWORD=disposable_dev_only_role

# Docker on Windows wants a Windows path for mounts and build contexts.
hostpath() { if command -v cygpath >/dev/null; then cygpath -m "$1"; else printf '%s' "$1"; fi; }

start_api() {
  docker rm -f "$API" >/dev/null 2>&1 || true
  docker run -d --name "$API" --network "$NET" -p "127.0.0.1:$PORT:8000" \
    -v "$(hostpath "$BACKEND"):/src:ro" -e PYTHONPATH=/src -e PYTHONDONTWRITEBYTECODE=1 \
    -v "$(hostpath "$HERE"):/devbackend:ro" -v "$(hostpath "$STATE"):/state:ro" -e GEPER_DEV_SEED=disposable \
    -e CLINICAL_WEB_DSN="postgresql://clinical_web:$ROLE_PASSWORD@db:5432/clinical" \
    -e CLINICAL_AUTH_DSN="postgresql://clinical_auth:$ROLE_PASSWORD@db:5432/clinical" \
    -e CLINICAL_LOGIN_MAX_ATTEMPTS_PER_WINDOW="${1:-500}"     -e CLINICAL_DEPLOYMENT_ENVIRONMENT=development -e CLINICAL_PATIENT_REPORT_ALLOW_SYNTHETIC_DATA=1 \
    "$IMAGE" python /devbackend/api.py >/dev/null
  for _ in $(seq 1 60); do
    curl -fsS -o /dev/null "http://127.0.0.1:$PORT/healthz" 2>/dev/null && { echo "API ready on http://127.0.0.1:$PORT"; return; }
    sleep 1
  done
  docker logs --tail 40 "$API"; return 1
}

down() {
  docker rm -f "$API" "$DB" >/dev/null 2>&1 || true
  docker network rm "$NET" >/dev/null 2>&1 || true
}

case "${1:-}" in
  up)
    down
    docker build -q -t "$IMAGE" -f "$(hostpath "$HERE/Dockerfile")" "$(hostpath "$BACKEND/clinical")" >/dev/null
    docker network create "$NET" >/dev/null
    docker run -d --name "$DB" --network "$NET" --network-alias db --tmpfs /var/lib/postgresql/data \
      -e POSTGRES_PASSWORD="$PG_PASSWORD" -e POSTGRES_DB=clinical postgres:16 >/dev/null
    for _ in $(seq 1 60); do docker exec "$DB" pg_isready -h 127.0.0.1 -q && break; sleep 1; done
    mkdir -p "$STATE"
    docker run --rm --network "$NET" -v "$(hostpath "$BACKEND"):/src:ro" -v "$(hostpath "$HERE"):/seed:ro" -v "$(hostpath "$STATE"):/state" \
      -e PYTHONPATH=/src -e PYTHONDONTWRITEBYTECODE=1 -e GEPER_DEV_SEED=disposable -e CLINICAL_TENANT_MODE=legacy \
      -e SEED_DSN="postgresql://postgres:$PG_PASSWORD@db:5432/clinical" -e SEED_ROLE_PASSWORD="$ROLE_PASSWORD" \
      "$IMAGE" python /seed/seed.py > "$STATE/seed.json"
    start_api
    ;;
  api) start_api "${2:-500}" ;;
  down) down ;;
  *) echo "usage: $0 up | api [attempts-per-minute] | down" >&2; exit 2 ;;
esac
