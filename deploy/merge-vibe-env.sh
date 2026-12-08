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

