import { Suspense } from "react";
import { connection } from "next/server";
import { Loader2 } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { formatStandardLocationLabel } from "@/lib/regions";
import {
  AdminTenantsClient,
  type AdminTenantDirectoryItem,
} from "./_components/AdminTenantsClient";

async function AdminTenantsContent() {
  await connection();

  const tenants = await prisma.tenant.findMany({
    orderBy: { createdAt: "desc" },
    include: {
      province: { select: { name: true } },
      regency: { select: { name: true } },
      _count: { select: { projects: true, candidates: true } },
    },
  });

  const items: AdminTenantDirectoryItem[] = tenants.map((t) => ({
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
    lowCreditThreshold: t.lowCreditThreshold,
    projectCount: t._count.projects,
    candidateCount: t._count.candidates,
    createdAt: t.createdAt.toISOString(),
  }));

  return <AdminTenantsClient initialTenants={items} />;
}

export default function AdminTenantsPage() {
  return (
    <Suspense
      fallback={
        <div className="flex items-center gap-2 text-sm text-slate-600 py-10">
          <Loader2 className="h-4 w-4 animate-spin text-emerald-600" />
          <span>Memuat daftar tenant agensi...</span>
        </div>
      }
    >
      <AdminTenantsContent />
    </Suspense>
  );
}
