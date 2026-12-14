import { CandidateStatus, Prisma } from "@prisma/client";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getAuthenticatedTenant } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

const UpdateCandidateSchema = z.object({
  status: z
    .enum([
      CandidateStatus.SHORTLISTED,
      CandidateStatus.WARM_POOL,
      CandidateStatus.HIRED,
      CandidateStatus.REJECTED,
      CandidateStatus.VERIFIED,
      CandidateStatus.WAITLIST,
    ])
    .optional(),
  shortlisted: z.boolean().optional(),
  inTalentPool: z.boolean().optional(),
  talentPoolNotes: z.string().trim().max(500).nullable().optional(),
  closingDecision: z
    .enum(["HIRED", "REJECTED", "WARM_POOL", "CLOSED"])
    .optional(),
  closingNotes: z.string().trim().max(500).nullable().optional(),
});

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const tenant = await getAuthenticatedTenant();
  if (!tenant) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = UpdateCandidateSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Data kandidat tidak valid.", issues: parsed.error.issues },
      { status: 400 }
    );
  }

  const existing = await prisma.candidate.findFirst({
    where: { id, tenantId: tenant.id },
    select: {
      id: true,
      status: true,
      inTalentPool: true,
      shortlistedAt: true,
      closedAt: true,
      closingDecision: true,
      closingNotes: true,
    },
  });

  if (!existing) {
    return NextResponse.json(
      { error: "Kandidat tidak ditemukan." },
      { status: 404 }
    );
  }

  const now = new Date();
  const actor = tenant.email ?? tenant.name;

  // Determine target status & shortlist/closing fields cleanly
  let nextStatus: CandidateStatus = parsed.data.status ?? existing.status;

  if (parsed.data.closingDecision) {
    if (parsed.data.closingDecision === "HIRED") {
      nextStatus = CandidateStatus.HIRED;
    } else if (parsed.data.closingDecision === "REJECTED") {
      nextStatus = CandidateStatus.REJECTED;
    } else if (parsed.data.closingDecision === "WARM_POOL") {
      nextStatus = CandidateStatus.WARM_POOL;
    } else if (parsed.data.closingDecision === "CLOSED") {
      nextStatus =
        parsed.data.status ??
        (existing.status === CandidateStatus.SHORTLISTED ||
        existing.status === CandidateStatus.INTERVIEW_SCHEDULED ||
        existing.status === CandidateStatus.VERIFIED
          ? CandidateStatus.HIRED
          : existing.status);
    }
  }

  const nextInTalentPool =
    parsed.data.inTalentPool !== undefined
      ? parsed.data.inTalentPool
      : nextStatus === CandidateStatus.WARM_POOL
        ? true
        : nextStatus === CandidateStatus.HIRED ||
            nextStatus === CandidateStatus.REJECTED
          ? false
          : existing.inTalentPool;

  const nextShortlistedAt =
    parsed.data.shortlisted === true || nextStatus === CandidateStatus.SHORTLISTED
      ? (existing.shortlistedAt ?? now)
      : parsed.data.shortlisted === false
        ? null
        : existing.shortlistedAt;

  const isClosingAction = Boolean(
    parsed.data.closingDecision ||
      nextStatus === CandidateStatus.HIRED ||
      nextStatus === CandidateStatus.REJECTED
  );

  const nextClosingDecision =
    parsed.data.closingDecision ??
    (nextStatus === CandidateStatus.HIRED
      ? "HIRED"
      : nextStatus === CandidateStatus.REJECTED
        ? "REJECTED"
        : existing.closingDecision);

  const nextClosingNotes =
    parsed.data.closingNotes !== undefined
      ? parsed.data.closingNotes
      : existing.closingNotes;

  const nextClosedAt = isClosingAction ? now : existing.closedAt;
  const nextClosedBy = isClosingAction ? actor : undefined;

  const auditAction = parsed.data.closingDecision
    ? "CLOSING_DECISION"
    : parsed.data.shortlisted === true ||
        nextStatus === CandidateStatus.SHORTLISTED
      ? "SHORTLISTED"
      : parsed.data.shortlisted === false
        ? "REMOVED_FROM_SHORTLIST"
        : "STATUS_CHANGED";

  const auditNotes =
    parsed.data.closingNotes ??
    parsed.data.talentPoolNotes ??
    (auditAction === "SHORTLISTED"
      ? "Ditambahkan ke Shortlist Klien"
      : auditAction === "CLOSING_DECISION"
        ? `Keputusan akhir: ${nextClosingDecision}`
        : `Status diubah ke ${nextStatus}`);

  const result = await prisma.$transaction(async (tx) => {
    const updated = await tx.candidate.update({
      where: { id: existing.id },
      data: {
        status: nextStatus,
        inTalentPool: nextInTalentPool,
        shortlistedAt: nextShortlistedAt,
        ...(parsed.data.talentPoolNotes !== undefined
          ? { talentPoolNotes: parsed.data.talentPoolNotes }
          : {}),
        ...(nextClosingDecision !== undefined
          ? { closingDecision: nextClosingDecision }
          : {}),
        ...(nextClosingNotes !== undefined
          ? { closingNotes: nextClosingNotes }
          : {}),
        ...(nextClosedAt !== undefined ? { closedAt: nextClosedAt } : {}),
        ...(nextClosedBy !== undefined ? { closedBy: nextClosedBy } : {}),
      },
      select: {
        id: true,
        status: true,
        inTalentPool: true,
        talentPoolNotes: true,
        shortlistedAt: true,
        closingDecision: true,
        closingNotes: true,
        closedAt: true,
        closedBy: true,
        updatedAt: true,
      },
    });

    const auditLog = await tx.candidateAuditLog.create({
      data: {
        tenantId: tenant.id,
        candidateId: existing.id,
        actor,
        action: auditAction,
        fromStatus: existing.status,
        toStatus: nextStatus,
        notes: auditNotes,
        metadata: {
          ...(parsed.data.closingDecision
            ? { closingDecision: parsed.data.closingDecision }
            : {}),
          ...(parsed.data.shortlisted !== undefined
            ? { shortlisted: parsed.data.shortlisted }
            : {}),
        } as Prisma.InputJsonValue,
      },
      select: {
        id: true,
        actor: true,
        action: true,
        fromStatus: true,
        toStatus: true,
        notes: true,
        createdAt: true,
      },
    });

    return { updated, auditLog };
  });

  return NextResponse.json({
    candidate: result.updated,
    auditLog: result.auditLog,
  });
}
