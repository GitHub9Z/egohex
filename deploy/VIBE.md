# 手机远程 Vibe Coding（Cursor Agent + 自动部署）

在手机打开 `/vibe`，输入自然语言需求后，会触发 GitHub Actions 工作流 **Vibe Code**：

1. 安装 [Cursor Agent CLI](https://cursor.com/docs/cli/overview)
2. 在仓库里执行 `agent -p --force --trust`
3. `lint` + `build` 通过后 push 到 `main`
4. 现有 **Deploy ECS** workflow 自动部署

> Agent **不会**在腾讯云 Docker 里跑（生产镜像只有 Next.js），而是在 GitHub 云端改代码并推送。

## 必配 Secrets

### GitHub 仓库 Secrets

| Secret | 说明 |
|--------|------|
| `CURSOR_API_KEY` | [Cursor Dashboard → API Keys](https://cursor.com/settings)，供 CLI 使用 |

工作流使用默认 `GITHUB_TOKEN` 推送（已设 `permissions: contents: write`）。

### 服务器 `.env`（或 GitHub Variables + 部署时注入）

| 变量 | 说明 |
|------|------|
| `NEXT_PUBLIC_VIBE_ENABLED` | 构建时 `true` 才会开放页面（改后需 `docker compose build`） |
| `VIBE_GATE_SECRET` | 手机页「通行口令」，自行生成长随机字符串 |
| `GITHUB_REPOSITORY` | 如 `GitHub9Z/egohex` |
| `GITHUB_VIBE_DISPATCH_TOKEN` | GitHub PAT（fine-grained 推荐）：Repository **Actions: Read and write** + **Contents: Read**（仅触发 dispatch 不需写内容；查 runs 要 Actions 读） |

PAT 用于 `repository_dispatch` 与查询 workflow runs。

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