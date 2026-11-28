#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

REMOTE="${1:-https://github.com/GitHub9Z/egohex.git}"
BRANCH="${2:-main}"

if ! command -v git >/dev/null 2>&1; then
  echo "未找到 git。macOS 请先运行: xcode-select --install"
  exit 1
fi

if [ ! -d .git ]; then
  git init
  git branch -M "$BRANCH"
fi

if git remote get-url origin >/dev/null 2>&1; then
  git remote set-url origin "$REMOTE"
else
  git remote add origin "$REMOTE"
fi

git add -A
git status

if git diff --staged --quiet; then
  echo "没有待提交的变更。"
else
  git commit -m "$(cat <<'EOF'
chore: initial Next.js app with ECS deploy

EgoHex UI, mock auth, GitHub Actions CI/CD, Docker for Alibaba Cloud ECS.
EOF
)"
fi

git push -u origin "$BRANCH"
echo "Done: $REMOTE ($BRANCH)"