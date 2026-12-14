import crypto from "node:crypto";
import { CandidateStatus, Prisma, ProjectStatus } from "@prisma/client";
import {
  deductScreeningCredit,
  InsufficientCreditsError,
} from "@/lib/credits";
import { buildJobsMagicLink, type HeaderReader } from "@/lib/domains";
import { prisma } from "@/lib/prisma";
import { matchIndonesianRegionFromText } from "@/lib/regions";
import {
  buildMagicLinkMessage,
  extractProjectCode,
  normalizeWaPhone,
  recordInboundWhatsAppMessage,
  sendWhatsAppText,
} from "@/lib/whatsapp";

function isUniqueConstraintError(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === "P2002"
  );
}

export type ProcessInboundMessageInput = {
  phoneNumberId: string;
  waPhone: string;
  waProfileName?: string | null;
  waMessageId?: string | null;
  messageBody: string;
  rawPayload?: Prisma.InputJsonValue;
  requestHeaders?: HeaderReader;
};

export type ProcessInboundMessageResult =
  | {
      ok: true;
      ignored: true;
      reason: string;
    }
  | {
      ok: true;
      ignored?: false;
      deduplicated?: boolean;
      matchedProject?: boolean;
      creditExhausted?: boolean;
      tenantId: string;
      projectId?: string;
      projectCode?: string;
      candidateId?: string;
      magicLinkToken?: string;
      magicLinkUrl?: string;
      creditDeducted?: boolean;
      creditBalanceAfter?: number;
      outboundMessageLogId?: string;
    };

/**
 * Core multi-tenant inbound WhatsApp pipeline shared by Meta webhook & local DB simulator.
 * Resolves real Tenant + Project from PostgreSQL, enforces atomic 1-credit-per-applicant-per-project,
 * creates/reuses Candidate + magicLinkToken, and sends 1 WhatsApp Magic Link reply.
 */
