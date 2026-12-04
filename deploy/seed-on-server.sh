#!/usr/bin/env bash
# 在 ECS 上灌入演示数据（清空后重建）。在项目目录执行：bash deploy/seed-on-server.sh
set -euo pipefail
cd "$(dirname "$0")/.."
URI="${MONGODB_URI:-mongodb://mongo:27017/egohex}"
NET="${DOCKER_NETWORK:-egohex_default}"
APP_ROOT="$(pwd)"
echo "Seeding Mongo (${URI})…"
docker run --rm \
  --network "$NET" \
  -v "${APP_ROOT}:/src:ro" \
  -w /work \
  -e MONGODB_URI="$URI" \
  node:22-alpine \
  sh -c 'cp -r /src/scripts /work/scripts && npm install --prefix /work mongodb dotenv --silent && node /work/scripts/reset-and-seed.mjs'
echo "Done."