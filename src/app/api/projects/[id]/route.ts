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

const UpdateProjectSchema = z.object({
  status: z.nativeEnum(ProjectStatus).optional(),
  title: z.string().trim().min(3).optional(),
  category: z.string().trim().nullable().optional(),
  clientName: z.string().trim().nullable().optional(),
  location: z.string().trim().nullable().optional(),
  provinceId: z.string().trim().nullable().optional(),
  regencyId: z.string().trim().nullable().optional(),
  districtId: z.string().trim().nullable().optional(),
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
  description: z.string().trim().nullable().optional(),
  knockoutQuestions: KnockoutQuestionsArraySchema.optional(),
  requiredDocuments: z.array(z.nativeEnum(DocumentType)).min(1).optional(),
});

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
    include: {
      tenant: {
        select: { id: true, name: true, waDisplayNumber: true },
      },
      province: { select: { id: true, name: true } },
      regency: { select: { id: true, name: true } },
      district: { select: { id: true, name: true } },
      placementLocations: {
        select: {
          id: true,
          provinceId: true,
          regencyId: true,
          districtId: true,
          label: true,
        },
      },
      interviewSlots: {
        orderBy: { startTime: "asc" },
        include: {
          candidate: {
            select: { id: true, fullName: true, waPhone: true },
          },
        },
      },
      _count: {
        select: { candidates: true },
      },
    },
  });

  if (!project) {
    return NextResponse.json(
      { error: "Proyek tidak ditemukan." },
      { status: 404 }
    );
  }

  return NextResponse.json({ project });
}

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

  const parsed = UpdateProjectSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Data pembaruan proyek tidak valid.", issues: parsed.error.issues },
      { status: 400 }
    );
  }

  const existing = await prisma.project.findFirst({
    where: { id, tenantId: tenant.id },
    select: { id: true },
  });
  if (!existing) {
    return NextResponse.json(
      { error: "Proyek tidak ditemukan." },
      { status: 404 }
    );
  }

  const hasRegionUpdate =
    parsed.data.provinceId !== undefined ||
    parsed.data.regencyId !== undefined ||
    parsed.data.districtId !== undefined;

  const explicitRegion = hasRegionUpdate
    ? await resolveRegionSelection({
        provinceId: parsed.data.provinceId ?? null,
        regencyId: parsed.data.regencyId ?? null,
        districtId: parsed.data.districtId ?? null,
      })
    : null;

  const resolvedPlacementList =
    parsed.data.placementLocations !== undefined
      ? await resolveLocationSelectionList(parsed.data.placementLocations)
      : null;

  const matchedTextRegion =
    !hasRegionUpdate &&
    resolvedPlacementList === null &&
    parsed.data.location
      ? await matchIndonesianRegionFromText(parsed.data.location)
      : null;

  const region =
    explicitRegion ??
    (resolvedPlacementList && resolvedPlacementList[0]
      ? {
          provinceId: resolvedPlacementList[0].provinceId,
          regencyId: resolvedPlacementList[0].regencyId,
          districtId: resolvedPlacementList[0].districtId,
          locationLabel: resolvedPlacementList[0].label,
        }
      : matchedTextRegion);

  const combinedPlacements =
    resolvedPlacementList !== null
      ? await resolveLocationSelectionList([
          ...(region?.provinceId
            ? [
                {
                  provinceId: region.provinceId,
                  regencyId: region.regencyId,
                  districtId: region.districtId,
                },
              ]
            : []),
          ...(parsed.data.placementLocations ?? []),
        ])
      : null;

  const updated = await prisma.project.update({
    where: { id },
    data: {
      ...(parsed.data.status !== undefined ? { status: parsed.data.status } : {}),
      ...(parsed.data.title !== undefined ? { title: parsed.data.title } : {}),
      ...(parsed.data.category !== undefined
        ? { category: parsed.data.category }
        : {}),
      ...(parsed.data.clientName !== undefined
        ? { clientName: parsed.data.clientName }
        : {}),
      ...(parsed.data.location !== undefined
        ? { location: parsed.data.location }
        : region?.locationLabel
          ? { location: region.locationLabel }
          : {}),
      ...(region
        ? {
            provinceId: region.provinceId,
            regencyId: region.regencyId,
            districtId: region.districtId,
          }
        : {}),
      ...(combinedPlacements !== null
        ? {
            placementLocations: {
              deleteMany: {},
              create: combinedPlacements,
            },
          }
        : {}),
      ...(parsed.data.description !== undefined
        ? { description: parsed.data.description }
        : {}),
      ...(parsed.data.knockoutQuestions !== undefined
        ? {
            knockoutQuestions:
              parsed.data.knockoutQuestions as Prisma.InputJsonValue,
          }
        : {}),
      ...(parsed.data.requiredDocuments !== undefined
        ? { requiredDocuments: parsed.data.requiredDocuments }
        : {}),
    },
  });

  return NextResponse.json({ project: updated });
}
