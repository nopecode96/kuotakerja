import crypto from "node:crypto";
import { SlotStatus } from "@prisma/client";
import { NextRequest, NextResponse } from "next/server";
import { EnvValidationError, getCronSecret } from "@/lib/env";
import { anonymizeExpiredCandidates } from "@/lib/pdp";
import { prisma } from "@/lib/prisma";
import {
  buildInterviewReminderMessage,
  sendWhatsAppText,
} from "@/lib/whatsapp";
import { processWhatsAppQueueBatch } from "@/lib/whatsapp-queue";

function verifyCronAuthorization(request: NextRequest): boolean {
  const expected = getCronSecret();
  const authHeader = request.headers.get("authorization");
  const bearerToken = authHeader?.startsWith("Bearer ")
    ? authHeader.slice(7).trim()
    : null;
  const queryToken = request.nextUrl.searchParams.get("secret")?.trim() ?? null;
  const provided = bearerToken ?? queryToken;

  if (!provided) return false;
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

async function runReminderJob(request: NextRequest) {
  try {
    if (!verifyCronAuthorization(request)) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
  } catch (error) {
    if (error instanceof EnvValidationError) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
    throw error;
  }

  const now = new Date();
  const hourMs = 60 * 60 * 1000;

  const win24Start = new Date(now.getTime() + 23 * hourMs);
  const win24End = new Date(now.getTime() + 25 * hourMs);
  const win3Start = new Date(now.getTime() + 2 * hourMs);
  const win3End = new Date(now.getTime() + 4 * hourMs);

  const bookedSlots = await prisma.interviewSlot.findMany({
    where: {
      status: SlotStatus.BOOKED,
      candidateId: { not: null },
      OR: [
        {
          reminder24hSentAt: null,
          startTime: { gte: win24Start, lte: win24End },
        },
        {
          reminder3hSentAt: null,
          startTime: { gte: win3Start, lte: win3End },
        },
      ],
    },
    include: {
      project: {
        select: {
          title: true,
          tenant: {
            select: {
              id: true,
              name: true,
              waPhoneNumberId: true,
              waAccessToken: true,
            },
          },
        },
      },
      candidate: {
        select: {
          id: true,
          fullName: true,
          waProfileName: true,
          waPhone: true,
        },
      },
    },
  });

  let sent24h = 0;
  let sent3h = 0;
  let skipped = 0;

  for (const slot of bookedSlots) {
    if (!slot.candidate) {
      skipped += 1;
      continue;
    }

    const startMs = slot.startTime.getTime();
    const in24hWindow =
      slot.reminder24hSentAt === null &&
      startMs >= win24Start.getTime() &&
      startMs <= win24End.getTime();
    const in3hWindow =
      slot.reminder3hSentAt === null &&
      startMs >= win3Start.getTime() &&
      startMs <= win3End.getTime();

    if (in24hWindow) {
      const claim = await prisma.interviewSlot.updateMany({
        where: { id: slot.id, reminder24hSentAt: null },
        data: { reminder24hSentAt: now },
      });

      if (claim.count === 1) {
        const body = buildInterviewReminderMessage({
          agencyName: slot.project.tenant.name,
          candidateName: slot.candidate.fullName ?? slot.candidate.waProfileName,
          projectTitle: slot.project.title,
          startTime: slot.startTime,
          locationOrLink: slot.locationOrLink,
          hoursBefore: 24,
        });

        await sendWhatsAppText({
          tenant: slot.project.tenant,
          candidateId: slot.candidate.id,
          toPhone: slot.candidate.waPhone,
          body,
        });
        sent24h += 1;
      } else {
        skipped += 1;
      }
    }

    if (in3hWindow) {
      const claim = await prisma.interviewSlot.updateMany({
        where: { id: slot.id, reminder3hSentAt: null },
        data: { reminder3hSentAt: now },
      });

      if (claim.count === 1) {
        const body = buildInterviewReminderMessage({
          agencyName: slot.project.tenant.name,
          candidateName: slot.candidate.fullName ?? slot.candidate.waProfileName,
          projectTitle: slot.project.title,
          startTime: slot.startTime,
          locationOrLink: slot.locationOrLink,
          hoursBefore: 3,
        });

        await sendWhatsAppText({
          tenant: slot.project.tenant,
          candidateId: slot.candidate.id,
          toPhone: slot.candidate.waPhone,
          body,
        });
        sent3h += 1;
      } else {
        skipped += 1;
      }
    }
  }

  const [queueDrain, pdpCleanup] = await Promise.all([
    processWhatsAppQueueBatch({ limit: 50 }),
    anonymizeExpiredCandidates(),
  ]);

  return NextResponse.json({
    ok: true,
    sent24h,
    sent3h,
    skipped,
    queueDrain,
    pdpCleanup,
    checkedAt: now.toISOString(),
  });
}

export async function GET(request: NextRequest) {
  return runReminderJob(request);
}

export async function POST(request: NextRequest) {
  return runReminderJob(request);
}
