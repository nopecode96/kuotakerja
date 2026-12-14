#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

if ! command -v docker >/dev/null 2>&1; then
  echo "Error: docker is not installed." >&2
  exit 1
fi

if ! docker compose version >/dev/null 2>&1; then
  echo "Error: docker compose plugin is not available." >&2
  exit 1
fi

if [[ "${1:-}" == "--pull" ]]; then
  echo "[deploy] Pulling latest code from git..."
  git pull --ff-only
fi

if [[ ! -f .env ]]; then
  echo "[deploy] No .env found — bootstrapping production .env from .env.example..."
  cp .env.example .env

  PG_PASS="$(openssl rand -hex 16)"
  ENC_KEY="$(openssl rand -hex 32)"
  SESS_SEC="$(openssl rand -hex 32)"
  ADM_PASS="$(openssl rand -hex 12)"
  CRON_SEC="$(openssl rand -hex 24)"
  PAY_SEC="$(openssl rand -hex 24)"

  # Escape sed replacement safely using python3 or awk/node fallback, POSIX portable
  replace_var() {
    local key="$1"
    local val="$2"
    local tmp
    tmp="$(mktemp)"
    awk -v k="$key" -v v="$val" '
      index($0, k "=") == 1 { print k "=\"" v "\""; next }
      { print }
    ' .env > "$tmp" && mv "$tmp" .env
  }

  replace_var "PORT" "3010"
  replace_var "HOSTNAME" "0.0.0.0"
  replace_var "APP_PORT" "3010"
  replace_var "POSTGRES_USER" "postgres"
  replace_var "POSTGRES_PASSWORD" "$PG_PASS"
  replace_var "POSTGRES_DB" "kuotakerja"
  replace_var "POSTGRES_PORT" "5436"
  replace_var "DATABASE_URL" "postgresql://postgres:${PG_PASS}@127.0.0.1:5436/kuotakerja?schema=public"
  replace_var "NEXT_PUBLIC_ROOT_DOMAIN" "kuotakerja.com"
  replace_var "NEXT_PUBLIC_APP_URL" "https://kuotakerja.com"
  replace_var "NEXT_PUBLIC_TENANT_URL" "https://tenant.kuotakerja.com"
  replace_var "NEXT_PUBLIC_JOBS_URL" "https://jobs.kuotakerja.com"
  replace_var "NEXT_PUBLIC_CLIENT_URL" "https://client.kuotakerja.com"
  replace_var "NEXT_PUBLIC_ADMIN_URL" "https://admin.kuotakerja.com"
  replace_var "GEMINI_MODEL" "gemini-3.5-flash-lite"
  replace_var "MOCK_WHATSAPP" "true"
  replace_var "WHATSAPP_API_VERSION" "v21.0"
  replace_var "WA_QUEUE_BATCH_DELAY_MS" "350"
  replace_var "DATA_RETENTION_DAYS" "365"
  replace_var "STORAGE_DIR" "./storage/documents"
  replace_var "TOKEN_ENCRYPTION_KEY" "$ENC_KEY"
  replace_var "AUTH_SESSION_SECRET" "$SESS_SEC"
  replace_var "ADMIN_PASSWORD" "$ADM_PASS"
  replace_var "CRON_SECRET" "$CRON_SEC"
  replace_var "PAYMENT_WEBHOOK_SECRET" "$PAY_SEC"

  echo "[deploy] Generated .env with production HTTPS subdomains and secure random secrets."
  echo "[deploy] Generated ADMIN_PASSWORD: ${ADM_PASS} (save this safely, or edit .env)."
  echo "[deploy] Reminder: Set GEMINI_API_KEY in .env when ready to enable live AI Vision OCR & Screening."
fi

# Ensure external reverse-proxy network exists so kuotakerja-app attaches cleanly
docker network inspect sistemforwarding_sf_net >/dev/null 2>&1 || docker network create sistemforwarding_sf_net

echo "[deploy] Building and starting PostgreSQL + KuotaKerja containers..."
docker compose up -d --build --wait

echo "[deploy] Active containers:"
docker compose ps

echo "[deploy] Health check on 127.0.0.1:3010:"
curl -sS -o /dev/null -w "HTTP %{http_code}\n" http://127.0.0.1:3010/
