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
# --- 临时诊断：把 nginx / 证书现场打到部署日志，用于排查 443 TLS 握手被重置 ---
echo "[diag] ---- docker compose ps ----"
docker compose ps 2>&1 || true
echo "[diag] ---- nginx logs (tail 80) ----"
docker compose logs --tail=80 nginx 2>&1 || true
SSL_DIR="${EGOHEX_SSL_DIR:-/etc/nginx/ssl/egohex.com}"
echo "[diag] ---- ssl dir: ${SSL_DIR} ----"
ls -la "$SSL_DIR" 2>&1 || true
echo "[diag] ---- cert info ----"
openssl x509 -in "$SSL_DIR/egohex.com_bundle.pem" -noout -subject -issuer -dates 2>&1 || true
echo "[diag] ---- nginx -t ----"
docker compose exec -T nginx nginx -t 2>&1 || true
echo "[diag] ---- web logs (tail 120) ----"
docker compose logs --tail=120 web 2>&1 || true
echo "[diag] ---- https from host ----"
curl -sk -o /dev/null -w "host-https:%{http_code}\n" https://127.0.0.1/ 2>&1 || true
echo "[diag] ---- recent nginx container restarts ----"
docker inspect -f '{{.Name}} restarts={{.RestartCount}} status={{.State.Status}} started={{.State.StartedAt}}' egohex-nginx egohex-web 2>&1 || true
