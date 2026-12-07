#!/usr/bin/env bash
# Idempotent: venv + deps, secrets, PostgreSQL 16 cluster (127.0.0.1 only), roles + schema + migrations.
# Does NOT start the API and does NOT seed (see start.sh and seed.py). Safe to re-run.
set -euo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
. "$HERE/lib.sh"

mkdir -p "$DEV_ROOT" "$LOG_DIR" "$PGRUN_DIR" "$TOTP_DIR" "$PYTHONPYCACHEPREFIX"
chmod 700 "$TOTP_DIR"

echo "== 1. python venv + pinned dependencies (requirements.lock)"
[ -x "$VENV/bin/python" ] || python3 -m venv "$VENV"
if ! "$VENV/bin/python" -c "import fastapi,psycopg,bcrypt,pyotp,cryptography,uvicorn" 2>/dev/null; then
  "$VENV/bin/pip" install -q -r "$GEPER_SRC/clinical/requirements.lock"
fi

echo "== 2. secrets (generated once, never overwritten)"
(cd "$DEV_ROOT" && bash "$GEPER_SRC/scripts/clinical-secrets.sh" --dir "$SECRETS_DIR" --db-host 127.0.0.1 --db-name "$DB_NAME" --no-platform >/dev/null) || true
if [ "$PG_PORT" != 5432 ]; then  # clinical-secrets.sh hardcodes :5432 in the DSNs
  sed -i "s#@127.0.0.1:[0-9]*/#@127.0.0.1:$PG_PORT/#" "$SECRETS_DIR"/clinical_*dsn
fi
# the two-custodian TOTP key shares (D-09). Dev: one person plays both custodians.
if [ ! -s "$SECRETS_DIR/clinical_totp_key_share_a" ]; then
  . "$VENV/bin/activate"
  py -m clinical.key_custody split --generate \
     --share-a "$SECRETS_DIR/clinical_totp_key_share_a" --share-b "$SECRETS_DIR/clinical_totp_key_share_b" >/dev/null
  chmod 600 "$SECRETS_DIR"/clinical_totp_key_share_*
fi
# The first-admin password is a KNOWN throwaway so the frontend can log in (the generated random one is replaced).
printf '%s\n' "${DEV_FIRST_ADMIN_PASSWORD:-Geper-Dev-Admin-A-2026!}" > "$SECRETS_DIR/clinical_first_admin_password"
chmod 600 "$SECRETS_DIR/clinical_first_admin_password"

echo "== 3. PostgreSQL 16 cluster"
chmod 755 "$DEV_ROOT"
chown "$PG_USER_OS" "$PGRUN_DIR" "$LOG_DIR" 2>/dev/null || true
chown "$PG_USER_OS" "$LOG_DIR"
if [ ! -f "$PGDATA_DIR/PG_VERSION" ]; then
  install -d -o "$PG_USER_OS" -m 700 "$PGDATA_DIR"
  PWF="$(mktemp)"; chmod 644 "$PWF"; secret postgres_password > "$PWF"
  as_pg "$PG_BIN/initdb" -D "$PGDATA_DIR" -U postgres --auth-host=scram-sha-256 --auth-local=peer \
        --pwfile="$PWF" -E UTF8 --locale=C.UTF-8 >/dev/null
  rm -f "$PWF"
  cat >> "$PGDATA_DIR/postgresql.conf" <<CONF
listen_addresses = '127.0.0.1'
port = $PG_PORT
unix_socket_directories = '$PGRUN_DIR'
password_encryption = scram-sha-256
log_destination = 'stderr'
CONF
fi
if ! as_pg "$PG_BIN/pg_isready" -q -h 127.0.0.1 -p "$PG_PORT"; then
  as_pg "$PG_BIN/pg_ctl" -D "$PGDATA_DIR" -l "$LOG_DIR/postgres.log" -w -t 60 start >/dev/null
fi
if ! as_pg "$PG_BIN/psql" -h "$PGRUN_DIR" -p "$PG_PORT" -U postgres -Atc "select 1 from pg_database where datname='$DB_NAME'" postgres | grep -q 1; then
  as_pg "$PG_BIN/createdb" -h "$PGRUN_DIR" -p "$PG_PORT" -U postgres "$DB_NAME"
fi

echo "== 4. roles + schema + migrations (backend's own tooling)"
load_env
. "$VENV/bin/activate"
# bootstrap creates clinical_app/retention/web/worker/auth roles. WITHOUT --apply-schema: the migrations
# (0001 = schema) are applied by migrate, exactly like docker-compose.clinical.yml's clinical-init job.
py -m clinical.bootstrap
py -m clinical.migrate --migrate
py -m clinical.migrate --verify
echo "setup complete. Next: start.sh, then (first time) python seed.py"
