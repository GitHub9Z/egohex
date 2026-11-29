# egohex

AI 找人：主界面为可拖拽 **Image Sphere** + 底部自然语言 **Agent 输入框**。

基于 **Next.js 15**（App Router）：页面与 `/api/*` 同仓部署。

## 本地开发

```bash
npm install
cp .env.example .env.local   # 可选
npm run dev                    # http://localhost:3000
```

默认 `NEXT_PUBLIC_AUTH_MOCK=true`：登录走浏览器 mock，无需真实短信。

生产：配置 `MONGODB_URI` + `NEXT_PUBLIC_AUTH_MOCK=false` + 腾讯云 `SMS_PROVIDER=tencent`（详见 [`deploy/MONGODB.md`](deploy/MONGODB.md)）。

## 构建

```bash
npm run build
npm run start
```

## CI/CD（阿里云 ECS）

| Workflow | 触发 | 作用 |
|----------|------|------|
| [`.github/workflows/ci.yml`](.github/workflows/ci.yml) | push / PR | `npm ci` → lint → build |
| [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml) | push `main` | SSH 到 ECS → `git pull` → `docker compose up -d --build` |

ECS 首次安装、Nginx、GitHub Secrets 见 **[`deploy/ECS.md`](deploy/ECS.md)**。

```bash
# ECS 上本地运行（与 CI 相同）
docker compose up -d --build
```

## API

- `POST /api/find-people` — body: `{ "query": "…", "attachmentNames": [] }`
- `POST /api/auth/sms/send` · `verify` · `GET /api/auth/me` · `POST /api/auth/logout`
- `GET /api/health`

演示检索与人脉均为 mock。

## 结构

- `app/` — Next 页面与 Route Handlers
- `src/components/` — UI（ImageSphere、AgentInput、推荐条等）
- `server/auth/` — 手机号账号（Node 运行时，文件存储）
- `src/lib/` — 意图、打分、mock 人脉与名片