#!/usr/bin/env bash
# LOCAL STAND-IN ONLY (see nginx-standin.sh). Renders deploy/proxy/caddy/Caddyfile.template and runs a private Caddy on 8444/8081 with a
# self-signed certificate in front of the local dev backend and dist/.   usage: caddy-standin.sh start|stop|status
set -euo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"; WORK="${STANDIN_DIR:-/tmp/geper-proxy-standin-caddy}"
HOST="${STANDIN_HOST:-localhost}"; HTTPS_PORT="${STANDIN_HTTPS_PORT:-8444}"; HTTP_PORT="${STANDIN_HTTP_PORT:-8081}"
UPSTREAM="${API_UPSTREAM:-127.0.0.1:8000}"; HSTS="${HSTS:-max-age=300}"
case "${1:-}" in
  stop) [ -f "$WORK/caddy.pid" ] && kill "$(cat "$WORK/caddy.pid")" 2>/dev/null && echo stopped || echo "not running"; exit 0;;
  status) [ -f "$WORK/caddy.pid" ] && kill -0 "$(cat "$WORK/caddy.pid")" 2>/dev/null && echo "running on https://$HOST:$HTTPS_PORT" || echo "not running"; exit 0;;
  start) ;; *) echo "usage: $0 start|stop|status" >&2; exit 2;;
esac
[ -d "$HERE/dist" ] || { echo "run npm run build first" >&2; exit 1; }
mkdir -p "$WORK/logs"; export XDG_DATA_HOME="$WORK/data" XDG_CONFIG_HOME="$WORK/config"
[ -f "$WORK/cert.pem" ] || openssl req -x509 -newkey rsa:2048 -nodes -days 7 -subj "/CN=$HOST" -addext "subjectAltName=IP:127.0.0.1,DNS:localhost" -keyout "$WORK/key.pem" -out "$WORK/cert.pem" 2>/dev/null
chmod 600 "$WORK/key.pem"
sed -e "s#@STAGING_HOST@#$HOST#g" -e "s#@DIST_DIR@#$HERE/dist#g" -e "s#@API_UPSTREAM@#$UPSTREAM#g" -e "s#@HSTS@#$HSTS#g" -e "s#@MONITOR_ALLOW@#127.0.0.1#g" \
    -e "s#@HTTP_PORT@#$HTTP_PORT#g" -e "s#@HTTPS_PORT@#$HTTPS_PORT#g" -e "s#@TLS_DIRECTIVE@#tls $WORK/cert.pem $WORK/key.pem#g" -e "s#@LOG_FILE@#$WORK/logs/access.log#g" \
    "$HERE/deploy/proxy/caddy/Caddyfile.template" > "$WORK/Caddyfile"
caddy validate --config "$WORK/Caddyfile" --adapter caddyfile >/dev/null 2>"$WORK/validate.err" || { cat "$WORK/validate.err" >&2; exit 1; }
nohup caddy run --config "$WORK/Caddyfile" --adapter caddyfile --pidfile "$WORK/caddy.pid" >"$WORK/logs/caddy.out" 2>&1 &
for _ in $(seq 1 20); do sleep 0.5; curl -sk -m 2 -o /dev/null "https://$HOST:$HTTPS_PORT/app/" && break; done
echo "stand-in up: https://$HOST:$HTTPS_PORT (self-signed), http://$HOST:$HTTP_PORT; config rendered in $WORK (not in the repository)"
