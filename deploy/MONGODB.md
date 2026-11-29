# MongoDB + 真实短信

## 架构

| 数据 | 集合 |
|------|------|
| 用户 / 会话 | `users`, `sessions` |
| 短信 OTP | `otp_codes` |
| 名片 | `user_cards` |
| 检索记录 | `searches` |

配置 `MONGODB_URI` 后自动走 Mongo；未配置则回退 `server/data/accounts.json` + 内存 OTP（开发用）。

## 环境变量

见仓库根目录 `.env.example`。

生产建议：

```env
NEXT_PUBLIC_AUTH_MOCK=false
NEXT_PUBLIC_MONGODB_ENABLED=true
MONGODB_URI=mongodb://mongo:27017/egohex
AUTH_SHOW_SMS_CODE=false
SMS_PROVIDER=tencent
```

## 腾讯云短信

1. [短信控制台](https://console.cloud.tencent.com/smsv2) 创建签名、模板（模板变量仅为验证码 `{1}`）。
2. [API 密钥](https://console.cloud.tencent.com/cam/capi) 创建 `SecretId` / `SecretKey`。
3. 填入 `TENCENT_SMS_*` 环境变量。

## 本地 Docker

```bash
docker compose up -d mongo
# .env.local 中 MONGODB_URI=mongodb://127.0.0.1:27017/egohex
```

## 线上 ECS

- 可使用腾讯云 MongoDB 副本集 URI，或轻量机自建 `mongo` 容器（`docker-compose` 已带 `mongo` 服务）。
- 证书与 `web` 同机时，`MONGODB_URI` 写在 `/opt/egohex/.env`，**不要提交仓库**。