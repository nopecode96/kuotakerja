import crypto from "node:crypto";
import { AttendanceStatus, CandidateStatus, SlotStatus } from "@prisma/client";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { evaluateCandidateProfileWithAi } from "@/lib/gemini";
import { computeRetentionDate, PDP_CONSENT_VERSION } from "@/lib/pdp";
import { prisma } from "@/lib/prisma";
import {
  computeCandidateLocationMatch,
  matchIndonesianRegionFromText,
  resolveLocationSelectionList,
  resolveRegionSelection,
} from "@/lib/regions";
import {
  evaluateKnockoutQuestions,
  parseKnockoutQuestions,
} from "@/lib/screening";
import {
  buildInterviewConfirmationMessage,
  sendWhatsAppText,
} from "@/lib/whatsapp";

const ApplyPostSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("SUBMIT_KNOCKOUT"),
    fullName: z.string().trim().min(2, "Nama lengkap minimal 2 karakter"),
    domicile: z.string().trim().optional(),
    domicileProvinceId: z.string().trim().optional(),
    domicileRegencyId: z.string().trim().optional(),
    domicileDistrictId: z.string().trim().optional(),
    pdpConsentAccepted: z.boolean().optional(),
    preferredLocations: z
      .array(
        z.object({
          provinceId: z.string().trim().min(1),
          regencyId: z.string().trim().nullable().optional(),
          districtId: z.string().trim().nullable().optional(),
        })
      )
      .max(10)
      .optional(),
    answers: z.record(
      z.string(),
      z.union([z.string(), z.number(), z.boolean()])
    ),
  }),
  z.object({
    action: z.literal("BOOK_SLOT"),
    slotId: z.string().min(1, "Slot jadwal wajib dipilih"),
  }),
]);

class SlotUnavailableError extends Error {
  constructor() {
    super("Slot wawancara sudah dipilih kandidat lain atau tidak tersedia.");
    this.name = "SlotUnavailableError";
  }
}

async function loadCandidateByToken(token: string) {
  return prisma.candidate.findUnique({
    where: { magicLinkToken: token },
    include: {
      tenant: {
        select: {
          id: true,
          name: true,
          waPhoneNumberId: true,
          waDisplayNumber: true,
          waAccessToken: true,
          pdpRetentionDays: true,
        },
      },
      project: {
        select: {
          id: true,
          code: true,
          title: true,
          category: true,
          clientName: true,
          location: true,
          provinceId: true,
          regencyId: true,
          description: true,
          status: true,
          knockoutQuestions: true,
          requiredDocuments: true,
          placementLocations: {
            select: { provinceId: true, regencyId: true },
          },
        },
      },
      documents: {
        orderBy: { createdAt: "asc" },
        select: {
          id: true,
          type: true,
          verificationStatus: true,
          isReadable: true,
          detectedType: true,
          typeMatches: true,
          expiryDate: true,
          isExpired: true,
          extractedData: true,
          aiFailureReason: true,
          verifiedAt: true,
          updatedAt: true,
        },
      },
      interviewSlot: {
        select: {
          id: true,
          startTime: true,
          endTime: true,
          locationOrLink: true,
          interviewerName: true,
          status: true,
          bookedAt: true,
          attendanceStatus: true,
          qrCheckinToken: true,
          checkedInAt: true,
        },
      },
    },
  });
}

