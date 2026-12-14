# syntax=docker/dockerfile:1

FROM node:22-alpine AS base
RUN apk add --no-cache openssl libc6-compat
WORKDIR /app

# 1. Install full dependencies for building
FROM base AS deps
COPY package.json package-lock.json ./
COPY prisma ./prisma
RUN npm ci

# 2. Build Next.js standalone bundle
FROM base AS builder
COPY --from=deps /app/node_modules ./node_modules
COPY . .

ARG NEXT_PUBLIC_ROOT_DOMAIN=kuotakerja.com
ARG NEXT_PUBLIC_APP_URL=https://kuotakerja.com
ARG NEXT_PUBLIC_TENANT_URL=https://tenant.kuotakerja.com
ARG NEXT_PUBLIC_JOBS_URL=https://jobs.kuotakerja.com
ARG NEXT_PUBLIC_CLIENT_URL=https://client.kuotakerja.com
ARG NEXT_PUBLIC_ADMIN_URL=https://admin.kuotakerja.com

ENV NEXT_PUBLIC_ROOT_DOMAIN=${NEXT_PUBLIC_ROOT_DOMAIN}
ENV NEXT_PUBLIC_APP_URL=${NEXT_PUBLIC_APP_URL}
ENV NEXT_PUBLIC_TENANT_URL=${NEXT_PUBLIC_TENANT_URL}
ENV NEXT_PUBLIC_JOBS_URL=${NEXT_PUBLIC_JOBS_URL}
ENV NEXT_PUBLIC_CLIENT_URL=${NEXT_PUBLIC_CLIENT_URL}
ENV NEXT_PUBLIC_ADMIN_URL=${NEXT_PUBLIC_ADMIN_URL}
ENV NEXT_TELEMETRY_DISABLED=1

RUN npx prisma generate
RUN npm run build

# 3. Minimal CLI deps for runtime prisma db push, seed, and region CLI scripts
FROM base AS cli-deps
WORKDIR /cli
RUN npm init -y >/dev/null 2>&1 && npm install --no-audit --no-fund prisma@6.19.3 @prisma/client@6.19.3 tsx@4.23.16 zod@4.6.7 dotenv

# 4. Production runtime image
FROM base AS runner
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV PORT=3010
ENV HOSTNAME=0.0.0.0
ENV STORAGE_DIR=/app/storage/documents

RUN addgroup --system --gid 1001 nodejs && \
    adduser --system --uid 1001 nextjs && \
    mkdir -p /app/storage/documents && \
    chown -R nextjs:nodejs /app

COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static
COPY --from=builder --chown=nextjs:nodejs /app/public ./public
COPY --from=builder --chown=nextjs:nodejs /app/prisma ./prisma
COPY --from=builder --chown=nextjs:nodejs /app/scripts ./scripts
COPY --from=builder --chown=nextjs:nodejs /app/src/lib ./src/lib
COPY --from=builder --chown=nextjs:nodejs /app/tsconfig.json ./tsconfig.json
COPY --from=builder --chown=nextjs:nodejs /app/package.json ./package.json
COPY --from=cli-deps --chown=nextjs:nodejs /cli/node_modules ./node_modules
COPY --from=builder --chown=nextjs:nodejs /app/node_modules/.prisma ./node_modules/.prisma
COPY --chown=nextjs:nodejs docker-entrypoint.sh ./docker-entrypoint.sh
RUN chmod +x ./docker-entrypoint.sh

USER nextjs
EXPOSE 3010

CMD ["./docker-entrypoint.sh"]
