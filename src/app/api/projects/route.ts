import { DocumentType, Prisma, ProjectStatus } from "@prisma/client";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getAuthenticatedTenant } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import {
  matchIndonesianRegionFromText,
  resolveLocationSelectionList,
  resolveRegionSelection,
} from "@/lib/regions";
import { KnockoutQuestionsArraySchema } from "@/lib/screening";
import { buildWaMeLink } from "@/lib/whatsapp";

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

const SlotInputSchema = z.object({
  startTime: z.string().min(1),
  endTime: z.string().min(1),
  locationOrLink: z.string().trim().optional(),
  interviewerName: z.string().trim().optional(),
});

const CreateProjectSchema = z.object({
  tenantId: z.string().optional(),
  tenantSlug: z.string().optional(),
  code: z.string().trim().min(2, "Kode lowongan minimal 2 karakter").max(32),
  title: z.string().trim().min(3, "Judul lowongan minimal 3 karakter"),
  category: z.string().trim().max(80).optional(),
  clientName: z.string().trim().optional(),
  location: z.string().trim().optional(),
  provinceId: z.string().trim().optional(),
  regencyId: z.string().trim().optional(),
  districtId: z.string().trim().optional(),
  placementLocations: z
    .array(
      z.object({
        provinceId: z.string().trim().min(1),
        regencyId: z.string().trim().nullable().optional(),
        districtId: z.string().trim().nullable().optional(),
      })
    )
    .max(20)
    .optional(),
  description: z.string().trim().optional(),
  status: z.nativeEnum(ProjectStatus).optional(),
  knockoutQuestions: KnockoutQuestionsArraySchema.default([]),
  requiredDocuments: z
    .array(z.nativeEnum(DocumentType))
    .min(1, "Pilih minimal 1 dokumen wajib"),
  initialSlots: z.array(SlotInputSchema).optional(),
});

