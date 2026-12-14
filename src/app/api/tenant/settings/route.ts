import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getAuthenticatedTenant } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { resolveRegionSelection } from "@/lib/regions";

const UpdateTenantSettingsSchema = z.object({
  name: z.string().trim().min(2, "Nama agensi minimal 2 karakter"),
  waDisplayNumber: z
    .string()
    .trim()
    .regex(/^\d{8,16}$/, "Nomor WhatsApp harus berupa angka 8–16 digit (contoh 62812...)"),
  headquartersLabel: z.string().trim().max(160).nullable().optional(),
  provinceId: z.string().trim().nullable().optional(),
  regencyId: z.string().trim().nullable().optional(),
  districtId: z.string().trim().nullable().optional(),
});

export async function GET() {
  const tenant = await getAuthenticatedTenant();
  if (!tenant) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const record = await prisma.tenant.findUnique({
    where: { id: tenant.id },
    select: {
      id: true,
      name: true,
      slug: true,
      email: true,
      waDisplayNumber: true,
      waPhoneNumberId: true,
      headquartersLabel: true,
      provinceId: true,
      regencyId: true,
      districtId: true,
      province: { select: { name: true } },
      regency: { select: { name: true } },
      district: { select: { name: true } },
    },
  });

  return NextResponse.json({ tenant: record });
}

export async function PATCH(request: NextRequest) {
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

  const parsed = UpdateTenantSettingsSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Data pengaturan agensi tidak valid.", issues: parsed.error.issues },
      { status: 400 }
    );
  }

  const resolvedRegion =
    parsed.data.provinceId || parsed.data.regencyId || parsed.data.districtId
      ? await resolveRegionSelection({
          provinceId: parsed.data.provinceId ?? null,
          regencyId: parsed.data.regencyId ?? null,
          districtId: parsed.data.districtId ?? null,
        })
      : {
          provinceId: null,
          regencyId: null,
          districtId: null,
          locationLabel: null,
        };

  const updated = await prisma.tenant.update({
    where: { id: tenant.id },
    data: {
      name: parsed.data.name,
      waDisplayNumber: parsed.data.waDisplayNumber,
      provinceId: resolvedRegion.provinceId,
      regencyId: resolvedRegion.regencyId,
      districtId: resolvedRegion.districtId,
      headquartersLabel:
        parsed.data.headquartersLabel ?? resolvedRegion.locationLabel ?? null,
    },
    select: {
      id: true,
      name: true,
      waDisplayNumber: true,
      headquartersLabel: true,
      provinceId: true,
      regencyId: true,
      districtId: true,
    },
  });

  return NextResponse.json({ tenant: updated });
}
