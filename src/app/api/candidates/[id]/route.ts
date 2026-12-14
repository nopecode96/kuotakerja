import { CandidateStatus } from "@prisma/client";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";

const UpdateCandidateSchema = z.object({
  status: z
    .enum([
      CandidateStatus.WARM_POOL,
      CandidateStatus.HIRED,
      CandidateStatus.REJECTED,
      CandidateStatus.VERIFIED,
      CandidateStatus.WAITLIST,
    ])
    .optional(),
  inTalentPool: z.boolean().optional(),
  talentPoolNotes: z.string().trim().max(500).nullable().optional(),
});

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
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

  const existing = await prisma.candidate.findUnique({
    where: { id },
    select: { id: true, inTalentPool: true },
  });

  if (!existing) {
    return NextResponse.json(
      { error: "Kandidat tidak ditemukan." },
      { status: 404 }
    );
  }

  const nextInTalentPool =
    parsed.data.inTalentPool !== undefined
      ? parsed.data.inTalentPool
      : parsed.data.status === CandidateStatus.WARM_POOL
        ? true
        : parsed.data.status === CandidateStatus.HIRED ||
            parsed.data.status === CandidateStatus.REJECTED
          ? false
          : existing.inTalentPool;

  const updated = await prisma.candidate.update({
    where: { id },
    data: {
      ...(parsed.data.status !== undefined
        ? { status: parsed.data.status }
        : {}),
      inTalentPool: nextInTalentPool,
      ...(parsed.data.talentPoolNotes !== undefined
        ? { talentPoolNotes: parsed.data.talentPoolNotes }
        : {}),
    },
    select: {
      id: true,
      status: true,
      inTalentPool: true,
      talentPoolNotes: true,
      updatedAt: true,
    },
  });

  return NextResponse.json({ candidate: updated });
}
