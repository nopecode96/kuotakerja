import { Suspense } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Loader2 } from "lucide-react";
import { BrandLogo } from "@/components/BrandLogo";
import { isAdminAuthenticated } from "@/lib/admin-auth";
import { prisma } from "@/lib/prisma";
import { formatStandardLocationLabel } from "@/lib/regions";
import { AdminDashboardClient } from "./_components/AdminDashboardClient";

async function loadAdminData() {
  const startMs = Date.now();
  await prisma.$queryRaw`SELECT 1`;
  const dbLatencyMs = Date.now() - startMs;

  const [tenants, ledger, projectCount, candidateCount, candidates] =
    await Promise.all([
      prisma.tenant.findMany({
        orderBy: { createdAt: "desc" },
        include: {
          province: { select: { name: true } },
          regency: { select: { name: true } },
          _count: { select: { projects: true, candidates: true } },
        },
      }),
      prisma.creditLedger.findMany({
        orderBy: { createdAt: "desc" },
        take: 40,
        include: {
          tenant: { select: { name: true } },
          project: { select: { code: true } },
        },
      }),
      prisma.project.count(),
      prisma.candidate.count(),
      prisma.candidate.findMany({
        orderBy: { updatedAt: "desc" },
        take: 80,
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
    ]);

  return {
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
    })),
    ledger: ledger.map((l) => ({
      id: l.id,
      delta: l.delta,
      balanceAfter: l.balanceAfter,
      type: l.type,
      description: l.description,
      createdAt: l.createdAt.toISOString(),
      tenantName: l.tenant.name,
      projectCode: l.project?.code ?? null,
    })),
    candidates: candidates.map((c) => ({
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
      tenantName: c.tenant.name,
      projectCode: c.project.code,
      projectTitle: c.project.title,
      projectCategory: c.project.category,
    })),
  };
}

async function AdminContent() {
  await connection();
  if (!(await isAdminAuthenticated())) {
    redirect("/admin/login");
  }

  const data = await loadAdminData();

  return (
    <main className="min-h-screen bg-[#faf8f5] text-slate-900 py-8 sm:py-10 px-4 sm:px-6 lg:px-8">
      <div className="mx-auto w-full max-w-7xl space-y-6">
        <BrandLogo size="md" subtitle="SaaS Admin Portal" />
        <AdminDashboardClient
          health={data.health}
          initialTenants={data.tenants}
          initialLedger={data.ledger}
          initialCandidates={data.candidates}
        />
      </div>
    </main>
  );
}

export default function AdminPortalPage() {
  return (
    <Suspense
      fallback={
        <main className="min-h-screen bg-[#faf8f5] flex items-center justify-center p-6">
          <Loader2 className="h-5 w-5 animate-spin text-emerald-600" />
        </main>
      }
    >
      <AdminContent />
    </Suspense>
  );
}
