import crypto from "node:crypto";
import { MessageDirection, Prisma, Tenant } from "@prisma/client";
import { decryptSecret } from "@/lib/crypto";
import { env, getWaAppSecret } from "@/lib/env";
import { prisma } from "@/lib/prisma";

/**
 * Normalizes Indonesian/international phone numbers to digits-only format (e.g. 6281234567890).
 */
export function normalizeWaPhone(rawPhone: string): string {
  const digits = rawPhone.replace(/\D/g, "");
  if (!digits) return "";
  if (digits.startsWith("0")) {
    return `62${digits.slice(1)}`;
  }
  return digits;
}

/**
 * Extracts the first campaign hashtag code (e.g. #SATPAM-BDG) from an inbound message.
 */
export function extractProjectCode(messageText: string): string | null {
  const match = messageText.match(/#[A-Za-z0-9][A-Za-z0-9_-]{1,31}/);
  return match ? match[0].toUpperCase() : null;
}

/**
 * Builds a wa.me deep link pre-filled with the project's unique campaign code.
 */
export function buildWaMeLink(waDisplayNumber: string, projectCode: string): string {
  const cleanNumber = normalizeWaPhone(waDisplayNumber);
  const cleanCode = projectCode.startsWith("#") ? projectCode : `#${projectCode}`;
  const prefill = `Halo, saya ingin melamar untuk lowongan ${cleanCode}`;
  return `https://wa.me/${cleanNumber}?text=${encodeURIComponent(prefill)}`;
}

/**
 * Verifies Meta X-Hub-Signature-256 header using HMAC-SHA256 with env.WA_APP_SECRET.
 * In MOCK_WHATSAPP=true mode, skips Meta HMAC check for local simulator testing.
 */
export function verifyMetaWebhookSignature(
  rawBody: string,
  signatureHeader: string | null
): boolean {
  if (env.MOCK_WHATSAPP) {
    return true;
  }

  const appSecret = getWaAppSecret();
  if (!signatureHeader || !signatureHeader.startsWith("sha256=")) {
    return false;
  }

  const expected =
    "sha256=" +
    crypto.createHmac("sha256", appSecret).update(rawBody).digest("hex");

  const sigBuf = Buffer.from(signatureHeader);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(sigBuf, expBuf);
}

export async function recordInboundWhatsAppMessage(params: {
  tenantId: string;
  candidateId?: string | null;
  waPhone: string;
  waMessageId?: string | null;
  body: string;
  metadata?: Prisma.InputJsonValue;
}) {
  return prisma.whatsAppMessage.create({
    data: {
      tenantId: params.tenantId,
      candidateId: params.candidateId ?? null,
      direction: MessageDirection.INBOUND,
      waPhone: normalizeWaPhone(params.waPhone),
      waMessageId: params.waMessageId ?? null,
      body: params.body,
      metadata: params.metadata ?? Prisma.JsonNull,
    },
  });
}

type TenantCredentials = Pick<
  Tenant,
  "id" | "name" | "waPhoneNumberId" | "waAccessToken"
>;

export type SendWhatsAppResult = {
  ok: boolean;
  mocked: boolean;
  waMessageId: string | null;
  error?: string;
  messageLogId: string;
};

async function dispatchMetaPayload(params: {
  tenant: TenantCredentials;
  candidateId?: string | null;
  toPhone: string;
  bodyForLog: string;
  payload: Record<string, unknown>;
  extraMetadata?: Record<string, unknown>;
}): Promise<SendWhatsAppResult> {
  const normalizedPhone = normalizeWaPhone(params.toPhone);

  if (env.MOCK_WHATSAPP) {
    const mockMessageId = `mock_${crypto.randomUUID()}`;
    const log = await prisma.whatsAppMessage.create({
      data: {
        tenantId: params.tenant.id,
        candidateId: params.candidateId ?? null,
        direction: MessageDirection.OUTBOUND,
        waPhone: normalizedPhone,
        waMessageId: mockMessageId,
        deliveryStatus: "DELIVERED",
        body: params.bodyForLog,
        metadata: {
          ...(params.extraMetadata ?? {}),
          mocked: true,
          status: "simulated",
          phoneNumberId: params.tenant.waPhoneNumberId,
        } as Prisma.InputJsonValue,
      },
    });

    return {
      ok: true,
      mocked: true,
      waMessageId: mockMessageId,
      messageLogId: log.id,
    };
  }

  if (!params.tenant.waAccessToken) {
    const errorMsg =
      "Tenant waAccessToken is missing while MOCK_WHATSAPP is false.";
    const log = await prisma.whatsAppMessage.create({
      data: {
        tenantId: params.tenant.id,
        candidateId: params.candidateId ?? null,
        direction: MessageDirection.OUTBOUND,
        waPhone: normalizedPhone,
        waMessageId: null,
        deliveryStatus: "FAILED",
        body: params.bodyForLog,
        metadata: {
          ...(params.extraMetadata ?? {}),
          mocked: false,
          status: "failed",
          deliveryError: errorMsg,
        } as Prisma.InputJsonValue,
      },
    });

    return {
      ok: false,
      mocked: false,
      waMessageId: null,
      error: errorMsg,
      messageLogId: log.id,
    };
  }

  const accessToken = decryptSecret(params.tenant.waAccessToken);
  const endpoint = `https://graph.facebook.com/${env.WHATSAPP_API_VERSION}/${params.tenant.waPhoneNumberId}/messages`;

  try {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(params.payload),
    });

    const resJson = (await response.json().catch(() => ({}))) as {
      messages?: Array<{ id?: string }>;
      error?: { message?: string };
    };

    const waMessageId = resJson.messages?.[0]?.id ?? null;
    const errorMessage = !response.ok
      ? resJson.error?.message || `Meta API HTTP ${response.status}`
      : undefined;

    const log = await prisma.whatsAppMessage.create({
      data: {
        tenantId: params.tenant.id,
        candidateId: params.candidateId ?? null,
        direction: MessageDirection.OUTBOUND,
        waPhone: normalizedPhone,
        waMessageId,
        deliveryStatus: response.ok ? "SENT" : "FAILED",
        body: params.bodyForLog,
        metadata: {
          ...(params.extraMetadata ?? {}),
          mocked: false,
          status: response.ok ? "sent" : "failed",
          httpStatus: response.status,
          ...(errorMessage ? { deliveryError: errorMessage } : {}),
        } as Prisma.InputJsonValue,
      },
    });

    return {
      ok: response.ok,
      mocked: false,
      waMessageId,
      error: errorMessage,
      messageLogId: log.id,
    };
  } catch (err) {
    const errorMessage =
      err instanceof Error ? err.message : "Network error calling Meta Graph API";
    const log = await prisma.whatsAppMessage.create({
      data: {
        tenantId: params.tenant.id,
        candidateId: params.candidateId ?? null,
        direction: MessageDirection.OUTBOUND,
        waPhone: normalizedPhone,
        waMessageId: null,
        deliveryStatus: "FAILED",
        body: params.bodyForLog,
        metadata: {
          ...(params.extraMetadata ?? {}),
          mocked: false,
          status: "failed",
          deliveryError: errorMessage,
        } as Prisma.InputJsonValue,
      },
    });

    return {
      ok: false,
      mocked: false,
      waMessageId: null,
      error: errorMessage,
      messageLogId: log.id,
    };
  }
}