function isTokenExpired(magicLinkExpiresAt: Date | null): boolean {
  return magicLinkExpiresAt !== null && magicLinkExpiresAt.getTime() < Date.now();
}

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ token: string }> }
) {
  const { token } = await context.params;
  const candidate = await loadCandidateByToken(token);

  if (!candidate) {
    return NextResponse.json(
      { error: "Tautan pendaftaran tidak ditemukan." },
      { status: 404 }
    );
  }

  if (isTokenExpired(candidate.magicLinkExpiresAt)) {
    return NextResponse.json(
      { error: "Tautan pendaftaran sudah kedaluwarsa." },
      { status: 410 }
    );
  }

  const availableSlots = await prisma.interviewSlot.findMany({
    where: {
      projectId: candidate.projectId,
      status: SlotStatus.AVAILABLE,
      candidateId: null,
      startTime: { gt: new Date() },
    },
    orderBy: { startTime: "asc" },
    select: {
      id: true,
      startTime: true,
      endTime: true,
      locationOrLink: true,
      interviewerName: true,
    },
  });

  return NextResponse.json({
    candidate: {
      id: candidate.id,
      waPhone: candidate.waPhone,
      waProfileName: candidate.waProfileName,
      fullName: candidate.fullName,
      domicile: candidate.domicile,
      status: candidate.status,
      rejectionReason: candidate.rejectionReason,
      knockoutPassedAt: candidate.knockoutPassedAt,
    },
    agency: {
      name: candidate.tenant.name,
      waDisplayNumber: candidate.tenant.waDisplayNumber,
    },
    project: {
      id: candidate.project.id,
      code: candidate.project.code,
      title: candidate.project.title,
      clientName: candidate.project.clientName,
      location: candidate.project.location,
      description: candidate.project.description,
      knockoutQuestions: parseKnockoutQuestions(
        candidate.project.knockoutQuestions
      ),
      requiredDocuments: candidate.project.requiredDocuments,
    },
    documents: candidate.documents,
    interviewSlot: candidate.interviewSlot,
    availableSlots,
  });
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ token: string }> }
) {
  const { token } = await context.params;
  const candidate = await loadCandidateByToken(token);

  if (!candidate) {
    return NextResponse.json(
      { error: "Tautan pendaftaran tidak ditemukan." },
      { status: 404 }
    );
  }

  if (isTokenExpired(candidate.magicLinkExpiresAt)) {
    return NextResponse.json(
      { error: "Tautan pendaftaran sudah kedaluwarsa." },
      { status: 410 }
    );
  }

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = ApplyPostSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Data tidak valid.", issues: parsed.error.issues },
      { status: 400 }
    );
  }

  if (parsed.data.action === "SUBMIT_KNOCKOUT") {
    if (candidate.status === CandidateStatus.KNOCKOUT_FAILED) {
      return NextResponse.json({
        passed: false,
        status: candidate.status,
        rejectionReason: candidate.rejectionReason,
      });
    }

    if (candidate.status !== CandidateStatus.PENDING_SCREENING) {
      return NextResponse.json({
        passed: true,
        status: candidate.status,
      });
    }

    const questions = parseKnockoutQuestions(
      candidate.project.knockoutQuestions
    );
    const evaluation = evaluateKnockoutQuestions(questions, parsed.data.answers);

    const explicitRegion = await resolveRegionSelection({
      provinceId: parsed.data.domicileProvinceId || null,
      regencyId: parsed.data.domicileRegencyId || null,
      districtId: parsed.data.domicileDistrictId || null,
    });
    const matchedFromText =
      !explicitRegion.provinceId && parsed.data.domicile
        ? await matchIndonesianRegionFromText(parsed.data.domicile)
        : null;
    const region = explicitRegion.provinceId
      ? explicitRegion
      : matchedFromText ?? explicitRegion;
    const resolvedDomicile =
      parsed.data.domicile || region.locationLabel || null;
    const validPreferredLocations = await resolveLocationSelectionList(
      parsed.data.preferredLocations
    );

    if (!evaluation.passed) {
      await prisma.candidate.update({
        where: { id: candidate.id },
        data: {
          fullName: parsed.data.fullName,
          domicile: resolvedDomicile,
          domicileProvinceId: region.provinceId,
          domicileRegencyId: region.regencyId,
          domicileDistrictId: region.districtId,
          knockoutAnswers: evaluation,
          status: CandidateStatus.KNOCKOUT_FAILED,
          rejectionReason: evaluation.failureReason,
          pdpConsentAt: candidate.pdpConsentAt ?? new Date(),
          pdpConsentVersion: PDP_CONSENT_VERSION,
          pdpRetentionUntil: computeRetentionDate(candidate.tenant.pdpRetentionDays),
          ...(parsed.data.preferredLocations !== undefined
            ? {
                preferredLocations: {
                  deleteMany: {},
                  create: validPreferredLocations,
                },
              }
            : {}),
        },
      });

      return NextResponse.json({
        passed: false,
        status: CandidateStatus.KNOCKOUT_FAILED,
        rejectionReason: evaluation.failureReason,
      });
    }

    await prisma.candidate.update({
      where: { id: candidate.id },
      data: {
        fullName: parsed.data.fullName,
        domicile: resolvedDomicile,
        domicileProvinceId: region.provinceId,
        domicileRegencyId: region.regencyId,
        domicileDistrictId: region.districtId,
        knockoutAnswers: evaluation,
        knockoutPassedAt: new Date(),
        status: CandidateStatus.PENDING_DOCUMENTS,
        rejectionReason: null,
        pdpConsentAt: candidate.pdpConsentAt ?? new Date(),
        pdpConsentVersion: PDP_CONSENT_VERSION,
        pdpRetentionUntil: computeRetentionDate(candidate.tenant.pdpRetentionDays),
        ...(parsed.data.preferredLocations !== undefined
          ? {
              preferredLocations: {
                deleteMany: {},
                create: validPreferredLocations,
              },
            }
          : {}),
      },
    });

    return NextResponse.json({
      passed: true,
      status: CandidateStatus.PENDING_DOCUMENTS,
    });
  }

  // action === "BOOK_SLOT"
  if (candidate.status === CandidateStatus.INTERVIEW_SCHEDULED && candidate.interviewSlot) {
    return NextResponse.json(
      {
        error: "Anda sudah memiliki jadwal wawancara yang terkonfirmasi.",
        interviewSlot: candidate.interviewSlot,
      },
      { status: 409 }
    );
  }

  const verifiedDocTypes = new Set(
    candidate.documents
      .filter((d) => d.verificationStatus === "VERIFIED")
      .map((d) => d.type)
  );
  const allRequiredVerified = candidate.project.requiredDocuments.every((reqType) =>
    verifiedDocTypes.has(reqType)
  );

  if (candidate.status !== CandidateStatus.VERIFIED || !allRequiredVerified) {
    return NextResponse.json(
      {
        error:
          "Semua dokumen wajib harus berstatus terverifikasi sebelum memilih jadwal wawancara.",
      },
      { status: 400 }
    );
  }

  const slotId = parsed.data.slotId;
  const qrCheckinToken = crypto.randomBytes(16).toString("base64url");

  try {
    const bookedSlot = await prisma.$transaction(async (tx) => {
      const locked = await tx.interviewSlot.updateMany({
        where: {
          id: slotId,
          projectId: candidate.projectId,
          status: SlotStatus.AVAILABLE,
          candidateId: null,
          startTime: { gt: new Date() },
        },
        data: {
          status: SlotStatus.BOOKED,
          candidateId: candidate.id,
          bookedAt: new Date(),
          attendanceStatus: AttendanceStatus.CONFIRMED,
          attendanceConfirmedAt: new Date(),
          attendanceUpdatedAt: new Date(),
          qrCheckinToken,
        },
      });

      if (locked.count === 0) {
        throw new SlotUnavailableError();
      }

      await tx.candidate.update({
        where: { id: candidate.id },
        data: {
          status: CandidateStatus.INTERVIEW_SCHEDULED,
          waConfirmationSentAt: new Date(),
        },
      });

      return tx.interviewSlot.findUniqueOrThrow({
        where: { id: slotId },
        select: {
          id: true,
          startTime: true,
          endTime: true,
          locationOrLink: true,
          interviewerName: true,
          status: true,
          bookedAt: true,
          attendanceStatus: true,
          qrCheckinToken: true,
          checkedInAt: true,
        },
      });
    });

    if (!candidate.aiEvaluatedAt) {
      const match = computeCandidateLocationMatch(
        {
          domicileProvinceId: candidate.domicileProvinceId,
          domicileRegencyId: candidate.domicileRegencyId,
        },
        {
          provinceId: candidate.project.provinceId,
          regencyId: candidate.project.regencyId,
          placementLocations: candidate.project.placementLocations,
        }
      );
      const aiEval = await evaluateCandidateProfileWithAi({
        candidate: {
          fullName: candidate.fullName ?? candidate.waProfileName,
          domicile: candidate.domicile,
          knockoutAnswers: candidate.knockoutAnswers,
          cvExtractedData: candidate.cvExtractedData,
          verifiedDocTypes: candidate.documents
            .filter((d) => d.verificationStatus === "VERIFIED")
            .map((d) => d.type),
          requiredDocCount: candidate.project.requiredDocuments.length,
          locationMatchLabel: match.label,
        },
        project: {
          title: candidate.project.title,
          category: candidate.project.category,
          location: candidate.project.location,
          description: candidate.project.description,
        },
      });
      await prisma.candidate.update({
        where: { id: candidate.id },
        data: {
          aiMatchScore: aiEval.matchScore,
          aiSummary: aiEval.summary,
          aiStrengths: aiEval.strengths,
          aiConcerns: aiEval.concerns,
          aiEvaluatedAt: new Date(),
        },
      });
    }

    const confirmationBody = buildInterviewConfirmationMessage({
      agencyName: candidate.tenant.name,
      candidateName: candidate.fullName ?? candidate.waProfileName,
      projectTitle: candidate.project.title,
      startTime: bookedSlot.startTime,
      endTime: bookedSlot.endTime,
      locationOrLink: bookedSlot.locationOrLink,
      interviewerName: bookedSlot.interviewerName,
    });

    const waResult = await sendWhatsAppText({
      tenant: candidate.tenant,
      candidateId: candidate.id,
      toPhone: candidate.waPhone,
      body: confirmationBody,
    });

    return NextResponse.json({
      booked: true,
      status: CandidateStatus.INTERVIEW_SCHEDULED,
      interviewSlot: bookedSlot,
      whatsappSent: waResult.ok,
    });
  } catch (error) {
    if (error instanceof SlotUnavailableError) {
      return NextResponse.json({ error: error.message }, { status: 409 });
    }
    throw error;
  }
}
