#!/usr/bin/env bash
# 在 ECS 上合并 Vibe 相关环境变量到 .env（由 Deploy workflow 传入）
set -euo pipefail

APP_DIR="${1:-/opt/egohex}"
cd "$APP_DIR"
touch .env

upsert_env() {
  local key="$1"
  local val="${2:-}"
  if [ -z "$val" ]; then
    return
  fi
  if grep -q "^${key}=" .env 2>/dev/null; then
    # shellcheck disable=SC2016
    sed -i "s|^${key}=.*|${key}=${val}|" .env
  else
    printf '%s=%s\n' "$key" "$val" >> .env
  fi
}

upsert_env NEXT_PUBLIC_VIBE_ENABLED "${NEXT_PUBLIC_VIBE_ENABLED:-}"
# 运行时开关（API /api/vibe/config 看这个，不依赖构建期 NEXT_PUBLIC）
if [ "${NEXT_PUBLIC_VIBE_ENABLED:-}" = "true" ]; then
  upsert_env VIBE_ENABLED "true"
elif [ "${VIBE_ENABLED:-}" = "true" ]; then
  upsert_env VIBE_ENABLED "true"
fi
upsert_env VIBE_GATE_SECRET "${VIBE_GATE_SECRET:-}"
upsert_env GITHUB_REPOSITORY "${GITHUB_REPOSITORY:-}"
upsert_env VIBE_DISPATCH_TOKEN "${VIBE_DISPATCH_TOKEN:-}"

# --- temporary diagnostics ---
echo "=== diag: listening ports ==="
(ss -ltnp 2>/dev/null || netstat -ltnp 2>/dev/null) | grep -E ':(80|443)\b' || true
echo "=== diag: containers ==="
docker ps --format '{{.Names}}\t{{.Status}}\t{{.Ports}}' || true
echo "=== diag: nginx -t ==="
docker exec egohex-nginx nginx -t 2>&1 || true
echo "=== diag: cert dir ==="
docker exec egohex-nginx ls -l /etc/nginx/ssl/egohex.com 2>&1 || true
echo "=== diag: nginx logs ==="
docker logs --tail 40 egohex-nginx 2>&1 || true
echo "=== diag: local https ==="
curl -sk -m 8 -o /dev/null -w 'local-https:%{http_code}\n' https://127.0.0.1/api/health -H 'Host: www.egohex.com' || true
echo "=== diag end ==="