/**
 * Sends a multi-tenant WhatsApp text message (or logs a simulated outbound message when MOCK_WHATSAPP=true).
 */
export async function sendWhatsAppText(params: {
  tenant: TenantCredentials;
  candidateId?: string | null;
  toPhone: string;
  body: string;
}): Promise<SendWhatsAppResult> {
  const normalizedPhone = normalizeWaPhone(params.toPhone);

  return dispatchMetaPayload({
    tenant: params.tenant,
    candidateId: params.candidateId,
    toPhone: normalizedPhone,
    bodyForLog: params.body,
    extraMetadata: { messageType: "text" },
    payload: {
      messaging_product: "whatsapp",
      recipient_type: "individual",
      to: normalizedPhone,
      type: "text",
      text: {
        preview_url: true,
        body: params.body,
      },
    },
  });
}

/**
 * Sends a multi-tenant Meta WhatsApp template message (used for 24h+ outreach/reminders).
 */
export async function sendWhatsAppTemplate(params: {
  tenant: TenantCredentials;
  candidateId?: string | null;
  toPhone: string;
  templateName: string;
  languageCode: string;
  components?: Array<Record<string, unknown>>;
  renderedPreview: string;
}): Promise<SendWhatsAppResult> {
  const normalizedPhone = normalizeWaPhone(params.toPhone);

  return dispatchMetaPayload({
    tenant: params.tenant,
    candidateId: params.candidateId,
    toPhone: normalizedPhone,
    bodyForLog: params.renderedPreview,
    extraMetadata: {
      messageType: "template",
      templateName: params.templateName,
      languageCode: params.languageCode,
    },
    payload: {
      messaging_product: "whatsapp",
      recipient_type: "individual",
      to: normalizedPhone,
      type: "template",
      template: {
        name: params.templateName,
        language: { code: params.languageCode },
        ...(params.components ? { components: params.components } : {}),
      },
    },
  });
}

