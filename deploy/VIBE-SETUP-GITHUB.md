# Vibe 配置清单（GitHub + 口令）

在仓库 **Settings → Secrets and variables → Actions → Repository secrets** 新增：

| Secret 名称 | 值 |
|-------------|-----|
| `CURSOR_API_KEY` | [Cursor → API Keys](https://cursor.com/settings) 创建并粘贴 |
| `VIBE_DISPATCH_TOKEN` | GitHub **Fine-grained PAT**（见下；勿用 `GITHUB_` 前缀，仓库不允许） |
| `VIBE_GATE_SECRET` | 与服务器一致，见本机 `.deploy/vibe-gate-secret.txt` |
| `VIBE_GITHUB_REPOSITORY` | `GitHub9Z/egohex` |
| `NEXT_PUBLIC_VIBE_ENABLED` | `true`（构建用；部署会同步写入运行时 `VIBE_ENABLED=true`） |

## 创建 `VIBE_DISPATCH_TOKEN`

1. [GitHub → Developer settings → Fine-grained tokens](https://github.com/settings/personal-access-tokens/new)
2. Repository access：仅 **egohex**
3. Permissions（**两项都要 Read and write**）：
   - **Actions**：Read and write（触发 Vibe Code、查看 runs）
   - **Contents**：Read and write（部分 PAT 类型仍需要；否则会报 *Resource not accessible by personal access token*）
   - **Metadata**：Read-only（勾选 Contents 时自动带上）

若仍报错，可改用 **Classic PAT**，勾选 **`repo`** 整库权限（权限更大，但最省事）。
4. 生成后整段复制为仓库 Secret **`VIBE_DISPATCH_TOKEN`**

## 服务器

Deploy workflow 每次会用上述 Secrets 合并到 `/opt/egohex/.env` 并 `docker compose build`。

首次已在服务器写入 `VIBE_GATE_SECRET` 与 `GITHUB_REPOSITORY`；补全 GitHub Secrets 后 **推一次 main** 或手动 Re-run **Deploy ECS**。

## 手机使用

1. 打开 `http://你的IP/vibe`
2. **通行口令** = `.deploy/vibe-gate-secret.txt` 内容
3. 输入 prompt → Run