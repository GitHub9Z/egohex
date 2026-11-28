# 腾讯云轻量 + 宝塔（OpenCloudOS）

服务器已用 `deploy/bootstrap-ecs.sh` 部署时，应用监听 **`127.0.0.1:3000`**（仅本机）。

## 对外访问

### 方式 A：宝塔反向代理（推荐）

1. 宝塔 → **网站** → 添加站点（域名或 IP）
2. **反向代理** → 目标 URL：`http://127.0.0.1:3000`
3. 腾讯云防火墙 / 轻量防火墙放行 **80**、**443**

### 方式 B：临时调试

轻量防火墙临时放行 **3000**，并把 `docker-compose.yml` 中端口改为 `0.0.0.0:3000:3000` 后 `docker compose up -d`（不推荐长期生产）。

## GitHub 自动部署 Secrets

| Secret | 值 |
|--------|-----|
| `ECS_HOST` | 公网 IP |
| `ECS_USER` | `root` |
| `ECS_SSH_KEY` | 本机 `.deploy/egohex_actions_ed25519` **私钥全文** |
| `ECS_APP_DIR` | `/opt/egohex` |

推送 `main` 后 Actions 会在服务器执行 `git pull` + `docker compose up -d --build`。