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
upsert_env VIBE_GATE_SECRET "${VIBE_GATE_SECRET:-}"
upsert_env GITHUB_REPOSITORY "${GITHUB_REPOSITORY:-}"
upsert_env GITHUB_VIBE_DISPATCH_TOKEN "${GITHUB_VIBE_DISPATCH_TOKEN:-}"