// ============================================================================
// INDONESIAN MESSAGE BUILDERS
// ============================================================================

export function buildMagicLinkMessage(params: {
  agencyName: string;
  candidateName?: string | null;
  projectTitle: string;
  projectCode: string;
  magicLinkUrl: string;
}): string {
  const greeting = params.candidateName ? `Halo ${params.candidateName},` : "Halo,";
  return [
    `${greeting} terima kasih telah menghubungi *${params.agencyName}* untuk lowongan *${params.projectTitle}* (${params.projectCode}).`,
    "",
    "Silakan lengkapi screening singkat, unggah dokumen wajib, dan pilih jadwal interview melalui tautan pribadi Anda berikut ini (tanpa perlu login):",
    params.magicLinkUrl,
    "",
    "Mohon segera diisi sebelum kuota jadwal interview penuh.",
  ].join("\n");
}

function formatWibDateTime(date: Date): string {
  return new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(date);
}

export function buildInterviewConfirmationMessage(params: {
  agencyName: string;
  candidateName?: string | null;
  projectTitle: string;
  startTime: Date;
  endTime: Date;
  locationOrLink?: string | null;
  interviewerName?: string | null;
}): string {
  const name = params.candidateName || "Kandidat";
  const startStr = formatWibDateTime(params.startTime);
  const endTimeOnly = new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(params.endTime);

  return [
    `Selamat *${name}*! Dokumen Anda untuk posisi *${params.projectTitle}* (${params.agencyName}) telah terverifikasi.`,
    "",
    "*Jadwal Interview Anda:*",
    `Waktu: ${startStr} - ${endTimeOnly} WIB`,
    params.locationOrLink ? `Lokasi/Link: ${params.locationOrLink}` : null,
    params.interviewerName ? `Pewawancara: ${params.interviewerName}` : null,
    "",
    "Harap hadir 15 menit lebih awal dan membawa dokumen asli. Terima kasih!",
  ]
    .filter((line): line is string => line !== null)
    .join("\n");
}

export function buildInterviewReminderMessage(params: {
  agencyName: string;
  candidateName?: string | null;
  projectTitle: string;
  startTime: Date;
  locationOrLink?: string | null;
  hoursBefore: 24 | 3;
}): string {
  const name = params.candidateName || "Kandidat";
  const timeStr = formatWibDateTime(params.startTime);
  const windowLabel =
    params.hoursBefore === 24 ? "besok (H-1)" : "dalam 3 jam ke depan";

  return [
    `Pengingat Interview (${windowLabel}) - *${params.agencyName}*`,
    "",
    `Halo ${name}, Anda terjadwal interview untuk posisi *${params.projectTitle}*:`,
    `Waktu: ${timeStr} WIB`,
    params.locationOrLink ? `Lokasi/Link: ${params.locationOrLink}` : null,
    "",
    "Pastikan Anda hadir tepat waktu. Sampai jumpa!",
  ]
    .filter((line): line is string => line !== null)
    .join("\n");
}
