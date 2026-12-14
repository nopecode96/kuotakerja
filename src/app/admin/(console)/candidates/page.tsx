import { Suspense } from "react";
import { connection } from "next/server";
import { Loader2 } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { formatStandardLocationLabel } from "@/lib/regions";
import {
  AdminCandidatesClient,
  type AdminCandidateDirectoryItem,
} from "./_components/AdminCandidatesClient";

async function AdminCandidatesContent() {
  await connection();

  const [candidates, tenants] = await Promise.all([
    prisma.candidate.findMany({
      orderBy: { updatedAt: "desc" },
      take: 200,
      include: {
        tenant: { select: { name: true } },
        project: { select: { code: true, title: true, category: true } },
        domicileProvince: { select: { name: true } },
        domicileRegency: { select: { name: true } },
        preferredLocations: {
          select: { provinceId: true, regencyId: true, label: true },
        },
      },
    }),
    prisma.tenant.findMany({
      orderBy: { name: "asc" },
      select: { name: true },
    }),
  ]);

  const items: AdminCandidateDirectoryItem[] = candidates.map((c) => ({
    id: c.id,
    fullName: c.fullName,
    waProfileName: c.waProfileName,
    waPhone: c.waPhone,
    domicile:
      formatStandardLocationLabel({
        regencyName: c.domicileRegency?.name,
        provinceName: c.domicileProvince?.name,
      }) || c.domicile,
    domicileProvinceId: c.domicileProvinceId,
    domicileRegencyId: c.domicileRegencyId,
    preferredLocations: c.preferredLocations,
    status: c.status,
    inTalentPool: c.inTalentPool,
    aiMatchScore: c.aiMatchScore,
    tenantName: c.tenant.name,
    projectCode: c.project.code,
    projectTitle: c.project.title,
    projectCategory: c.project.category,
  }));

  return (
    <AdminCandidatesClient
      initialCandidates={items}
      tenantNames={tenants.map((t) => t.name)}
    />
  );
}

export default function AdminCandidatesPage() {
  return (
    <Suspense
      fallback={
        <div className="flex items-center gap-2 text-sm text-slate-600 py-10">
          <Loader2 className="h-4 w-4 animate-spin text-emerald-600" />
          <span>Memuat direktori kandidat lintas agensi...</span>
        </div>
      }
    >
      <AdminCandidatesContent />
    </Suspense>
  );
}
