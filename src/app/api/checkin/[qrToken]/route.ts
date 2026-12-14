import { AttendanceStatus, SlotStatus } from "@prisma/client";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";

const CheckinSchema = z.object({
  notes: z.string().trim().max(300).optional(),
  officerName: z.string().trim().max(100).optional(),
});

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ qrToken: string }> }
) {
  const { qrToken } = await context.params;
  const slot = await prisma.interviewSlot.findUnique({
    where: { qrCheckinToken: qrToken },
    include: {
      project: {
        select: {
          code: true,
          title: true,
          location: true,
          tenant: { select: { name: true } },
        },
      },
      candidate: {
        select: {
          id: true,
          fullName: true,
          waProfileName: true,
          waPhone: true,
          status: true,
        },
      },
    },
  });

  if (!slot || !slot.candidate) {
    return NextResponse.json(
      { error: "Token QR Check-in tidak ditemukan atau tidak valid." },
      { status: 404 }
    );
  }

  return NextResponse.json({
    slot: {
      id: slot.id,
      startTime: slot.startTime,
      endTime: slot.endTime,
      locationOrLink: slot.locationOrLink,
      interviewerName: slot.interviewerName,
      attendanceStatus: slot.attendanceStatus,
      checkedInAt: slot.checkedInAt,
      checkinNotes: slot.checkinNotes,
    },
    candidate: slot.candidate,
    project: slot.project,
  });
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ qrToken: string }> }
) {
  const { qrToken } = await context.params;
  const slot = await prisma.interviewSlot.findUnique({
    where: { qrCheckinToken: qrToken },
    include: {
      candidate: { select: { id: true, tenantId: true, status: true } },
      project: { select: { code: true } },
    },
  });

  if (!slot || !slot.candidate) {
    return NextResponse.json(
      { error: "Token QR Check-in tidak valid." },
      { status: 404 }
    );
  }

  let body: unknown = {};
  try {
    body = await request.json().catch(() => ({}));
  } catch {
    body = {};
  }

  const parsed = CheckinSchema.safeParse(body);
  const notes = parsed.success ? parsed.data.notes : undefined;
  const officer = parsed.success ? parsed.data.officerName : undefined;
  const now = new Date();

  const updated = await prisma.$transaction(async (tx) => {
    const updatedSlot = await tx.interviewSlot.update({
      where: { id: slot.id },
      data: {
        status: SlotStatus.COMPLETED,
        attendanceStatus: AttendanceStatus.ATTENDED,
        attendanceConfirmedAt: slot.attendanceConfirmedAt ?? now,
        attendanceUpdatedAt: now,
        checkedInAt: slot.checkedInAt ?? now,
        checkinNotes: notes || slot.checkinNotes,
      },
    });

    await tx.candidateAuditLog.create({
      data: {
        tenantId: slot.candidate!.tenantId,
        candidateId: slot.candidate!.id,
        actor: officer || "QR Check-in Desk",
        action: "QR_CHECKIN_ATTENDED",
        fromStatus: slot.candidate!.status,
        toStatus: slot.candidate!.status,
        notes: notes || `Check-in QR terkonfirmasi di lokasi untuk ${slot.project.code}`,
      },
    });

    return updatedSlot;
  });

  return NextResponse.json({
    ok: true,
    checkedInAt: updated.checkedInAt,
    attendanceStatus: updated.attendanceStatus,
  });
}
