#!/usr/bin/env bash
# DESTROY all dev state (database, secrets, TOTP material, seed state) but keep the venv. Then run setup.sh, start.sh, seed.py.
set -euo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
. "$HERE/lib.sh"
"$HERE/stop.sh" || true
rm -rf "$PGDATA_DIR" "$SECRETS_DIR" "$TOTP_DIR" "$DEV_ROOT/seed.json" "$PGRUN_DIR" "$LOG_DIR"
echo "dev state removed (venv kept)"
