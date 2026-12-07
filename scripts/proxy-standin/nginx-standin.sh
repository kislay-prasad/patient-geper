#!/usr/bin/env bash
# LOCAL STAND-IN ONLY. Renders deploy/proxy/nginx/* and runs a private nginx (own prefix, own ports, self-signed certificate) in front of the
# local dev backend and dist/. It is NOT a staging deployment: it proves that the configuration is syntactically valid and what the
# automated checker sees on a real nginx, nothing about the hospital's TLS, DNS, certificates, network or proxy.
#   scripts/proxy-standin/nginx-standin.sh start|stop|status       (needs: nginx, openssl; the dev backend on API_UPSTREAM; npm run build)
set -euo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
WORK="${STANDIN_DIR:-/tmp/geper-proxy-standin}"
HOST="${STANDIN_HOST:-localhost}"; HTTPS_PORT="${STANDIN_HTTPS_PORT:-8443}"; HTTP_PORT="${STANDIN_HTTP_PORT:-8080}"
UPSTREAM="${API_UPSTREAM:-127.0.0.1:8000}"; HSTS="${HSTS:-max-age=300}"
case "${1:-}" in
  stop)   [ -f "$WORK/nginx.pid" ] && kill "$(cat "$WORK/nginx.pid")" 2>/dev/null && echo "stopped" || echo "not running"; exit 0;;
  status) [ -f "$WORK/nginx.pid" ] && kill -0 "$(cat "$WORK/nginx.pid")" 2>/dev/null && echo "running on https://$HOST:$HTTPS_PORT" || echo "not running"; exit 0;;
  start) ;; *) echo "usage: $0 start|stop|status" >&2; exit 2;;
esac
[ -d "$HERE/dist" ] || { echo "run npm run build first" >&2; exit 1; }
mkdir -p "$WORK/snippets" "$WORK/logs" "$WORK/tmp"
[ -f "$WORK/cert.pem" ] || openssl req -x509 -newkey rsa:2048 -nodes -days 7 -subj "/CN=$HOST" -addext "subjectAltName=IP:127.0.0.1,DNS:localhost" -keyout "$WORK/key.pem" -out "$WORK/cert.pem" 2>/dev/null
chmod 600 "$WORK/key.pem"
render() { sed -e "s#/dev/stdout#$WORK/logs/access.log#g" -e "s#@STAGING_HOST@#$HOST#g" -e "s#@DIST_DIR@#$HERE/dist#g" -e "s#@API_UPSTREAM@#$UPSTREAM#g" -e "s#@TLS_CERT@#$WORK/cert.pem#g" -e "s#@TLS_KEY@#$WORK/key.pem#g" \
  -e "s#@HSTS@#$HSTS#g" -e "s#@MONITOR_ALLOW@#127.0.0.1#g" -e "s#@LISTEN_HTTPS@#127.0.0.1:$HTTPS_PORT#g" -e "s#@LISTEN_HTTP@#127.0.0.1:$HTTP_PORT#g" -e "s#@SNIPPET_DIR@#$WORK/snippets#g" "$1"; }
render "$HERE/deploy/proxy/nginx/geper-headers-api.conf.template" > "$WORK/snippets/geper-headers-api.conf"
render "$HERE/deploy/proxy/nginx/geper-headers-app.conf.template" > "$WORK/snippets/geper-headers-app.conf"
render "$HERE/deploy/proxy/nginx/geper-patient-portal.conf.template" > "$WORK/site.conf"
cat > "$WORK/nginx.conf" <<CONF
worker_processes 1; pid $WORK/nginx.pid; error_log $WORK/logs/error.log warn; user root;
events { worker_connections 256; }
http {
  include /etc/nginx/mime.types; default_type application/octet-stream; server_tokens off;
  client_body_temp_path $WORK/tmp/body; proxy_temp_path $WORK/tmp/proxy; fastcgi_temp_path $WORK/tmp/fc; uwsgi_temp_path $WORK/tmp/uw; scgi_temp_path $WORK/tmp/sc;
  include $WORK/site.conf;
}
CONF
nginx -p "$WORK" -c "$WORK/nginx.conf" -t
nginx -p "$WORK" -c "$WORK/nginx.conf"
echo "stand-in up: https://$HOST:$HTTPS_PORT (self-signed), http://$HOST:$HTTP_PORT; config rendered in $WORK (not in the repository)"
