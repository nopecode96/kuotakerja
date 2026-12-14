import crypto from "node:crypto";
import { AttendanceStatus, CandidateStatus, SlotStatus } from "@prisma/client";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { formatWibDate, formatWibTime } from "@/lib/format";
import { prisma } from "@/lib/prisma";
import { enqueueWhatsAppBatch, processWhatsAppQueueBatch } from "@/lib/whatsapp-queue";

const ClientDecisionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("APPROVE"),
    candidateId: z.string().min(1),
    notes: z.string().trim().max(400).optional(),
  }),
  z.object({
    action: z.literal("REJECT"),
    candidateId: z.string().min(1),
    notes: z.string().trim().max(400).optional(),
  }),
  z.object({
    action: z.literal("SCHEDULE_INTERVIEW"),
    candidateId: z.string().min(1),
    slotId: z.string().min(1),
    notes: z.string().trim().max(400).optional(),
  }),
]);

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ token: string }> }
) {
  const { token } = await context.params;
  const project = await prisma.project.findUnique({
    where: { shortlistToken: token },
    include: {
      tenant: { select: { id: true, name: true } },
    },
  });

  if (!project) {
    return NextResponse.json(
      { error: "Token shortlist klien tidak ditemukan." },
      { status: 404 }
    );
  }

  if (
    project.shortlistExpiresAt &&
    project.shortlistExpiresAt.getTime() < Date.now()
  ) {
    return NextResponse.json(
      { error: "Tautan shortlist klien sudah kedaluwarsa." },
      { status: 410 }
    );
  }

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = ClientDecisionSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Aksi klien tidak valid.", issues: parsed.error.issues },
      { status: 400 }
    );
  }

  const candidate = await prisma.candidate.findFirst({
    where: { id: parsed.data.candidateId, projectId: project.id },
  });

  if (!candidate) {
    return NextResponse.json(
      { error: "Kandidat tidak ditemukan di proyek ini." },
      { status: 404 }
    );
  }

  const now = new Date();
  const actor = project.clientName
    ? `Klien: ${project.clientName}`
    : "Portal Klien";

  if (parsed.data.action === "APPROVE") {
    const updated = await prisma.$transaction(async (tx) => {
      const cand = await tx.candidate.update({
        where: { id: candidate.id },
        data: {
          status: CandidateStatus.HIRED,
          clientDecision: "APPROVED",
          clientDecisionAt: now,
          clientDecisionNotes: parsed.data.notes ?? "Disetujui klien (Hired)",
          closingDecision: "HIRED",
          closingNotes:
            parsed.data.notes ??
            candidate.closingNotes ??
            "Disetujui melalui Portal Klien",
          closedAt: now,
          closedBy: actor,
        },
      });

      await tx.candidateAuditLog.create({
        data: {
          tenantId: project.tenantId,
          candidateId: candidate.id,
          actor,
          action: "CLIENT_APPROVED_HIRE",
          fromStatus: candidate.status,
          toStatus: CandidateStatus.HIRED,
          notes: parsed.data.notes ?? "Klien menyetujui kandidat untuk diterima",
        },
      });

      return cand;
    });

    return NextResponse.json({ ok: true, candidate: updated });
  }

  if (parsed.data.action === "REJECT") {
    const updated = await prisma.$transaction(async (tx) => {
      const cand = await tx.candidate.update({
        where: { id: candidate.id },
        data: {
          status: CandidateStatus.REJECTED,
          clientDecision: "REJECTED",
          clientDecisionAt: now,
          clientDecisionNotes:
            parsed.data.notes ?? "Ditolak melalui Portal Klien",
          closingDecision: "REJECTED",
          closingNotes:
            parsed.data.notes ?? "Ditolak melalui Portal Klien",
          closedAt: now,
          closedBy: actor,
        },
      });

      await tx.candidateAuditLog.create({
        data: {
          tenantId: project.tenantId,
          candidateId: candidate.id,
          actor,
          action: "CLIENT_REJECTED",
          fromStatus: candidate.status,
          toStatus: CandidateStatus.REJECTED,
          notes: parsed.data.notes ?? "Klien menolak kandidat pada tahap shortlist",
        },
      });

      return cand;
    });

    return NextResponse.json({ ok: true, candidate: updated });
  }

  // action === "SCHEDULE_INTERVIEW"
  const qrCheckinToken = crypto.randomBytes(16).toString("base64url");
  const slotId = parsed.data.slotId;

  const booked = await prisma.$transaction(async (tx) => {
    const locked = await tx.interviewSlot.updateMany({
      where: {
        id: slotId,
        projectId: project.id,
        status: SlotStatus.AVAILABLE,
        candidateId: null,
      },
      data: {
        status: SlotStatus.BOOKED,
        candidateId: candidate.id,
        bookedAt: now,
        qrCheckinToken,
        attendanceStatus: AttendanceStatus.PENDING,
      },
    });

    if (locked.count === 0) {
      return null;
    }

    const slot = await tx.interviewSlot.findUniqueOrThrow({
      where: { id: slotId },
    });

    const cand = await tx.candidate.update({
      where: { id: candidate.id },
      data: {
        status: CandidateStatus.INTERVIEW_SCHEDULED,
        clientDecision: "INTERVIEW_SCHEDULED",
        clientDecisionAt: now,
        clientDecisionNotes:
          parsed.data.notes ?? "Dijadwalkan interview oleh klien",
      },
    });

    await tx.candidateAuditLog.create({
      data: {
        tenantId: project.tenantId,
        candidateId: candidate.id,
        actor,
        action: "CLIENT_SCHEDULED_INTERVIEW",
        fromStatus: candidate.status,
        toStatus: CandidateStatus.INTERVIEW_SCHEDULED,
        notes:
          parsed.data.notes ??
          `Klien menjadwalkan interview pada ${formatWibDate(slot.startTime)} ${formatWibTime(slot.startTime)} WIB`,
      },
    });

    return { cand, slot };
  });

  if (!booked) {
    return NextResponse.json(
      { error: "Slot interview yang dipilih sudah terisi atau tidak tersedia." },
      { status: 409 }
    );
  }

  await enqueueWhatsAppBatch({
    tenantId: project.tenantId,
    projectId: project.id,
    campaignTag: `client-interview:${project.code}`,
    items: [
      {
        candidateId: candidate.id,
        toPhone: candidate.waPhone,
        body: `Halo *${candidate.fullName || candidate.waProfileName || "Rekan"}*, *${project.clientName || project.tenant.name}* menjadwalkan wawancara Anda untuk *${project.title}* pada *${formatWibDate(booked.slot.startTime)}* pukul *${formatWibTime(booked.slot.startTime)}–${formatWibTime(booked.slot.endTime)} WIB*. Konfirmasi kehadiran & QR Check-in tersedia di tautan lamaran Anda.`,
      },
    ],
  });
  await processWhatsAppQueueBatch({
    tenantId: project.tenantId,
    limit: 5,
    ignoreScheduleWindow: true,
  });

  return NextResponse.json({
    ok: true,
    candidate: booked.cand,
    slot: booked.slot,
  });
}
