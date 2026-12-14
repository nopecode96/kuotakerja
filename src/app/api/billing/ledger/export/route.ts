import { CreditEntryType } from "@prisma/client";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { isAdminAuthenticated } from "@/lib/admin-auth";
import { getAuthenticatedTenant } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

function escapeCsv(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return "";
  const str = String(value);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export async function GET(request: NextRequest) {
  const scope = request.nextUrl.searchParams.get("scope");
  const isAdminScope = scope === "admin";

  let tenantIdFilter: string | undefined;
  if (isAdminScope) {
    if (!(await isAdminAuthenticated())) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const requestedTenantId = request.nextUrl.searchParams.get("tenantId");
    if (requestedTenantId) tenantIdFilter = requestedTenantId;
  } else {
    const tenant = await getAuthenticatedTenant();
    if (!tenant) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    tenantIdFilter = tenant.id;
  }

  const typeParam = request.nextUrl.searchParams.get("type");
  const parsedType = typeParam
    ? z.nativeEnum(CreditEntryType).safeParse(typeParam)
    : null;
  const q = request.nextUrl.searchParams.get("q")?.trim();

  const entries = await prisma.creditLedger.findMany({
    where: {
      ...(tenantIdFilter ? { tenantId: tenantIdFilter } : {}),
      ...(parsedType?.success ? { type: parsedType.data } : {}),
      ...(q
        ? {
            OR: [
              { description: { contains: q, mode: "insensitive" } },
              { idempotencyKey: { contains: q, mode: "insensitive" } },
            ],
          }
        : {}),
    },
    orderBy: { createdAt: "desc" },
    take: 1000,
    include: {
      tenant: { select: { name: true, slug: true } },
      project: { select: { code: true } },
    },
  });

  const headers = [
    "Tanggal (WIB)",
    "Agensi",
    "Tipe Mutasi",
    "Delta Kredit",
    "Saldo Setelah",
    "Kode Proyek",
    "Keterangan",
    "Idempotency Key",
    "Masa Berlaku",
  ];

  const rows = entries.map((e) => [
    new Intl.DateTimeFormat("sv-SE", {
      timeZone: "Asia/Jakarta",
      dateStyle: "short",
      timeStyle: "medium",
    }).format(e.createdAt),
    e.tenant.name,
    e.type,
    e.delta,
    e.balanceAfter,
    e.project?.code ?? "",
    e.description,
    e.idempotencyKey ?? "",
    e.expiresAt
      ? new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Jakarta" }).format(
          e.expiresAt
        )
      : "",
  ]);

  const csv = [
    headers.map(escapeCsv).join(","),
    ...rows.map((r) => r.map(escapeCsv).join(",")),
  ].join("\n");

  return new NextResponse(csv, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="kuotakerja-ledger-${new Date().toISOString().slice(0, 10)}.csv"`,
    },
  });
}
