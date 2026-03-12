FROM node:20-alpine AS base

FROM base AS deps
RUN apk add --no-cache libc6-compat
WORKDIR /app

COPY package.json package-lock.json* ./
COPY apps/agents-runner/package.json ./apps/agents-runner/
COPY packages/database/package.json ./packages/database/
COPY packages/types/package.json ./packages/types/

RUN npm ci

FROM base AS builder
WORKDIR /app

COPY --from=deps /app/node_modules ./node_modules
COPY . .

RUN npm run build --workspace=@repo/database
RUN npx prisma generate --schema=packages/database/prisma/schema.prisma
RUN npm run build --workspace=@repo/agents-runner

FROM base AS runner
WORKDIR /app

ENV NODE_ENV=production

RUN addgroup --system --gid 1001 nodejs
RUN adduser --system --uid 1001 agentuser

COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/packages/database/dist ./packages/database/dist
COPY --from=builder /app/packages/database/prisma ./packages/database/prisma
COPY --from=builder /app/apps/agents-runner/dist ./apps/agents-runner/dist
COPY --from=builder /app/apps/agents-runner/package.json ./apps/agents-runner/

USER agentuser

CMD ["node", "apps/agents-runner/dist/index.js"]
