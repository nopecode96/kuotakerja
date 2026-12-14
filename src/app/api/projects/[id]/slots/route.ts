import { SlotStatus } from "@prisma/client";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getAuthenticatedTenant } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

function parseWibDateTime(input: string): Date {
  const trimmed = input.trim();
  const hasTz = /(?:Z|[+-]\d{2}:\d{2})$/.test(trimmed);
  const iso = hasTz ? trimmed : `${trimmed.length === 16 ? `${trimmed}:00` : trimmed}+07:00`;
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) {
    throw new Error(`Invalid datetime: ${input}`);
  }
  return parsed;
}

const SingleSlotSchema = z.object({
  startTime: z.string().min(1),
  endTime: z.string().min(1),
  locationOrLink: z.string().trim().optional(),
  interviewerName: z.string().trim().optional(),
});

const CreateSlotsBodySchema = z.union([
  z.object({ slots: z.array(SingleSlotSchema).min(1) }),
  SingleSlotSchema,
]);

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const tenant = await getAuthenticatedTenant();
  if (!tenant) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  const project = await prisma.project.findFirst({
    where: { id, tenantId: tenant.id },
    select: { id: true, code: true, title: true },
  });

  if (!project) {
    return NextResponse.json(
      { error: "Proyek tidak ditemukan." },
      { status: 404 }
    );
  }

  const slots = await prisma.interviewSlot.findMany({
    where: { projectId: id },
    orderBy: { startTime: "asc" },
    include: {
      candidate: {
        select: { id: true, fullName: true, waPhone: true, status: true },
      },
    },
  });

  return NextResponse.json({ project, slots });
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const tenant = await getAuthenticatedTenant();
  if (!tenant) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  const project = await prisma.project.findFirst({
    where: { id, tenantId: tenant.id },
    select: { id: true },
  });

  if (!project) {
    return NextResponse.json(
      { error: "Proyek tidak ditemukan." },
      { status: 404 }
    );
  }

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = CreateSlotsBodySchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Format slot wawancara tidak valid.", issues: parsed.error.issues },
      { status: 400 }
    );
  }

  const rawSlots = "slots" in parsed.data ? parsed.data.slots : [parsed.data];

  const rows: Array<{
    projectId: string;
    startTime: Date;
    endTime: Date;
    locationOrLink: string | null;
    interviewerName: string | null;
  }> = [];

  for (const s of rawSlots) {
    try {
      const startTime = parseWibDateTime(s.startTime);
      const endTime = parseWibDateTime(s.endTime);
      if (endTime <= startTime) {
        return NextResponse.json(
          { error: "Waktu selesai slot harus lebih besar dari waktu mulai." },
          { status: 400 }
        );
      }
      rows.push({
        projectId: project.id,
        startTime,
        endTime,
        locationOrLink: s.locationOrLink || null,
        interviewerName: s.interviewerName || null,
      });
    } catch {
      return NextResponse.json(
        { error: "Format tanggal/waktu tidak valid." },
        { status: 400 }
      );
    }
  }

  await prisma.interviewSlot.createMany({ data: rows });

  const slots = await prisma.interviewSlot.findMany({
    where: { projectId: project.id },
    orderBy: { startTime: "asc" },
    include: {
      candidate: {
        select: { id: true, fullName: true, waPhone: true, status: true },
      },
    },
  });

  return NextResponse.json(
    { createdCount: rows.length, slots },
    { status: 201 }
  );
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const tenant = await getAuthenticatedTenant();
  if (!tenant) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  const project = await prisma.project.findFirst({
    where: { id, tenantId: tenant.id },
    select: { id: true },
  });
  if (!project) {
    return NextResponse.json(
      { error: "Proyek tidak ditemukan." },
      { status: 404 }
    );
  }

  const slotId = request.nextUrl.searchParams.get("slotId");
  if (!slotId) {
    return NextResponse.json(
      { error: "Parameter slotId wajib diisi." },
      { status: 400 }
    );
  }

  const deleted = await prisma.interviewSlot.deleteMany({
    where: {
      id: slotId,
      projectId: id,
      status: SlotStatus.AVAILABLE,
      candidateId: null,
    },
  });

  if (deleted.count === 0) {
    return NextResponse.json(
      { error: "Slot tidak ditemukan atau sudah terisi kandidat." },
      { status: 409 }
    );
  }

  return NextResponse.json({ deleted: true });
}
