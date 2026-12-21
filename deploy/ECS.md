# 阿里云 ECS 部署

推送 `main` 后由 [`.github/workflows/deploy.yml`](../.github/workflows/deploy.yml) 在 CI 通过后检查 ECS 存储空间、同步源码，再执行 `docker compose build` 和 `docker compose up -d`。

[存储检查](prepare-storage.sh) 会输出 Docker 和 containerd 所在分区的容量与 inode 使用情况，回收 72 小时未用的 Docker 构建缓存。剩余不足 5 GiB 或 15 万个 inode 时会回收全部闲置构建缓存。该操作作用于当前 Docker 构建器，其他项目下次构建也可能需要重新下载依赖。不会删除容器、挂载卷或上传文件。若回收后空间仍不足，请检查分区容量、日志和数据增量，必要时扩容。

## 1. ECS 环境准备（一次性）

推荐 **Alibaba Cloud Linux 3** 或 Ubuntu 22.04。

```bash
# Docker（以阿里云镜像加速为例，按官方文档安装 docker + compose 插件）
sudo mkdir -p /opt/egohex
sudo chown "$USER:$USER" /opt/egohex
cd /opt/egohex
git clone <你的仓库地址> .

cp .env.example .env
# 编辑 .env：MONGODB_URI、AUTH_SHOW_SMS_CODE、SMS_PROVIDER 等

docker compose build
docker compose up -d
```

安全组放行 **80/443**（若前面有 Nginx）或 **3000**（直连调试）。

持久化账号数据目录：`server/data/`（已在 `docker-compose.yml` 挂载）。

## 2. Nginx 反代（推荐）

```bash
sudo cp deploy/nginx-egohex.example.conf /etc/nginx/conf.d/egohex.conf
# 修改 server_name
sudo nginx -t && sudo systemctl reload nginx
```

`docker-compose.yml` 默认将 **80** 映射到应用 **3000**；若前面还有 Nginx/宝塔，注意不要端口冲突。

## 3. GitHub Actions Secrets

在仓库 **Settings → Secrets and variables → Actions** 配置：

| Secret | 说明 |
|--------|------|
| `ECS_HOST` | ECS 公网 IP 或域名 |
| `ECS_USER` | SSH 用户，如 `root` 或部署专用用户 |
| `ECS_SSH_KEY` | 对应用户的 **私钥**（PEM 全文） |
| `ECS_SSH_PORT` | 可选，默认 `22` |
| `ECS_APP_DIR` | 可选，默认 `/opt/egohex` |

在 ECS 上为 GitHub Actions 配置 **deploy 公钥**（`~/.ssh/authorized_keys`），私钥放入 `ECS_SSH_KEY`。

## 4. 手动更新（与 CI 相同）

```bash
cd /opt/egohex
git pull origin main
bash deploy/prepare-storage.sh
docker compose build
docker compose up -d
```

## 5. CI 仅校验

PR / push 仍会跑 [`.github/workflows/ci.yml`](../.github/workflows/ci.yml)（lint + build），不触达 ECS。