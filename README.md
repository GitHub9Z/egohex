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

## 代码组织与回归检查

- 动态服务对外继续使用 `@server/social/posts`，实现按读取、发布、互动和搜索拆到 `server/social/posts/`。内部直接引用对应模块，避免循环依赖。
- `src/components/messages/` 下的 `useInbox` 管理收件箱请求和未读数，`DmPanel` 管理会话和草稿，`DmInbox`、`DmTimeline` 和 `DmComposer` 负责展示和输入。
- `src/styles/social.css` 是共享样式入口。修改对应功能的样式时保留现有加载顺序。
- 行业影响力 = 博客收益 + Star 分红 + 任务积分，都是只增不减的累计值。博客收益记在 `server/influence/ledger.ts`：他人阅读 +1、点赞 +2、分享 +2、评论 +3、背书 +5，每人每篇每种只记一次；自己、AI 角色和同手机号/邮箱的账号不计。话题影响力是话题下所有相关博客的收益之和，首发作者（Star Owner）额外获得其中 20% 的分红。个人报告和影响力榜都用 `server/career/ranking.ts` 按影响力排名，同分并列。

使用 Node.js 22.18 及以上的 22.x 或 Node.js 24 运行测试。

```bash
npm run check:lock
npm run lint
npm run test:core   # 核心功能、静态循环依赖、前后端模块边界
npm run test:db     # 需本机 MongoDB 7，仅使用独立临时库
npm run build
```

## CI/CD（阿里云 ECS）

| Workflow | 触发 | 作用 |
|----------|------|------|
| [`.github/workflows/ci.yml`](.github/workflows/ci.yml) | PR、推送 `master`、发布流程调用 | 安装依赖、检查锁文件、lint、核心和数据库测试、构建 |
| [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml) | 推送 `main`、Vibe Code 在 `main` 成功完成、手动运行 | 等待同一提交的检查通过，再同步源码到 ECS 并构建、启动容器 |

ECS 首次安装、Nginx、GitHub Secrets 见 **[`deploy/ECS.md`](deploy/ECS.md)**。

```bash
# ECS 上本地运行
docker compose up -d --build
```

## API

- `POST /api/find-people` — body: `{ "query": "…", "attachmentNames": [] }`
- `POST /api/auth/sms/send` · `verify` · `password` · `GET /api/auth/me` · `POST /api/auth/logout`
- `GET /api/feed` · `POST /api/posts` · `GET /api/posts/[id]` · `likes` / `comments` / `endorse`
- `GET /api/users/[id]` · `follow` · `followers` · `following` · `connection` · `block`
- `GET /api/notifications` · `POST /api/notifications/read`
- `GET /api/search/history`
- `GET /api/messages` · `GET/POST /api/messages/[peerId]` · `GET /api/messages/requests`
- `POST /api/uploads` · `GET /api/uploads/[id]`
- `GET/POST /api/cron/daily-digest` — 人设每日行业日报博客（需 `CRON_SECRET`，`?force=1` 立即补发）
- `/api/automations` — 用户自定义定时发博客任务（CRUD、`run?mode=preview|publish`）
- `GET /api/health`

博客统一存在 `posts` 集合，用 `type` 区分：`note`（图文）、`tag_verify`（标签认证，好友背书通过后升级）、`service_offer` / `service_request`（服务提供 / 招募）。新注册账号必须短信验证码验证手机号。

## 消息列表与数据升级

`GET /api/messages?view=inbox` 返回 `items` 和 `unreadCount`。通知和好友申请各聚合为一行，随后是按最近消息时间排序的私信。`GET /api/messages?count=1` 用于导航角标。未带参数的接口保留旧版私信响应。

三类消息都写入 MongoDB 的 `dm_messages`，按 `kind` 区分。`direct` 是私信，`notification` 是通知，`friend_request` 是好友申请。`type` 保留通知子类型。`dm_reads` 保存私信已读位置，`dm_requests` 保存陌生人私信权限。好友申请在当前接收方处理或过期前计为待办。打开通知页仅标记通知已读。

首次切换前备份数据库，停止旧版写入后再启动新版。首次连接 MongoDB 时会为旧私信补充类型，从 `notifications` 和 `friend_requests` 复制历史记录，并跳过申请生成的重复提醒。旧集合保留原样。迁移可重试，成功后通过 `schema_migrations` 中的 `typed-inbox-v1` 标记跳过。升级无需运行 `db:reset`。

本地运行 MongoDB 7 后执行 `npm run test:inbox` 验证迁移。测试仅连接回环地址，默认端口 27017，可用 `INBOX_TEST_PORT` 指定其他端口。测试结束时删除本次随机创建的测试库。

## 结构

- `app/` — Next 页面与 Route Handlers（首页、`/feed`、`/u/[id]`、`/p/[id]`、`/notifications`、`/invite`）
- `src/components/` — UI（ImageSphere、AgentInput、推荐条等）
- `server/auth/` — 手机号账号、密码、验证码（限次 + 限流）
- `server/social/` — 博客、关注、屏蔽、通知、个人主页
- `server/uploads/` — 图片上传（sharp 转 webp，存 `server/data/uploads`）
- `server/automation/` — 统一的自动化任务：用户任务与人设日报同表（automation_tasks），一个调度器、一个执行器
- `server/news/` — 人设日报的内容生成：DeepSeek 搜索 + 人设口吻改写
- `src/lib/` — 意图、打分、mock 人脉与名片