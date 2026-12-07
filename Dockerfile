# egohex — Next.js on 阿里云 ECS（docker compose）
FROM node:22-alpine AS base
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1

FROM base AS deps
COPY package.json package-lock.json ./
COPY scripts/check-lockfile.mjs ./scripts/check-lockfile.mjs
# lockfile 里若有内网 / 私有 registry 地址，在这里就失败，而不是等到 npm ci 报 ENOTFOUND
RUN node scripts/check-lockfile.mjs
RUN npm ci

FROM base AS builder
COPY --from=deps /app/node_modules ./node_modules
COPY . .
ARG NEXT_PUBLIC_VIBE_ENABLED=false
ARG NEXT_PUBLIC_MONGODB_ENABLED=true
ENV NEXT_PUBLIC_VIBE_ENABLED=$NEXT_PUBLIC_VIBE_ENABLED
ENV NEXT_PUBLIC_MONGODB_ENABLED=$NEXT_PUBLIC_MONGODB_ENABLED
RUN npm run pwa:icons && npm run build

FROM base AS runner
ENV NODE_ENV=production
RUN addgroup -g 1001 -S nodejs && adduser -u 1001 -S nextjs -G nodejs
COPY --from=builder /app/public ./public
COPY --from=builder /app/package.json ./package.json
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/.next ./.next
COPY --from=builder /app/server ./server
COPY --from=builder /app/scripts ./scripts
RUN mkdir -p server/data && chown -R nextjs:nodejs /app
USER nextjs
EXPOSE 3000
CMD ["npm", "run", "start"]