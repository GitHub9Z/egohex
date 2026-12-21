# egohex — Next.js on 阿里云 ECS（docker compose）
FROM node:22-alpine AS base
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1

FROM base AS deps
COPY package.json package-lock.json ./
COPY scripts/check-lockfile.mjs ./scripts/check-lockfile.mjs
# lockfile 里若有内网 / 私有 registry 地址，在这里就失败，而不是等到 npm ci 报 ENOTFOUND
RUN node scripts/check-lockfile.mjs
# RegionPicker 只读 pca-code.json。让大文件和 npm 下载缓存留在这次 RUN 之内。
RUN npm ci --no-audit --no-fund && npm cache clean --force && \
    test -s node_modules/china-division/dist/pca-code.json && \
    rm -f node_modules/china-division/dist/data.sqlite node_modules/china-division/dist/villages.*

FROM deps AS builder
COPY . .
# ECS 是 scp 覆盖部署，不会删除仓库里已移除的文件。这些旧路径残留会参与 next build 的类型检查
# （例如已删的 tag/verify 路由仍引用 bumpTagLevel），在这里清掉。
RUN rm -rf app/api/profile/tag/verify src/api/tagVerify.ts server/news/scheduler.ts src/index.css \
    app/api/revenue/withdraw app/api/admin/withdrawals
ARG NEXT_PUBLIC_VIBE_ENABLED=false
ARG NEXT_PUBLIC_MONGODB_ENABLED=true
ENV NEXT_PUBLIC_VIBE_ENABLED=$NEXT_PUBLIC_VIBE_ENABLED
ENV NEXT_PUBLIC_MONGODB_ENABLED=$NEXT_PUBLIC_MONGODB_ENABLED
RUN npm run pwa:icons && npm run build && rm -rf .next/cache

# 直接复用依赖层。避免再次复制 node_modules 或用递归 chown 重写整层。
FROM deps AS runner
ENV NODE_ENV=production
RUN addgroup -g 1001 -S nodejs && adduser -u 1001 -S nextjs -G nodejs
COPY --from=builder /app/public ./public
COPY --from=builder --chown=nextjs:nodejs /app/.next ./.next
COPY --from=builder /app/server ./server
COPY --from=builder /app/scripts ./scripts
RUN mkdir -p server/data && chown nextjs:nodejs server/data
USER nextjs
EXPOSE 3000
CMD ["npm", "run", "start"]
