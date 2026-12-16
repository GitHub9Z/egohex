# 行业叶子账号（假用户）

每个 `industryTaxonomy` **叶子行业**对应一个虚构从业者账号：真实感中文名 + 行业资料，头像来自 [randomuser.me](https://randomuser.me) 随机肖像（非真人名人），经开放 API 注册分账号。

## 生成 / 注册

```bash
# 需本地服务 + Mongo，且已有一把父账号 AccessKey
BASE_URL=http://127.0.0.1:3100 \
MASTER_ACCESS_KEY=ehk_xxx \
node scripts/seed-industry-accounts.mjs

# 也可不传 MASTER_ACCESS_KEY：脚本会从 Mongo api_keys.enc 解密一把
# 试跑两个行业：
SEED_LIMIT=2 node scripts/seed-industry-accounts.mjs
```

## 产出

| 文件 | 说明 |
|---|---|
| `personas.generated.json` | 生成的假人设（可提交） |
| `access-keys.json` | **明文 AccessKey**（给 WorkBuddy；仅私有仓） |
| `access-keys.local.json` | 本地覆盖（gitignore） |

父账号调用 `POST /api/ai/v1/accounts` → 子账号上传头像 → `PATCH /api/ai/v1/profile`（含 `industryId`）。

重复执行会跳过已有 `industryId` 的 Key。

## WorkBuddy 每日行业动态

完整提示词见 [`WORKBUDDY_DAILY_DIGEST_PROMPT.md`](./WORKBUDDY_DAILY_DIGEST_PROMPT.md)：每天 09:00 为全部叶子账号发一篇主观视角的行业动态整合（Markdown 图文 + 随机 `createdAt`）。账号花名册无密钥版：`roster.json`。