export async function GET(request: NextRequest) {
  const tenant = await getAuthenticatedTenant();
  if (!tenant) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const statusFilter = request.nextUrl.searchParams.get("status");
  const provinceIdFilter = request.nextUrl.searchParams.get("provinceId");
  const regencyIdFilter = request.nextUrl.searchParams.get("regencyId");
  const categoryFilter = request.nextUrl.searchParams.get("category");

  const parsedStatus = statusFilter
    ? z.nativeEnum(ProjectStatus).safeParse(statusFilter)
    : null;

  const projects = await prisma.project.findMany({
    where: {
      tenantId: tenant.id,
      ...(parsedStatus?.success ? { status: parsedStatus.data } : {}),
      ...(regencyIdFilter
        ? {
            OR: [
              { regencyId: regencyIdFilter },
              { placementLocations: { some: { regencyId: regencyIdFilter } } },
            ],
          }
        : provinceIdFilter
          ? {
              OR: [
                { provinceId: provinceIdFilter },
                {
                  placementLocations: {
                    some: { provinceId: provinceIdFilter },
                  },
                },
              ],
            }
          : {}),
      ...(categoryFilter ? { category: categoryFilter } : {}),
    },
    orderBy: { createdAt: "desc" },
    include: {
      province: { select: { id: true, name: true } },
      regency: { select: { id: true, name: true } },
      placementLocations: {
        select: {
          id: true,
          provinceId: true,
          regencyId: true,
          districtId: true,
          label: true,
        },
      },
      candidates: {
        select: { status: true },
      },
      interviewSlots: {
        select: { status: true },
      },
    },
  });

  const formatted = projects.map((p) => {
    const candidateCounts: Record<string, number> = {};
    for (const c of p.candidates) {
      candidateCounts[c.status] = (candidateCounts[c.status] ?? 0) + 1;
    }
    const availableSlots = p.interviewSlots.filter(
      (s) => s.status === "AVAILABLE"
    ).length;
    const bookedSlots = p.interviewSlots.filter(
      (s) => s.status === "BOOKED"
    ).length;

    return {
      id: p.id,
      tenantId: p.tenantId,
      code: p.code,
      title: p.title,
      category: p.category,
      clientName: p.clientName,
      location: p.location,
      provinceId: p.provinceId,
      regencyId: p.regencyId,
      districtId: p.districtId,
      provinceName: p.province?.name ?? null,
      regencyName: p.regency?.name ?? null,
      placementLocations: p.placementLocations,
      description: p.description,
      status: p.status,
      requiredDocuments: p.requiredDocuments,
      knockoutQuestions: p.knockoutQuestions,
      shortlistToken: p.shortlistToken,
      waMeLink: buildWaMeLink(tenant.waDisplayNumber, p.code),
      totalCandidates: p.candidates.length,
      candidateCounts,
      slotCounts: {
        available: availableSlots,
        booked: bookedSlots,
        total: p.interviewSlots.length,
      },
      createdAt: p.createdAt,
    };
  });

  return NextResponse.json({
    tenant: {
      id: tenant.id,
      name: tenant.name,
      slug: tenant.slug,
      waDisplayNumber: tenant.waDisplayNumber,
      creditBalance: tenant.creditBalance,
    },
    projects: formatted,
  });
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

  const parsed = CreateProjectSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validasi proyek gagal.", issues: parsed.error.issues },
      { status: 400 }
    );
  }

  const rawCode = parsed.data.code.toUpperCase().replace(/\s+/g, "-");
  const normalizedCode = rawCode.startsWith("#") ? rawCode : `#${rawCode}`;

  const parsedSlots: Array<{
    startTime: Date;
    endTime: Date;
    locationOrLink: string | null;
    interviewerName: string | null;
  }> = [];

  for (const s of parsed.data.initialSlots ?? []) {
    try {
      const startTime = parseWibDateTime(s.startTime);
      const endTime = parseWibDateTime(s.endTime);
      if (endTime <= startTime) {
        return NextResponse.json(
          { error: "Jam selesai slot harus setelah jam mulai." },
          { status: 400 }
        );
      }
      parsedSlots.push({
        startTime,
        endTime,
        locationOrLink: s.locationOrLink || null,
        interviewerName: s.interviewerName || null,
      });
    } catch {
      return NextResponse.json(
        { error: "Format tanggal/waktu slot wawancara tidak valid." },
        { status: 400 }
      );
    }
  }

  const explicitRegion = await resolveRegionSelection({
    provinceId: parsed.data.provinceId || null,
    regencyId: parsed.data.regencyId || null,
    districtId: parsed.data.districtId || null,
  });

  const extraPlacementLocations = await resolveLocationSelectionList(
    parsed.data.placementLocations
  );

  const matchedTextRegion =
    !explicitRegion.provinceId &&
    extraPlacementLocations.length === 0 &&
    parsed.data.location
      ? await matchIndonesianRegionFromText(parsed.data.location)
      : null;

  const primaryRegion = explicitRegion.provinceId
    ? explicitRegion
    : extraPlacementLocations[0]
      ? {
          provinceId: extraPlacementLocations[0].provinceId,
          regencyId: extraPlacementLocations[0].regencyId,
          districtId: extraPlacementLocations[0].districtId,
          locationLabel: extraPlacementLocations[0].label,
        }
      : matchedTextRegion ?? explicitRegion;

  const combinedPlacements = await resolveLocationSelectionList([
    ...(primaryRegion.provinceId
      ? [
          {
            provinceId: primaryRegion.provinceId,
            regencyId: primaryRegion.regencyId,
            districtId: primaryRegion.districtId,
          },
        ]
      : []),
    ...(parsed.data.placementLocations ?? []),
  ]);

  const resolvedLocation =
    parsed.data.location || primaryRegion.locationLabel || null;

  try {
    const project = await prisma.$transaction(async (tx) => {
      const created = await tx.project.create({
        data: {
          tenantId: tenant.id,
          code: normalizedCode,
          title: parsed.data.title,
          category: parsed.data.category || null,
          clientName: parsed.data.clientName || null,
          location: resolvedLocation,
          provinceId: primaryRegion.provinceId,
          regencyId: primaryRegion.regencyId,
          districtId: primaryRegion.districtId,
          description: parsed.data.description || null,
          status: parsed.data.status ?? ProjectStatus.ACTIVE,
          knockoutQuestions:
            parsed.data.knockoutQuestions as Prisma.InputJsonValue,
          requiredDocuments: parsed.data.requiredDocuments,
          ...(combinedPlacements.length > 0
            ? {
                placementLocations: {
                  create: combinedPlacements,
                },
              }
            : {}),
        },
      });

      if (parsedSlots.length > 0) {
        await tx.interviewSlot.createMany({
          data: parsedSlots.map((slot) => ({
            projectId: created.id,
            startTime: slot.startTime,
            endTime: slot.endTime,
            locationOrLink: slot.locationOrLink,
            interviewerName: slot.interviewerName,
          })),
        });
      }

      return created;
    });

    return NextResponse.json(
      {
        project,
        waMeLink: buildWaMeLink(tenant.waDisplayNumber, project.code),
      },
      { status: 201 }
    );
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return NextResponse.json(
        {
          error: `Kode proyek ${normalizedCode} sudah digunakan oleh agensi ini.`,
        },
        { status: 409 }
      );
    }
    throw error;
  }
}