export async function processInboundWhatsAppMessage(
  input: ProcessInboundMessageInput
): Promise<ProcessInboundMessageResult> {
  const waPhone = normalizeWaPhone(input.waPhone);
  if (!waPhone) {
    return { ok: true, ignored: true, reason: "INVALID_PHONE" };
  }

  const tenant = await prisma.tenant.findUnique({
    where: { waPhoneNumberId: input.phoneNumberId },
  });

  if (!tenant) {
    return { ok: true, ignored: true, reason: "TENANT_NOT_FOUND" };
  }

  if (input.waMessageId) {
    const duplicate = await prisma.whatsAppMessage.findFirst({
      where: {
        tenantId: tenant.id,
        waMessageId: input.waMessageId,
        direction: "INBOUND",
      },
      select: { id: true },
    });

    if (duplicate) {
      return {
        ok: true,
        deduplicated: true,
        tenantId: tenant.id,
      };
    }
  }

  const activeProjects = await prisma.project.findMany({
    where: {
      tenantId: tenant.id,
      status: ProjectStatus.ACTIVE,
    },
    orderBy: { createdAt: "desc" },
  });

  const extractedCode = extractProjectCode(input.messageBody);
  const upperBody = input.messageBody.toUpperCase();

  const matchedProject =
    activeProjects.find(
      (p) => extractedCode && p.code.toUpperCase() === extractedCode
    ) ??
    activeProjects.find((p) => {
      const bareCode = p.code.replace(/^#/, "").toUpperCase();
      return upperBody.includes(bareCode);
    });

  if (!matchedProject) {
    await recordInboundWhatsAppMessage({
      tenantId: tenant.id,
      waPhone,
      waMessageId: input.waMessageId,
      body: input.messageBody,
      metadata: input.rawPayload,
    });

    const availableList =
      activeProjects.length > 0
        ? activeProjects.map((p) => `• *${p.code}* — ${p.title}`).join("\n")
        : "Saat ini belum ada lowongan aktif.";

    const helpText = [
      `Halo${input.waProfileName ? ` ${input.waProfileName}` : ""}, terima kasih telah menghubungi *${tenant.name}*.`,
      "",
      "Mohon sertakan kode lowongan pada pesan Anda. Lowongan aktif saat ini:",
      availableList,
    ].join("\n");

    const outbound = await sendWhatsAppText({
      tenant,
      toPhone: waPhone,
      body: helpText,
    });

    return {
      ok: true,
      matchedProject: false,
      tenantId: tenant.id,
      creditBalanceAfter: tenant.creditBalance,
      outboundMessageLogId: outbound.messageLogId,
    };
  }

  // Check if applicant already exists for this project (1 unique applicant per project = 1 credit)
  let candidate = await prisma.candidate.findUnique({
    where: {
      projectId_waPhone: {
        projectId: matchedProject.id,
        waPhone,
      },
    },
  });

  let creditDeducted = false;
  let creditBalanceAfter = tenant.creditBalance;

  const shouldIssueNewApplication =
    !candidate ||
    (candidate.status === CandidateStatus.PENDING_SCREENING &&
      !candidate.magicLinkToken);

  if (shouldIssueNewApplication) {
    try {
      const deduction = await deductScreeningCredit({
        tenantId: tenant.id,
        projectId: matchedProject.id,
        candidateId: candidate?.id ?? null,
        waPhone,
        description: `Screening ${waPhone} untuk ${matchedProject.code}`,
      });

      creditDeducted = !deduction.alreadyDeducted;
      creditBalanceAfter = deduction.balanceAfter;

      const token =
        candidate?.magicLinkToken ||
        crypto.randomBytes(24).toString("base64url");
      const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000); // 7 days

      if (!candidate) {
        const waMatchedRegion = await matchIndonesianRegionFromText(
          input.messageBody
        );
        try {
          candidate = await prisma.candidate.create({
            data: {
              tenantId: tenant.id,
              projectId: matchedProject.id,
              waPhone,
              waProfileName: input.waProfileName ?? null,
              domicile: waMatchedRegion?.locationLabel ?? null,
              domicileProvinceId: waMatchedRegion?.provinceId ?? null,
              domicileRegencyId: waMatchedRegion?.regencyId ?? null,
              domicileDistrictId: waMatchedRegion?.districtId ?? null,
              magicLinkToken: token,
              magicLinkExpiresAt: expiresAt,
              status: CandidateStatus.PENDING_SCREENING,
            },
          });
        } catch (createErr) {
          if (!isUniqueConstraintError(createErr)) {
            throw createErr;
          }
          // Concurrent request won creation; read the winning Candidate with its intact magicLinkToken
          candidate = await prisma.candidate.findUniqueOrThrow({
            where: {
              projectId_waPhone: {
                projectId: matchedProject.id,
                waPhone,
              },
            },
          });
        }
      } else if (!candidate.magicLinkToken) {
        candidate = await prisma.candidate.update({
          where: { id: candidate.id },
          data: {
            magicLinkToken: token,
            magicLinkExpiresAt: expiresAt,
          },
        });
      }

      if (deduction.ledger && !deduction.ledger.candidateId) {
        await prisma.creditLedger.update({
          where: { id: deduction.ledger.id },
          data: { candidateId: candidate.id },
        });
      }
    } catch (error) {
      if (error instanceof InsufficientCreditsError) {
        await recordInboundWhatsAppMessage({
          tenantId: tenant.id,
          waPhone,
          waMessageId: input.waMessageId,
          body: input.messageBody,
          metadata: input.rawPayload,
        });

        const quotaMsg = `Mohon maaf${input.waProfileName ? ` ${input.waProfileName}` : ""}, pendaftaran otomatis untuk *${matchedProject.title}* (${tenant.name}) sedang ditutup sementara karena kuota verifikasi habis. Silakan hubungi tim rekrutmen kami.`;
        const outbound = await sendWhatsAppText({
          tenant,
          toPhone: waPhone,
          body: quotaMsg,
        });

        return {
          ok: true,
          matchedProject: true,
          creditExhausted: true,
          tenantId: tenant.id,
          projectId: matchedProject.id,
          projectCode: matchedProject.code,
          creditBalanceAfter: error.currentBalance,
          outboundMessageLogId: outbound.messageLogId,
        };
      }
      throw error;
    }
  }

  // Persist inbound message linked to candidate
  await recordInboundWhatsAppMessage({
    tenantId: tenant.id,
    candidateId: candidate!.id,
    waPhone,
    waMessageId: input.waMessageId,
    body: input.messageBody,
    metadata: input.rawPayload,
  });

  const magicLinkUrl = buildJobsMagicLink(
    candidate!.magicLinkToken,
    input.requestHeaders
  );

  const replyText = buildMagicLinkMessage({
    agencyName: tenant.name,
    candidateName: candidate!.fullName ?? candidate!.waProfileName,
    projectTitle: matchedProject.title,
    projectCode: matchedProject.code,
    magicLinkUrl,
  });

  const outbound = await sendWhatsAppText({
    tenant,
    candidateId: candidate!.id,
    toPhone: waPhone,
    body: replyText,
  });

  return {
    ok: true,
    matchedProject: true,
    creditExhausted: false,
    tenantId: tenant.id,
    projectId: matchedProject.id,
    projectCode: matchedProject.code,
    candidateId: candidate!.id,
    magicLinkToken: candidate!.magicLinkToken,
    magicLinkUrl,
    creditDeducted,
    creditBalanceAfter,
    outboundMessageLogId: outbound.messageLogId,
  };
}
