import { AttendanceStatus, CandidateStatus, SlotStatus } from "@prisma/client";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { sendWhatsAppText } from "@/lib/whatsapp";

const AttendanceSchema = z.object({
  decision: z.enum(["HADIR", "RESCHEDULE", "BATAL"]),
  notes: z.string().trim().max(300).optional(),
});

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ token: string }> }
) {
  const { token } = await context.params;
  const candidate = await prisma.candidate.findUnique({
    where: { magicLinkToken: token },
    include: {
      tenant: {
        select: {
          id: true,
          name: true,
          waPhoneNumberId: true,
          waAccessToken: true,
        },
      },
      project: { select: { id: true, code: true, title: true } },
      interviewSlot: true,
    },
  });

  if (!candidate || !candidate.interviewSlot) {
    return NextResponse.json(
      { error: "Jadwal interview kandidat tidak ditemukan." },
      { status: 404 }
    );
  }

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = AttendanceSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Pilihan konfirmasi kehadiran tidak valid." },
      { status: 400 }
    );
  }

  const now = new Date();
  const slot = candidate.interviewSlot;

  const statusMap: Record<
    "HADIR" | "RESCHEDULE" | "BATAL",
    AttendanceStatus
  > = {
    HADIR: AttendanceStatus.CONFIRMED,
    RESCHEDULE: AttendanceStatus.RESCHEDULE_REQUESTED,
    BATAL: AttendanceStatus.CANCELLED,
  };

  const nextAttendanceStatus = statusMap[parsed.data.decision];

  await prisma.$transaction(async (tx) => {
    if (parsed.data.decision === "BATAL") {
      // Release interview slot cleanly when applicant cancels
      await tx.interviewSlot.update({
        where: { id: slot.id },
        data: {
          status: SlotStatus.AVAILABLE,
          candidateId: null,
          bookedAt: null,
          attendanceStatus: AttendanceStatus.CANCELLED,
          attendanceUpdatedAt: now,
          checkinNotes: parsed.data.notes || "Dibatalkan oleh pelamar",
        },
      });
      await tx.candidate.update({
        where: { id: candidate.id },
        data: { status: CandidateStatus.VERIFIED },
      });
    } else {
      await tx.interviewSlot.update({
        where: { id: slot.id },
        data: {
          attendanceStatus: nextAttendanceStatus,
          attendanceUpdatedAt: now,
          ...(parsed.data.decision === "HADIR"
            ? { attendanceConfirmedAt: now }
            : {}),
          ...(parsed.data.notes ? { checkinNotes: parsed.data.notes } : {}),
        },
      });
    }

    await tx.candidateAuditLog.create({
      data: {
        tenantId: candidate.tenantId,
        candidateId: candidate.id,
        actor: candidate.fullName || candidate.waPhone,
        action: `ATTENDANCE_${parsed.data.decision}`,
        fromStatus: candidate.status,
        toStatus:
          parsed.data.decision === "BATAL"
            ? CandidateStatus.VERIFIED
            : candidate.status,
        notes:
          parsed.data.notes ||
          `Pelamar memilih ${parsed.data.decision} untuk jadwal interview.`,
      },
    });
  });

  const waReplyText =
    parsed.data.decision === "HADIR"
      ? `Terima kasih *${candidate.fullName || "Rekan"}*, konfirmasi kehadiran Anda (*HADIR*) untuk interview *${candidate.project.title}* telah dicatat. Tunjukkan QR Check-in saat tiba di lokasi.`
      : parsed.data.decision === "RESCHEDULE"
        ? `Permintaan *RESCHEDULE* jadwal interview *${candidate.project.title}* telah diterima oleh *${candidate.tenant.name}*. Rekruter kami akan menghubungi Anda untuk jadwal pengganti.`
        : `Konfirmasi pembatalan interview *${candidate.project.title}* telah dicatat dan slot Anda dilepas. Terima kasih telah menginformasikan.`;

  await sendWhatsAppText({
    tenant: candidate.tenant,
    candidateId: candidate.id,
    toPhone: candidate.waPhone,
    body: waReplyText,
  });

  return NextResponse.json({
    ok: true,
    decision: parsed.data.decision,
    attendanceStatus: nextAttendanceStatus,
    slotReleased: parsed.data.decision === "BATAL",
  });
}
