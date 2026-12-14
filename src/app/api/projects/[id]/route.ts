import { DocumentType, Prisma, ProjectStatus } from "@prisma/client";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getAuthenticatedTenant } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { KnockoutQuestionsArraySchema } from "@/lib/screening";

const UpdateProjectSchema = z.object({
  status: z.nativeEnum(ProjectStatus).optional(),
  title: z.string().trim().min(3).optional(),
  clientName: z.string().trim().nullable().optional(),
  location: z.string().trim().nullable().optional(),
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

  const updated = await prisma.project.update({
    where: { id },
    data: {
      ...(parsed.data.status !== undefined ? { status: parsed.data.status } : {}),
      ...(parsed.data.title !== undefined ? { title: parsed.data.title } : {}),
      ...(parsed.data.clientName !== undefined
        ? { clientName: parsed.data.clientName }
        : {}),
      ...(parsed.data.location !== undefined
        ? { location: parsed.data.location }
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
