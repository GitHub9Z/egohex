# egohex

AI 找人：主界面为可拖拽 **Image Sphere** + 底部自然语言 **Agent 输入框**。

「我的」中的[行业图鉴](/me/atlas)按当前直接好友的名片点亮细分行业。

基于 **Next.js 15**（App Router）：页面与 `/api/*` 同仓部署。

## 小喷友与火花

- [小喷友试玩](/pet-preview)使用虚拟余额，刷新重置。登录后的[我的小喷友](/me/pet)可免费启用基础外观，神秘包从头部、身体、喷射器、背景中等概率抽取未集齐的类别，再按权重抽一张未拥有的卡。账号首抽 1 火花，后续每抽 6 火花。十连含首抽时 55 火花，之后 60 火花。每抽一张就移出卡池并重算概率，十张原子入账。剩余不足十张时只可单抽。共 4 张初始卡和 100 张可抽取的卡，集齐共需 595 火花。初始 R、SR、SSR 概率分别为 60%、30%、10%，确认前展示实时概率。每款独立抽取和装备。旧版卡包按历史款式拆为已拥有的独立卡，保留原账单。
- [小喷友快跑](/me/pet?play=run)可免费反复玩。按住屏幕或空格上升，松开下降，收集 3 枚晶体获得一次护盾。满 100 米时有 25% 概率获得火花，之后每米增加 0.15 个百分点，300 米后每米增加 0.05 个百分点，到 900 米时为 85%。结算后可放弃重跑，每个北京时间自然日最多主动抽取一次，未中奖也消耗机会。中奖后 1 至 5 枚火花各档占 85%、12%、2.5%、0.4%、0.1%。服务器回放操作后给出本局概率，抽取结果和奖励在 `star_progress` 原子记账。每账号仅最新一局可抽取，开局后 10 分钟有效。试玩页只发虚拟奖励。
- 搭配图鉴的 8 套主题和 24 种混搭示例由同一套像素部件组装。确认开包时服务端扣款并入册，随后横滑撕封、向上抽卡。关闭弹窗不会丢卡。开包使用按需加载的 Three.js（MIT），缺少 WebGL 2 时回退至 Canvas 2D，另提供按钮和跳过选项。
- [小喷友的火花面板](/me/pet?tab=tasks)显示余额、任务、收入分类、已用总数与首发记录。原 `/stars` 和 `/witnesses` 链接自动跳转。首次点亮每个细分行业得 1 火花，累计 3、10、25、50、100、133 个行业各额外获得 1、2、3、5、8、13 火花。图鉴随当前直接好友更新，累计进度与已发奖励保留。
- 每日按北京时间零点重置。手动发表至少 80 字的公开原创博客得 6 火花，给另外两位作者的公开博客各写一条至少 20 字的不同评论得 4 火花，跑酷首次飞满 100 米得 4 火花。链接和标点不计字数。三项共 14 火花，常规价格下三天可抽七次。跑酷抽奖和影响力周奖另计。旧版每日奖励保留，切换当日同一项按新版总额补齐。
- 新用户登录后进入小喷友的新手任务，邀请入站先完成好友连接，带明确私信目标时优先完成原流程。完善昵称、地区和简介一次性获得 1 火花，首次保存 AI 任务再得 6 火花，已有符合条件的资料和任务在读取余额时补发。资料与 AI 任务仍在各自的页面管理。
- [AI 任务列表](/automations)同时显示 EgoHex 和外部 Agent 的任务。外部记录仅保存原始要求和计划，用户需要将生成的提示词粘贴至对应 Agent。外部任务不占用内置调度名额，平台不启动、暂停、预览或发布，移除记录也不会停止外部任务。
- 卡册按 SSR、SR、R、N 排列，可筛选已拥有的卡。32 款喷射器分别使用独立的尾迹图案。博客卡片与试飞场景共用飞行动作，越过内容时降低透明度并让出点击，离屏暂停，支持系统的减少动态效果设置。
- 影响力达到 0、30、150、600 时，周奖励基数分别为 1、2、3、4。每个北京时间自然周首次完成内容日常时，按 `min(5, ceil(基数 × 1.25 ^ (连续活跃周数 - 1)))` 发放火花。周一 0 点开始新一周，断周重新计算。火花余额不计入影响力。余额只在本人的账户和消费入口展示，公开主页仅展示影响力，不显示余额。
- 服务端将行业、里程碑、每日、每周与跑酷奖励保存在 `star_progress`，部件、抽取记录与历史消费共用 `user_pets`。旧服饰不自动折算为卡片。规则见 `src/lib/starRewards.ts`、`src/lib/jetRun.ts` 与 `src/lib/starBeast.ts`。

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
- 行业影响力 = 博客收益 + 事件首发分红 + 任务积分，都是只增不减的累计值。博客收益记在 `server/influence/ledger.ts`：他人阅读 +1、点赞 +2、分享 +2、评论 +3、背书 +5，每人每篇每种只记一次；自己、AI 角色和同手机号/邮箱的账号不计。话题影响力是话题下所有相关博客的收益之和，首发作者额外获得其中 20% 的分红。个人报告和影响力榜都用 `server/career/ranking.ts` 按影响力排名，同分并列。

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
- `src/components/` — UI（ImageSphere、IndustryAtlas、AgentInput、推荐条等）
- `server/auth/` — 手机号账号、密码、验证码（限次 + 限流）
- `server/social/` — 博客、关注、屏蔽、通知、个人主页
- `server/uploads/` — 图片上传（sharp 转 webp，存 `server/data/uploads`）
- `server/automation/` — 统一的自动化任务：用户任务与人设日报同表（automation_tasks），一个调度器、一个执行器
- `server/news/` — 人设日报的内容生成：DeepSeek 搜索 + 人设口吻改写
- `src/lib/` — 意图、打分、mock 人脉与名片
