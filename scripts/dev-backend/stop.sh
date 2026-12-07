#!/usr/bin/env bash
# Stop the API and PostgreSQL. Data is kept (delete $DEV_ROOT/pgdata to reset; see README).
set -euo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
. "$HERE/lib.sh"
PIDFILE="$DEV_ROOT/api.pid"
if [ -f "$PIDFILE" ]; then
  pid="$(cat "$PIDFILE")"
  if kill -0 "$pid" 2>/dev/null; then kill "$pid"; for _ in $(seq 1 20); do kill -0 "$pid" 2>/dev/null || break; sleep 0.25; done; fi
  rm -f "$PIDFILE"; echo "api stopped"
fi
if [ -f "$PGDATA_DIR/postmaster.pid" ]; then
  as_pg "$PG_BIN/pg_ctl" -D "$PGDATA_DIR" -m fast -w stop >/dev/null && echo "postgres stopped"
fi
