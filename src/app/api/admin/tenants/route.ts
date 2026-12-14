import { Prisma } from "@prisma/client";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { isAdminAuthenticated } from "@/lib/admin-auth";
import { topUpCredits } from "@/lib/credits";
import { hashPassword } from "@/lib/password";
import { prisma } from "@/lib/prisma";
import { formatStandardLocationLabel, resolveRegionSelection } from "@/lib/regions";

const AdminActionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("CREATE_TENANT"),
    name: z.string().trim().min(2),
    slug: z
      .string()
      .trim()
      .min(2)
      .regex(/^[a-z0-9-]+$/, "Slug hanya boleh huruf kecil, angka, dan tanda hubung"),
    email: z.string().trim().email(),
    password: z.string().min(6),
    waPhoneNumberId: z.string().trim().min(3),
    waDisplayNumber: z.string().trim().min(8),
    initialCredits: z.number().int().min(0).default(100),
    headquartersLabel: z.string().trim().max(160).optional(),
    provinceId: z.string().trim().optional(),
    regencyId: z.string().trim().optional(),
    districtId: z.string().trim().optional(),
  }),
  z.object({
    action: z.literal("TOPUP_TENANT"),
    tenantId: z.string().min(1),
    amount: z.number().int().positive(),
    description: z.string().trim().min(2),
  }),
]);

export async function GET() {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const startMs = Date.now();
  await prisma.$queryRaw`SELECT 1`;
  const dbLatencyMs = Date.now() - startMs;

  const [tenants, ledger, projectCount, candidateCount] = await Promise.all([
    prisma.tenant.findMany({
      orderBy: { createdAt: "desc" },
      include: {
        province: { select: { name: true } },
        regency: { select: { name: true } },
        _count: {
          select: { projects: true, candidates: true },
        },
      },
    }),
    prisma.creditLedger.findMany({
      orderBy: { createdAt: "desc" },
      take: 40,
      include: {
        tenant: { select: { name: true, slug: true } },
        project: { select: { code: true } },
      },
    }),
    prisma.project.count(),
    prisma.candidate.count(),
  ]);

  return NextResponse.json({
    health: {
      database: "healthy",
      dbLatencyMs,
      totalTenants: tenants.length,
      totalProjects: projectCount,
      totalCandidates: candidateCount,
      totalCredits: tenants.reduce((acc, t) => acc + t.creditBalance, 0),
    },
    tenants: tenants.map((t) => ({
      id: t.id,
      name: t.name,
      slug: t.slug,
      email: t.email,
      waPhoneNumberId: t.waPhoneNumberId,
      waDisplayNumber: t.waDisplayNumber,
      headquartersLabel:
        formatStandardLocationLabel({
          regencyName: t.regency?.name,
          provinceName: t.province?.name,
        }) || t.headquartersLabel,
      creditBalance: t.creditBalance,
      projectCount: t._count.projects,
      candidateCount: t._count.candidates,
      createdAt: t.createdAt,
    })),
    ledger,
  });
}

export async function POST(request: NextRequest) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = AdminActionSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Data tidak valid.", issues: parsed.error.issues },
      { status: 400 }
    );
  }

  if (parsed.data.action === "TOPUP_TENANT") {
    const res = await topUpCredits({
      tenantId: parsed.data.tenantId,
      amount: parsed.data.amount,
      description: parsed.data.description,
    });
    return NextResponse.json({ ok: true, result: res });
  }

  const region =
    parsed.data.provinceId || parsed.data.regencyId || parsed.data.districtId
      ? await resolveRegionSelection({
          provinceId: parsed.data.provinceId ?? null,
          regencyId: parsed.data.regencyId ?? null,
          districtId: parsed.data.districtId ?? null,
        })
      : null;

  try {
    const created = await prisma.tenant.create({
      data: {
        name: parsed.data.name,
        slug: parsed.data.slug,
        email: parsed.data.email.toLowerCase(),
        passwordHash: hashPassword(parsed.data.password),
        waPhoneNumberId: parsed.data.waPhoneNumberId,
        waDisplayNumber: parsed.data.waDisplayNumber.replace(/\D/g, ""),
        headquartersLabel:
          parsed.data.headquartersLabel || region?.locationLabel || null,
        provinceId: region?.provinceId ?? null,
        regencyId: region?.regencyId ?? null,
        districtId: region?.districtId ?? null,
        creditBalance: 0,
      },
    });

    if (parsed.data.initialCredits > 0) {
      await topUpCredits({
        tenantId: created.id,
        amount: parsed.data.initialCredits,
        description: "Initial Admin Credit Allocation",
        idempotencyKey: `admin:init:${created.id}`,
      });
    }

    return NextResponse.json({ ok: true, tenantId: created.id }, { status: 201 });
  } catch (err) {
    if (
      err instanceof Prisma.PrismaClientKnownRequestError &&
      err.code === "P2002"
    ) {
      return NextResponse.json(
        { error: "Slug, email, atau waPhoneNumberId sudah terdaftar." },
        { status: 409 }
      );
    }
    throw err;
  }
}
