# 腾讯云轻量 + 宝塔（OpenCloudOS）

默认 **`egohex-nginx`** 监听宿主机 **80/443**，反代到应用；证书放 `/etc/nginx/ssl/egohex.com/`，见 `deploy/setup-nginx-egohex.com.sh`。未配域名时可仅用 IP 的 HTTP（需临时改 compose）。

## 注意与宝塔争用 80

若已装宝塔，其 Nginx 往往占用 80。任选其一：

- **只用 Docker**：宝塔里停掉 Nginx / 删掉占用 80 的默认站点，再在服务器 `docker compose up -d`
- **继续用宝塔反代**：勿改映射，仍用 `127.0.0.1:3000` + 反向代理（需把 compose 改回仅本机 3000）

腾讯云轻量防火墙需放行 **80** 与 **443**。

## GitHub 自动部署 Secrets

| Secret | 值 |
|--------|-----|
| `ECS_HOST` | 公网 IP |
| `ECS_USER` | `root` |
| `ECS_SSH_KEY` | 本机 `.deploy/egohex_actions_ed25519` **私钥全文** |
| `ECS_APP_DIR` | `/opt/egohex` |

推送 `main` 后 Actions 会先验证，再同步源码并在服务器执行 Docker Compose 构建和更新。

## DeepSeek 配置

在服务器项目目录的 `.env` 中同时设置 `DM_LLM_API_KEY`、`DM_LLM_BASE_URL=https://api.deepseek.com/v1` 和 `DM_LLM_MODEL=deepseek-flash`。请将文件权限设为 600，只在服务端保存密钥。保留文件中其他变量。本地开发用的 `.env.local` 不会随 Git 部署。

在新版镜像已构建的前提下，更新环境变量后只重建 Web 容器。以下检查只返回配置是否齐全，不打印密钥，也不请求模型。

```sh
docker compose up -d --no-deps --force-recreate web
docker compose exec -T web node -e 'const e=process.env; const ok=!!e.DM_LLM_API_KEY?.trim() && e.DM_LLM_BASE_URL==="https://api.deepseek.com/v1" && e.DM_LLM_MODEL==="deepseek-flash"; console.log({configured:ok}); process.exitCode=Number(!ok)'
```

模型或检索失败后，本次任务停止。定时发文会保留当天的失败记录，次日或下个计划日正常执行。用户可在任务页手动执行。成功的工具查询和长文的不同分段会分别计入模型日志。
