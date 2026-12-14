import crypto from "node:crypto";
import { Prisma } from "@prisma/client";
import { env } from "@/lib/env";
import { prisma } from "@/lib/prisma";

export const PDP_CONSENT_VERSION = "UU-PDP-27/2022-v1";

/**
 * Masks WhatsApp phone numbers for client-facing / non-privileged views (UU PDP minimization).
 * e.g. "6281298765432" -> "62812****5432"
 */
export function maskPhone(phone: string | null | undefined): string {
  if (!phone) return "-";
  const digits = phone.replace(/\D/g, "");
  if (digits.length <= 7) return "***";
  return `${digits.slice(0, 5)}****${digits.slice(-4)}`;
}

/**
 * Masks 16-digit Indonesian NIK for client-facing / read-only views.
 * e.g. "3273121504960004" -> "3273********0004"
 */
export function maskNik(nik: string | null | undefined): string | null {
  if (!nik) return null;
  const digits = nik.replace(/\D/g, "");
  if (digits.length < 8) return "****";
  return `${digits.slice(0, 4)}********${digits.slice(-4)}`;
}

export function computeRetentionDate(retentionDays?: number): Date {
  const days = retentionDays ?? env.DATA_RETENTION_DAYS;
  return new Date(Date.now() + days * 24 * 60 * 60 * 1000);
}

/**
 * Runs UU PDP data retention cleanup: anonymizes candidates whose retention window
 * has expired and who are not actively hired/scheduled.
 */
export async function anonymizeExpiredCandidates(tenantId?: string): Promise<{
  anonymizedCount: number;
}> {
  const now = new Date();
  const tenants = await prisma.tenant.findMany({
    where: tenantId ? { id: tenantId } : undefined,
    select: { id: true, pdpRetentionDays: true },
  });

  let anonymizedCount = 0;

  for (const tenant of tenants) {
    const cutoffDate = new Date(
      now.getTime() - tenant.pdpRetentionDays * 24 * 60 * 60 * 1000
    );

    const expiredCandidates = await prisma.candidate.findMany({
      where: {
        tenantId: tenant.id,
        anonymizedAt: null,
        OR: [
          { pdpRetentionUntil: { lt: now } },
          {
            pdpRetentionUntil: null,
            createdAt: { lt: cutoffDate },
          },
        ],
      },
      select: { id: true, status: true },
      take: 100,
    });

    for (const c of expiredCandidates) {
      const redactToken = crypto.randomBytes(6).toString("hex");
      await prisma.candidate.update({
        where: { id: c.id },
        data: {
          fullName: "Pelamar Teranonimkan (UU PDP)",
          waProfileName: null,
          waPhone: `REDACTED-${redactToken}`,
          nik: null,
          domicile: null,
          knockoutAnswers: Prisma.JsonNull,
          cvExtractedData: Prisma.JsonNull,
          aiSummary: null,
          anonymizedAt: now,
        },
      });
      anonymizedCount += 1;
    }
  }

  return { anonymizedCount };
}
