import { CandidateStatus, ReplacementClaimStatus } from "@prisma/client";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getAuthenticatedTenant } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { enqueueWhatsAppBatch, processWhatsAppQueueBatch } from "@/lib/whatsapp-queue";

const CreateClaimSchema = z.object({
  projectId: z.string().min(1),
  originalCandidateId: z.string().min(1),
  reason: z.string().trim().min(3, "Alasan penggantian minimal 3 karakter").max(500),
});

const FulfillClaimSchema = z.object({
  claimId: z.string().min(1),
  replacementCandidateId: z.string().min(1),
});

export async function GET() {
  const tenant = await getAuthenticatedTenant();
  if (!tenant) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const claims = await prisma.replacementClaim.findMany({
    where: { tenantId: tenant.id },
    orderBy: { createdAt: "desc" },
    include: {
      project: { select: { id: true, code: true, title: true } },
      originalCandidate: {
        select: { id: true, fullName: true, waPhone: true },
      },
      replacementCandidate: {
        select: { id: true, fullName: true, waPhone: true },
      },
    },
  });

  return NextResponse.json({ claims });
}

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

  const parsed = CreateClaimSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Data klaim garansi tidak valid.", issues: parsed.error.issues },
      { status: 400 }
    );
  }

  const originalCandidate = await prisma.candidate.findFirst({
    where: {
      id: parsed.data.originalCandidateId,
      projectId: parsed.data.projectId,
      tenantId: tenant.id,
    },
    include: {
      project: {
        select: {
          id: true,
          code: true,
          replacementGuaranteeDays: true,
        },
      },
    },
  });

  if (!originalCandidate) {
    return NextResponse.json(
      { error: "Kandidat atau proyek tidak ditemukan." },
      { status: 404 }
    );
  }

  const anchorDate = originalCandidate.closedAt ?? originalCandidate.updatedAt;
  const guaranteeExpiresAt = new Date(
    anchorDate.getTime() +
      originalCandidate.project.replacementGuaranteeDays * 24 * 60 * 60 * 1000
  );

  if (guaranteeExpiresAt.getTime() < Date.now()) {
    return NextResponse.json(
      {
        error: `Masa garansi penggantian (${originalCandidate.project.replacementGuaranteeDays} hari) telah berakhir.`,
      },
      { status: 400 }
    );
  }

  const existingOpen = await prisma.replacementClaim.findFirst({
    where: {
      tenantId: tenant.id,
      originalCandidateId: originalCandidate.id,
      status: ReplacementClaimStatus.OPEN,
    },
  });

  if (existingOpen) {
    return NextResponse.json({ ok: true, claim: existingOpen, alreadyOpen: true });
  }

  const claim = await prisma.$transaction(async (tx) => {
    const created = await tx.replacementClaim.create({
      data: {
        tenantId: tenant.id,
        projectId: originalCandidate.project.id,
        originalCandidateId: originalCandidate.id,
        reason: parsed.data.reason,
        guaranteeExpiresAt,
        status: ReplacementClaimStatus.OPEN,
        freeCreditGranted: true,
      },
    });

    await tx.candidateAuditLog.create({
      data: {
        tenantId: tenant.id,
        candidateId: originalCandidate.id,
        actor: tenant.email ?? tenant.name,
        action: "REPLACEMENT_GUARANTEE_CLAIMED",
        fromStatus: originalCandidate.status,
        toStatus: originalCandidate.status,
        notes: `Klaim Replacement Guarantee dibuka (bebas kuota): ${parsed.data.reason}`,
      },
    });

    return created;
  });

  return NextResponse.json({ ok: true, claim }, { status: 201 });
}

export async function PATCH(request: NextRequest) {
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

  const parsed = FulfillClaimSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Data pemenuhan pengganti tidak valid." },
      { status: 400 }
    );
  }

  const [claim, replacement] = await Promise.all([
    prisma.replacementClaim.findFirst({
      where: {
        id: parsed.data.claimId,
        tenantId: tenant.id,
        status: ReplacementClaimStatus.OPEN,
      },
      include: { project: { select: { id: true, code: true, title: true } } },
    }),
    prisma.candidate.findFirst({
      where: {
        id: parsed.data.replacementCandidateId,
        tenantId: tenant.id,
      },
    }),
  ]);

  if (!claim || !replacement) {
    return NextResponse.json(
      { error: "Klaim garansi atau kandidat pengganti tidak ditemukan." },
      { status: 404 }
    );
  }

  const now = new Date();
  const updatedClaim = await prisma.$transaction(async (tx) => {
    const updated = await tx.replacementClaim.update({
      where: { id: claim.id },
      data: {
        replacementCandidateId: replacement.id,
        status: ReplacementClaimStatus.FULFILLED,
        resolvedAt: now,
      },
    });

    await tx.candidate.update({
      where: { id: replacement.id },
      data: {
        status: CandidateStatus.SHORTLISTED,
        shortlistedAt: replacement.shortlistedAt ?? now,
        talentPoolNotes: replacement.talentPoolNotes
          ? `${replacement.talentPoolNotes}\n[Pengganti Garansi ${claim.project.code} - Bebas Kredit]`
          : `[Pengganti Garansi ${claim.project.code} - Bebas Kredit]`,
      },
    });

    await tx.candidateAuditLog.create({
      data: {
        tenantId: tenant.id,
        candidateId: replacement.id,
        actor: tenant.email ?? tenant.name,
        action: "REPLACEMENT_ASSIGNED_FREE_QUOTA",
        fromStatus: replacement.status,
        toStatus: CandidateStatus.SHORTLISTED,
        notes: `Ditugaskan sebagai kandidat pengganti pada proyek ${claim.project.code} (Replacement Guarantee - tanpa potongan kuota baru)`,
      },
    });

    return updated;
  });

  await enqueueWhatsAppBatch({
    tenantId: tenant.id,
    projectId: claim.project.id,
    campaignTag: `replacement:${claim.project.code}`,
    items: [
      {
        candidateId: replacement.id,
        toPhone: replacement.waPhone,
        body: `Halo *${replacement.fullName || replacement.waProfileName || "Rekan"}*, Anda terpilih sebagai kandidat prioritas untuk penempatan *${claim.project.title}* (${claim.project.code}) oleh *${tenant.name}*. Tim kami akan segera mengonfirmasi jadwal lanjutan.`,
      },
    ],
  });
  await processWhatsAppQueueBatch({
    tenantId: tenant.id,
    limit: 5,
    ignoreScheduleWindow: true,
  });

  return NextResponse.json({ ok: true, claim: updatedClaim });
}
