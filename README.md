# egohex

AI 找人：主界面为可拖拽 **Image Sphere** + 底部自然语言 **Agent 输入框**。

基于 **Next.js 15**（App Router）：页面与 `/api/*` 同仓部署。

## 本地开发

```bash
npm install
cp .env.example .env.local   # 可选
npm run dev                    # http://localhost:3000
```

本地需配置 `MONGODB_URI`（`docker compose up mongo` 或本机 Mongo），登录、名片、邀请均走 `/api/*`。

生产见 [`deploy/MONGODB.md`](deploy/MONGODB.md)（`SMS_PROVIDER=tencent` 等）。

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
- `POST /api/auth/sms/send` · `verify` · `password` · `GET /api/auth/me` · `POST /api/auth/logout`
- `GET /api/feed` · `POST /api/posts` · `GET /api/posts/[id]` · `likes` / `comments` / `endorse`
- `GET /api/users/[id]` · `follow` · `followers` · `following` · `connection` · `block`
- `GET /api/notifications` · `POST /api/notifications/read`
- `GET /api/wallet/ledger` · `GET /api/search/history`
- `GET /api/messages` · `GET/POST /api/messages/[peerId]` · `GET /api/messages/requests`
- `POST /api/uploads` · `GET /api/uploads/[id]`
- `GET/POST /api/cron/daily-digest` — 人设每日行业日报博客（需 `CRON_SECRET`，`?force=1` 立即补发）
- `/api/automations` — 用户自定义定时发博客任务（CRUD、`run?mode=preview|publish`）
- `GET /api/health`

博客统一存在 `posts` 集合，用 `type` 区分：`note`（图文）、`tag_verify`（标签认证，好友背书通过后升级）、`service_offer` / `service_request`（服务提供 / 招募）。新注册账号必须短信验证码验证手机号。

## 结构

- `app/` — Next 页面与 Route Handlers（首页、`/feed`、`/u/[id]`、`/p/[id]`、`/notifications`、`/wallet`、`/invite`）
- `src/components/` — UI（ImageSphere、AgentInput、推荐条等）
- `server/auth/` — 手机号账号、密码、验证码（限次 + 限流）
- `server/social/` — 博客、关注、屏蔽、通知、个人主页
- `server/uploads/` — 图片上传（sharp 转 webp，存 `server/data/uploads`）
- `server/automation/` — 统一的自动化任务：用户任务与人设日报同表（automation_tasks），一个调度器、一个执行器
- `server/news/` — 人设日报的内容生成：DeepSeek 搜索 + 人设口吻改写
- `src/lib/` — 意图、打分、mock 人脉与名片