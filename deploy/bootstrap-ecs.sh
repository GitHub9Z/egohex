#!/usr/bin/env bash
# 在阿里云 ECS 上首次执行（root 或 sudo 用户均可，见下方 DOCKER 组说明）
set -euo pipefail

REPO="${REPO:-https://github.com/GitHub9Z/egohex.git}"
APP_DIR="${APP_DIR:-/opt/egohex}"
BRANCH="${BRANCH:-main}"
DEPLOY_PUBKEY_FILE="${DEPLOY_PUBKEY_FILE:-}"

log() { echo "[egohex-bootstrap] $*"; }

install_docker_if_needed() {
  if command -v docker >/dev/null 2>&1 && docker compose version >/dev/null 2>&1; then
    log "Docker 已安装"
    return
  fi

  log "安装 Docker…"
  if [ -f /etc/os-release ]; then
    # shellcheck disable=SC1091
    . /etc/os-release
    case "${ID:-}" in
      ubuntu | debian)
        sudo apt-get update -y
        sudo apt-get install -y ca-certificates curl git
        curl -fsSL https://get.docker.com | sudo sh
        ;;
      alinux | anolis | centos | rhel | rocky | almalinux | opencloudos)
        if command -v dnf >/dev/null 2>&1; then
          sudo dnf install -y docker docker-compose-plugin git || sudo yum install -y docker docker-compose-plugin git
        else
          sudo yum install -y docker docker-compose-plugin git
        fi
        ;;
      *)
        curl -fsSL https://get.docker.com | sudo sh
        ;;
    esac
  else
    curl -fsSL https://get.docker.com | sudo sh
  fi

  sudo systemctl enable docker
  sudo systemctl start docker
  sudo usermod -aG docker "${USER}" 2>/dev/null || true
  log "Docker 安装完成（若刚加入 docker 组，请重新登录 SSH 后再 compose）"
}

install_deploy_pubkey() {
  local keyfile="$1"
  [ -f "$keyfile" ] || return 0
  mkdir -p ~/.ssh
  chmod 700 ~/.ssh
  grep -qF "$(cat "$keyfile")" ~/.ssh/authorized_keys 2>/dev/null || cat "$keyfile" >> ~/.ssh/authorized_keys
  chmod 600 ~/.ssh/authorized_keys
  log "已写入 GitHub Actions 部署公钥到 ~/.ssh/authorized_keys"
}

prepare_app_dir() {
  sudo mkdir -p "$APP_DIR"
  if [ "$(stat -c '%U' "$APP_DIR" 2>/dev/null || stat -f '%Su' "$APP_DIR")" != "$USER" ]; then
    sudo chown -R "$USER:$USER" "$APP_DIR"
  fi
}

clone_or_update() {
  if [ ! -d "$APP_DIR/.git" ]; then
    log "克隆仓库到 $APP_DIR"
    git clone --branch "$BRANCH" "$REPO" "$APP_DIR"
  fi
  cd "$APP_DIR"
  git fetch origin "$BRANCH"
  git reset --hard "origin/$BRANCH"
}

write_env() {
  cd "$APP_DIR"
  if [ ! -f .env ]; then
    cp .env.example .env
    log "已创建 .env（来自 .env.example）"
  fi
}

run_compose() {
  cd "$APP_DIR"
  docker compose build
  docker compose up -d
  docker compose ps
  log "应用应在 127.0.0.1:3000 监听（配合 Nginx 对外 80）"
}

main() {
  install_docker_if_needed
  [ -n "$DEPLOY_PUBKEY_FILE" ] && install_deploy_pubkey "$DEPLOY_PUBKEY_FILE"
  prepare_app_dir
  clone_or_update
  write_env
  run_compose
  log "完成。安全组请放行 80/443；调试可临时放行 3000。"
}

main "$@"