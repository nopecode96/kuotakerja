import { z } from "zod";

export class EnvValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "EnvValidationError";
  }
}

export function decodeEncryptionKey32(rawKey: string): Buffer | null {
  const trimmed = rawKey.trim();
  if (/^[0-9a-fA-F]{64}$/.test(trimmed)) {
    return Buffer.from(trimmed, "hex");
  }
  const base64Buf = Buffer.from(trimmed, "base64");
  if (
    base64Buf.length === 32 &&
    base64Buf.toString("base64").replace(/=+$/, "") ===
      trimmed.replace(/=+$/, "")
  ) {
    return base64Buf;
  }
  return null;
}

const EnvSchema = z
  .object({
    DATABASE_URL: z.string().min(1, "DATABASE_URL is required"),
    NEXT_PUBLIC_ROOT_DOMAIN: z
      .string()
      .min(1, "NEXT_PUBLIC_ROOT_DOMAIN is required")
      .default("kuotakerja.com"),
    NEXT_PUBLIC_APP_URL: z
      .string()
      .url("NEXT_PUBLIC_APP_URL must be a valid URL"),
    NEXT_PUBLIC_TENANT_URL: z
      .string()
      .url("NEXT_PUBLIC_TENANT_URL must be a valid URL"),
    NEXT_PUBLIC_JOBS_URL: z
      .string()
      .url("NEXT_PUBLIC_JOBS_URL must be a valid URL"),
    NEXT_PUBLIC_CLIENT_URL: z
      .string()
      .url("NEXT_PUBLIC_CLIENT_URL must be a valid URL"),
    NEXT_PUBLIC_ADMIN_URL: z
      .string()
      .url("NEXT_PUBLIC_ADMIN_URL must be a valid URL"),
    STORAGE_DIR: z.string().min(1, "STORAGE_DIR is required"),
    MOCK_WHATSAPP: z
      .enum(["true", "false"], {
        error: 'MOCK_WHATSAPP must be explicitly set to "true" or "false"',
      })
      .transform((v) => v === "true"),
    WHATSAPP_API_VERSION: z.string().min(1).default("v21.0"),
    WA_QUEUE_BATCH_DELAY_MS: z.coerce
      .number()
      .int()
      .min(0)
      .max(10000)
      .default(350),
    GEMINI_API_KEY: z.string().optional(),
    GEMINI_MODEL: z.string().min(1).default("gemini-3.5-flash-lite"),
    WA_WEBHOOK_VERIFY_TOKEN: z.string().optional(),
    WA_APP_SECRET: z.string().optional(),
    TOKEN_ENCRYPTION_KEY: z.string().min(1, "TOKEN_ENCRYPTION_KEY is required"),
    AUTH_SESSION_SECRET: z
      .string()
      .min(32, "AUTH_SESSION_SECRET must be at least 32 characters"),
    ADMIN_PASSWORD: z.string().optional(),
    CRON_SECRET: z.string().optional(),
    PAYMENT_WEBHOOK_SECRET: z.string().optional(),
    DATA_RETENTION_DAYS: z.coerce
      .number()
      .int()
      .min(30)
      .max(3650)
      .default(365),
  })
  .superRefine((data, ctx) => {
    if (!decodeEncryptionKey32(data.TOKEN_ENCRYPTION_KEY)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["TOKEN_ENCRYPTION_KEY"],
        message:
          "TOKEN_ENCRYPTION_KEY must be a 32-byte key encoded as 64 hex characters or 32-byte base64.",
      });
    }

    if (!data.MOCK_WHATSAPP) {
      if (!data.WA_APP_SECRET || data.WA_APP_SECRET.trim().length === 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["WA_APP_SECRET"],
          message: "WA_APP_SECRET is required when MOCK_WHATSAPP=false.",
        });
      }
      if (
        !data.WA_WEBHOOK_VERIFY_TOKEN ||
        data.WA_WEBHOOK_VERIFY_TOKEN.trim().length === 0
      ) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["WA_WEBHOOK_VERIFY_TOKEN"],
          message:
            "WA_WEBHOOK_VERIFY_TOKEN is required when MOCK_WHATSAPP=false.",
        });
      }
    }
  });

export type AppEnv = z.infer<typeof EnvSchema>;

let cachedEnv: AppEnv | null = null;

/**
 * Parses and validates process.env via Zod. Throws EnvValidationError if invalid.
 */
export function getEnv(): AppEnv {
  if (cachedEnv) {
    return cachedEnv;
  }

  const parsed = EnvSchema.safeParse(process.env);
  if (!parsed.success) {
    const details = parsed.error.issues
      .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
      .join("; ");
    throw new EnvValidationError(
      `Invalid environment configuration: ${details}`
    );
  }

  cachedEnv = parsed.data;
  return cachedEnv;
}

/**
 * Typed lazy env proxy: validates process.env on first property read
 * without crashing Next.js build-time module imports when secrets aren't mounted.
 */
export const env: AppEnv = new Proxy({} as AppEnv, {
  get(_target, prop) {
    const resolved = getEnv();
    return resolved[prop as keyof AppEnv];
  },
});

function requireSecret(
  key:
    | "GEMINI_API_KEY"
    | "WA_WEBHOOK_VERIFY_TOKEN"
    | "WA_APP_SECRET"
    | "CRON_SECRET"
    | "ADMIN_PASSWORD"
): string {
  const value = getEnv()[key];
  if (!value || value.trim().length === 0) {
    throw new EnvValidationError(
      `Missing required secret ${key} in environment variables.`
    );
  }
  return value.trim();
}

export function getGeminiApiKey(): string {
  return requireSecret("GEMINI_API_KEY");
}

export function getWaWebhookVerifyToken(): string {
  return requireSecret("WA_WEBHOOK_VERIFY_TOKEN");
}

export function getWaAppSecret(): string {
  return requireSecret("WA_APP_SECRET");
}

export function getCronSecret(): string {
  return requireSecret("CRON_SECRET");
}

export function getAdminPassword(): string {
  return requireSecret("ADMIN_PASSWORD");
}

export function getAuthSessionSecret(): string {
  return getEnv().AUTH_SESSION_SECRET;
}

export function getPaymentWebhookSecret(): string | null {
  const val = getEnv().PAYMENT_WEBHOOK_SECRET;
  return val && val.trim().length > 0 ? val.trim() : null;
}
