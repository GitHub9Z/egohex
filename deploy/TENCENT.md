# 腾讯云轻量 + 宝塔（OpenCloudOS）

`docker-compose.yml` 将容器 **3000** 映射到宿主机 **80**，浏览器访问：`http://公网IP/`。

## 注意与宝塔争用 80

若已装宝塔，其 Nginx 往往占用 80。任选其一：

- **只用 Docker**：宝塔里停掉 Nginx / 删掉占用 80 的默认站点，再在服务器 `docker compose up -d`
- **继续用宝塔反代**：勿改映射，仍用 `127.0.0.1:3000` + 反向代理（需把 compose 改回仅本机 3000）

腾讯云轻量防火墙需放行 **80**。

## GitHub 自动部署 Secrets

| Secret | 值 |
|--------|-----|
| `ECS_HOST` | 公网 IP |
| `ECS_USER` | `root` |
| `ECS_SSH_KEY` | 本机 `.deploy/egohex_actions_ed25519` **私钥全文** |
| `ECS_APP_DIR` | `/opt/egohex` |

推送 `main` 后 Actions 会在服务器执行 `git pull` + `docker compose up -d --build`。