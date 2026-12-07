#!/usr/bin/env bash
# Shared settings for the dev-backend scripts. Sourced, not executed.
# Everything is throwaway local-dev state, kept OUTSIDE both repositories.
set -euo pipefail

export DEV_ROOT="${DEV_ROOT:-/home/user/geper-dev}"
export GEPER_SRC="${GEPER_SRC:-/home/user/kislay-prasad/geper}"   # read-only backend checkout, never modified
export PG_BIN="${PG_BIN:-/usr/lib/postgresql/16/bin}"
export PG_PORT="${PG_PORT:-5432}"                                   # bound to 127.0.0.1 only
export API_HOST="${API_HOST:-127.0.0.1}"
export API_PORT="${API_PORT:-8000}"
export PG_USER_OS="${PG_USER_OS:-postgres}"                         # initdb/postgres refuse to run as root

export VENV="$DEV_ROOT/venv"
export PGDATA_DIR="$DEV_ROOT/pgdata"
export PGRUN_DIR="$DEV_ROOT/run"          # unix socket + pid files
export SECRETS_DIR="$DEV_ROOT/secrets"
export LOG_DIR="$DEV_ROOT/logs"
export TOTP_DIR="$DEV_ROOT/totp"          # per-user TOTP secrets written by seed.py (dev only)
export DB_NAME="${DB_NAME:-clinical}"

# keep the read-only backend checkout free of __pycache__ droppings
export PYTHONPYCACHEPREFIX="$DEV_ROOT/pycache"

as_pg() { # run a command as the postgres OS user (or directly if already that user)
  if [ "$(id -un)" = "$PG_USER_OS" ]; then "$@"; else runuser -u "$PG_USER_OS" -- "$@"; fi
}

secret() { cat "$SECRETS_DIR/$1"; }

# Load one secret file into an env var, exactly as docker-entrypoint.sh does for *_FILE variables.
load_env() {
  export CLINICAL_BOOTSTRAP_DSN="$(secret clinical_bootstrap_dsn)"
  export CLINICAL_APP_PASSWORD="$(secret clinical_app_password)"
  export CLINICAL_RETENTION_PASSWORD="$(secret clinical_retention_password)"
  export CLINICAL_WEB_PASSWORD="$(secret clinical_web_password)"
  export CLINICAL_WORKER_PASSWORD="$(secret clinical_worker_password)"
  export CLINICAL_AUTH_PASSWORD="$(secret clinical_auth_password)"
  export CLINICAL_DSN="$(secret clinical_dsn)"
  export CLINICAL_WEB_DSN="$(secret clinical_web_dsn)"
  export CLINICAL_AUTH_DSN="$(secret clinical_auth_dsn)"
  export CLINICAL_WORKER_DSN="$(secret clinical_worker_dsn)"
  export CLINICAL_FIRST_ADMIN_PASSWORD="$(secret clinical_first_admin_password)"
  # D-09 two-share TOTP key: these are PATHS, the service reads the files itself
  export CLINICAL_TOTP_KEY_SHARE_A_FILE="$SECRETS_DIR/clinical_totp_key_share_a"
  export CLINICAL_TOTP_KEY_SHARE_B_FILE="$SECRETS_DIR/clinical_totp_key_share_b"
}

py() { (cd "$GEPER_SRC" && "$VENV/bin/python" "$@"); }
