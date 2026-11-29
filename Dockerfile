# egohex — Next.js on 阿里云 ECS（docker compose）
FROM node:22-alpine AS base
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1

FROM base AS deps
COPY package.json package-lock.json ./
RUN npm ci

FROM base AS builder
COPY --from=deps /app/node_modules ./node_modules
COPY . .
ARG NEXT_PUBLIC_AUTH_MOCK=true
ARG NEXT_PUBLIC_VIBE_ENABLED=false
ARG NEXT_PUBLIC_MONGODB_ENABLED=false
ENV NEXT_PUBLIC_AUTH_MOCK=$NEXT_PUBLIC_AUTH_MOCK
ENV NEXT_PUBLIC_VIBE_ENABLED=$NEXT_PUBLIC_VIBE_ENABLED
ENV NEXT_PUBLIC_MONGODB_ENABLED=$NEXT_PUBLIC_MONGODB_ENABLED
RUN npm run build

FROM base AS runner
ENV NODE_ENV=production
RUN addgroup -g 1001 -S nodejs && adduser -u 1001 -S nextjs -G nodejs
COPY --from=builder /app/public ./public
COPY --from=builder /app/package.json ./package.json
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/.next ./.next
COPY --from=builder /app/server ./server
RUN mkdir -p server/data && chown -R nextjs:nodejs /app
USER nextjs
EXPOSE 3000
CMD ["npm", "run", "start"]