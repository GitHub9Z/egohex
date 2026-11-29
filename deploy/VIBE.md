# 手机远程 Vibe Coding（Cursor Agent + 自动部署）

在手机打开 `/vibe`，输入自然语言需求后，会触发 GitHub Actions 工作流 **Vibe Code**：

1. 安装 [Cursor Agent CLI](https://cursor.com/docs/cli/overview)
2. 在仓库里执行 `agent -p --force --trust`
3. `lint` + `build` 通过后，用**中文** commit（写清改动范围与影响面）再 push 到 `main`
4. 现有 **Deploy ECS** workflow 自动部署

> Commit 约定：vibe 提交始终用中文说明「改动范围」和「影响面」。`/vibe` 派发时会自动附带该约定；workflow 内 Agent 指引与 fallback commit 文案同样要求中文。

> Agent **不会**在腾讯云 Docker 里跑（生产镜像只有 Next.js），而是在 GitHub 云端改代码并推送。

## 必配 Secrets

### GitHub 仓库 Secrets

| Secret | 说明 |
|--------|------|
| `CURSOR_API_KEY` | [Cursor Dashboard → API Keys](https://cursor.com/settings)，供 CLI 使用 |

工作流使用默认 `GITHUB_TOKEN` 推送（已设 `permissions: contents: write`）。

### 服务器 `.env`（由 Deploy ECS 自动合并）

推荐把下列项配成 **GitHub Repository Secrets**（见 `deploy/VIBE-SETUP-GITHUB.md`），部署时写入 `/opt/egohex/.env`：

| GitHub Secret | 写入 `.env` 的 key |
|---------------|-------------------|
| `NEXT_PUBLIC_VIBE_ENABLED` | `NEXT_PUBLIC_VIBE_ENABLED` |
| `VIBE_GATE_SECRET` | `VIBE_GATE_SECRET` |
| `VIBE_GITHUB_REPOSITORY` | `GITHUB_REPOSITORY` |
| `VIBE_DISPATCH_TOKEN` | `VIBE_DISPATCH_TOKEN` |

通行口令已生成本机：`.deploy/vibe-gate-secret.txt`（勿提交）。

## 使用

1. 构建时打开：`NEXT_PUBLIC_VIBE_ENABLED=true`
2. 服务器配置上述运行时变量后重启容器
3. 手机访问 `https://你的域名/vibe`
4. 粘贴与 `VIBE_GATE_SECRET` 相同的口令 → 保存
5. 输入 prompt → **Run agent & deploy**
6. 在「最近运行」点开 GitHub Actions 看日志

也可在 GitHub → Actions → **Vibe Code** → Run workflow 手动测试。

## 安全提示

- **切勿**对公网开放且不设 `VIBE_GATE_SECRET`
- Agent 有权改仓库并 push；口令泄露等于他人可远程改代码
- 建议定期轮换口令与 PAT