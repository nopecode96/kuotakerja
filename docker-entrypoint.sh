#!/bin/sh
set -eu

echo "[entrypoint] Syncing Prisma schema with PostgreSQL..."
npx prisma db push --skip-generate --accept-data-loss

echo "[entrypoint] Running idempotent seed..."
npx prisma db seed

echo "[entrypoint] Starting KuotaKerja server on ${HOSTNAME:-0.0.0.0}:${PORT:-3010}..."
exec node server.js
