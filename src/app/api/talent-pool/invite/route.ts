import { CandidateStatus } from "@prisma/client";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getAuthenticatedTenant } from "@/lib/auth";
import { draftWhatsAppRecruitmentReply } from "@/lib/gemini";
import { prisma } from "@/lib/prisma";
import { buildWaMeLink, sendWhatsAppText } from "@/lib/whatsapp";
import {
  enqueueWhatsAppBatch,
  processWhatsAppQueueBatch,
} from "@/lib/whatsapp-queue";

const InviteTalentPoolSchema = z.object({
  candidateIds: z.array(z.string().min(1)).optional(),
  filterCategory: z.string().trim().optional(),
  filterProvinceId: z.string().trim().optional(),
  filterRegencyId: z.string().trim().optional(),
  targetProjectId: z.string().min(1, "Pilih proyek tujuan."),
  customMessage: z.string().trim().max(600).optional(),
  dispatchMode: z.enum(["QUEUE", "IMMEDIATE"]).default("QUEUE"),
  useAiDraft: z.boolean().default(false),
});

export async function POST(request: NextRequest) {
  const tenant = await getAuthenticatedTenant();
  if (!tenant) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = InviteTalentPoolSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Data undangan tidak valid.", issues: parsed.error.issues },
      { status: 400 }
    );
  }

  const targetProject = await prisma.project.findFirst({
    where: {
      id: parsed.data.targetProjectId,
      tenantId: tenant.id,
    },
    include: {
      tenant: {
        select: {
          id: true,
          name: true,
          waPhoneNumberId: true,
          waDisplayNumber: true,
          waAccessToken: true,
        },
      },
    },
  });

  if (!targetProject) {
    return NextResponse.json(
      { error: "Proyek tujuan tidak ditemukan." },
      { status: 404 }
    );
  }

  const hasExplicitIds =
    parsed.data.candidateIds && parsed.data.candidateIds.length > 0;
  const hasBatchFilters = Boolean(
    parsed.data.filterCategory ||
      parsed.data.filterProvinceId ||
      parsed.data.filterRegencyId
  );

  if (!hasExplicitIds && !hasBatchFilters) {
    return NextResponse.json(
      { error: "Pilih minimal 1 kandidat atau gunakan filter broadcast." },
      { status: 400 }
    );
  }

  const candidates = await prisma.candidate.findMany({
    where: {
      tenantId: targetProject.tenantId,
      anonymizedAt: null,
      ...(hasExplicitIds
        ? { id: { in: parsed.data.candidateIds } }
        : {
            status: {
              in: [
                CandidateStatus.WARM_POOL,
                CandidateStatus.VERIFIED,
                CandidateStatus.INTERVIEW_SCHEDULED,
                CandidateStatus.WAITLIST,
              ],
            },
            ...(parsed.data.filterCategory
              ? { project: { category: parsed.data.filterCategory } }
              : {}),
            ...(parsed.data.filterRegencyId
              ? {
                  OR: [
                    { domicileRegencyId: parsed.data.filterRegencyId },
                    {
                      preferredLocations: {
                        some: { regencyId: parsed.data.filterRegencyId },
                      },
                    },
                  ],
                }
              : parsed.data.filterProvinceId
                ? {
                    OR: [
                      { domicileProvinceId: parsed.data.filterProvinceId },
                      {
                        preferredLocations: {
                          some: { provinceId: parsed.data.filterProvinceId },
                        },
                      },
                    ],
                  }
                : {}),
          }),
    },
    take: 100,
  });

  if (candidates.length === 0) {
    return NextResponse.json(
      { error: "Tidak ada kandidat valid yang cocok dengan kriteria tersebut." },
      { status: 404 }
    );
  }

  const waMeLink = buildWaMeLink(
    targetProject.tenant.waDisplayNumber,
    targetProject.code
  );
  const invitedAtLabel = new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date());

  let recentAiDrafts = 0;
  if (parsed.data.useAiDraft) {
    const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000);
    recentAiDrafts = await prisma.whatsAppMessage.count({
      where: {
        tenantId: tenant.id,
        createdAt: { gte: oneHourAgo },
      },
    });
  }

  const queueItems: Array<{
    candidateId: string;
    toPhone: string;
    body: string;
  }> = [];

  for (const candidate of candidates) {
    const name = candidate.fullName || candidate.waProfileName || "Rekan";
    let body: string;

    if (parsed.data.customMessage) {
      body = `${parsed.data.customMessage}\n\nKode Lowongan: ${targetProject.code}\nDaftar cepat: ${waMeLink}`;
    } else if (parsed.data.useAiDraft) {
      const drafted = await draftWhatsAppRecruitmentReply({
        agencyName: targetProject.tenant.name,
        candidateName: name,
        projectTitle: targetProject.title,
        projectCode: targetProject.code,
        locationLabel: targetProject.location,
        recentAiDraftCountLastHour: recentAiDrafts,
      });
      if (drafted.aiGenerated) recentAiDrafts += 1;
      body = `${drafted.message}\n\nDaftar cepat: ${waMeLink}`;
    } else {
      body = [
        `Halo *${name}*, kami dari *${targetProject.tenant.name}* melihat profil Anda di Talent Pool kami.`,
        "",
        `Saat ini kami membuka lowongan prioritas untuk posisi *${targetProject.title}*${targetProject.location ? ` (${targetProject.location})` : ""} dengan kode *${targetProject.code}*.`,
        "",
        `Jika berminat, silakan balas pesan dengan kode *${targetProject.code}* atau klik tautan berikut:`,
        waMeLink,
      ].join("\n");
    }

    queueItems.push({
      candidateId: candidate.id,
      toPhone: candidate.waPhone,
      body,
    });
  }

  const noteLine = `[Diundang ke ${targetProject.code} pada ${invitedAtLabel} WIB]`;
  await Promise.all(
    candidates.map((c) =>
      prisma.candidate.update({
        where: { id: c.id },
        data: {
          talentPoolNotes: c.talentPoolNotes
            ? `${c.talentPoolNotes}\n${noteLine}`
            : noteLine,
        },
      })
    )
  );

  if (parsed.data.dispatchMode === "IMMEDIATE") {
    const results = [];
    for (const item of queueItems) {
      const waResult = await sendWhatsAppText({
        tenant: targetProject.tenant,
        candidateId: item.candidateId,
        toPhone: item.toPhone,
        body: item.body,
      });
      results.push({
        candidateId: item.candidateId,
        waPhone: item.toPhone,
        sent: waResult.ok,
        mocked: waResult.mocked,
      });
    }
    return NextResponse.json({
      invitedCount: results.filter((r) => r.sent).length,
      queuedCount: 0,
      targetProjectCode: targetProject.code,
      dispatchMode: "IMMEDIATE",
      results,
    });
  }

  const enqueued = await enqueueWhatsAppBatch({
    tenantId: tenant.id,
    projectId: targetProject.id,
    campaignTag: `broadcast:${targetProject.code}`,
    items: queueItems,
  });

  // Automatically process first rate-limited micro-batch of up to 5 messages cleanly
  const initialDrain = await processWhatsAppQueueBatch({
    tenantId: tenant.id,
    limit: 5,
    ignoreScheduleWindow: true,
  });

  return NextResponse.json({
    invitedCount: enqueued.queuedCount,
    queuedCount: Math.max(0, enqueued.queuedCount - initialDrain.processed),
    processedNow: initialDrain.processed,
    targetProjectCode: targetProject.code,
    dispatchMode: "QUEUE",
  });
}
