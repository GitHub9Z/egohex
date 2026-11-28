#!/usr/bin/env bash
# 本机运行：生成 GitHub Actions → ECS 的 SSH 密钥（不入库）
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
DIR="$ROOT/.deploy"
mkdir -p "$DIR"
chmod 700 "$DIR"

KEY="$DIR/egohex_actions_ed25519"
if [ ! -f "$KEY" ]; then
  ssh-keygen -t ed25519 -f "$KEY" -N "" -C "egohex-github-actions"
fi

echo ""
echo "=== 1. 把下面公钥追加到 ECS 的 ~/.ssh/authorized_keys ==="
echo "    （或首次 bootstrap 时：DEPLOY_PUBKEY_FILE=$KEY.pub bash bootstrap-ecs.sh）"
echo ""
cat "$KEY.pub"
echo ""
echo "=== 2. GitHub → Settings → Secrets → Actions，新建 ECS_SSH_KEY，值为私钥全文：==="
echo ""
cat "$KEY"
echo ""
echo "=== 3. 另建 Secrets：ECS_HOST=公网IP  ECS_USER=ssh用户名  （可选 ECS_APP_DIR=/opt/egohex）==="
echo ""
echo "私钥路径: $KEY"
echo "公钥路径: $KEY.pub"