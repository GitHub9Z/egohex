#!/usr/bin/env bash
# Run on ECS as root: TLS on host + nginx in Docker (OpenCloudOS may lack nginx RPM).
set -euo pipefail

APP_DIR="${APP_DIR:-/opt/egohex}"
SSL_DIR="${EGOHEX_SSL_DIR:-/etc/nginx/ssl/egohex.com}"

if [[ ! -f "$SSL_DIR/egohex.com_bundle.pem" || ! -f "$SSL_DIR/egohex.com.key" ]]; then
  echo "Missing certs in $SSL_DIR (need egohex.com_bundle.pem and egohex.com.key)" >&2
  exit 1
fi

chmod 600 "$SSL_DIR/egohex.com.key"
chmod 644 "$SSL_DIR/egohex.com_bundle.pem" 2>/dev/null || true

cd "$APP_DIR"
export EGOHEX_SSL_DIR="$SSL_DIR"
docker compose up -d

echo "OK: http redirects to https — https://egohex.com"