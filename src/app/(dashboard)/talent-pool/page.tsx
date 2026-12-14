import { Suspense } from "react";
import { connection } from "next/server";
import {
  CandidateStatus,
  ProjectStatus,
  ReplacementClaimStatus,
} from "@prisma/client";
import { Loader2 } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { formatStandardLocationLabel } from "@/lib/regions";
import { requireDashboardTenant } from "@/lib/tenant";
import { getWhatsAppQueueCounts } from "@/lib/whatsapp-queue";
import {
  TalentPoolClient,
  type PoolActiveProject,
  type PoolCandidateItem,
  type PoolReplacementClaim,
} from "./_components/TalentPoolClient";

async function loadTalentPoolData() {
  const tenant = await requireDashboardTenant();

  const [candidates, activeProjects, openClaims, queueCounts] =
    await Promise.all([
      prisma.candidate.findMany({
        where: {
          tenantId: tenant.id,
          anonymizedAt: null,
          OR: [
            { inTalentPool: true },
            {
              status: {
                in: [
                  CandidateStatus.WARM_POOL,
                  CandidateStatus.VERIFIED,
                  CandidateStatus.INTERVIEW_SCHEDULED,
                  CandidateStatus.SHORTLISTED,
                  CandidateStatus.WAITLIST,
                ],
              },
            },
          ],
        },
        orderBy: { updatedAt: "desc" },
        include: {
          project: { select: { code: true, title: true, category: true } },
          domicileProvince: { select: { name: true } },
          domicileRegency: { select: { name: true } },
          preferredLocations: {
            select: {
              provinceId: true,
              regencyId: true,
              districtId: true,
              label: true,
            },
          },
        },
      }),
      prisma.project.findMany({
        where: { tenantId: tenant.id, status: ProjectStatus.ACTIVE },
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          code: true,
          title: true,
          category: true,
          location: true,
          provinceId: true,
          regencyId: true,
          province: { select: { name: true } },
          regency: { select: { name: true } },
          placementLocations: {
            select: {
              provinceId: true,
              regencyId: true,
              label: true,
            },
          },
        },
      }),
      prisma.replacementClaim.findMany({
        where: {
          tenantId: tenant.id,
          status: ReplacementClaimStatus.OPEN,
          guaranteeExpiresAt: { gt: new Date() },
        },
        orderBy: { createdAt: "desc" },
        include: {
          project: { select: { id: true, code: true, title: true } },
          originalCandidate: { select: { fullName: true, waPhone: true } },
        },
      }),
      getWhatsAppQueueCounts(tenant.id),
    ]);

  const items: PoolCandidateItem[] = candidates.map((c) => ({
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
    talentPoolNotes: c.talentPoolNotes,
    projectCode: c.project.code,
    projectTitle: c.project.title,
    projectCategory: c.project.category,
  }));

  const projectItems: PoolActiveProject[] = activeProjects.map((p) => ({
    id: p.id,
    code: p.code,
    title: p.title,
    category: p.category,
    locationLabel:
      formatStandardLocationLabel({
        regencyName: p.regency?.name,
        provinceName: p.province?.name,
      }) || p.location,
    provinceId: p.provinceId,
    regencyId: p.regencyId,
    placementLocations: p.placementLocations,
  }));

  const claimItems: PoolReplacementClaim[] = openClaims.map((cl) => ({
    id: cl.id,
    projectId: cl.project.id,
    projectCode: cl.project.code,
    projectTitle: cl.project.title,
    originalCandidateName:
      cl.originalCandidate.fullName || cl.originalCandidate.waPhone,
    reason: cl.reason,
  }));

  return {
    items,
    activeProjects: projectItems,
    openClaims: claimItems,
    queueCounts,
  };
}

async function TalentPoolContent({
  searchParams,
}: {
  searchParams: Promise<{ replacementClaimId?: string }>;
}) {
  await connection();
  const [data, sp] = await Promise.all([loadTalentPoolData(), searchParams]);
  if (!data) return null;

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-semibold uppercase tracking-wider text-teal-700">
          Re-Engagement, Broadcast Antrean WA &amp; Garansi Pengganti
        </p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
          Warm Talent Pool
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Filter kandidat lintas lokasi &amp; kategori, kirim broadcast WhatsApp bertahap melalui antrean, dan penuhi klaim Replacement Guarantee tanpa potongan kuota baru.
        </p>
      </div>

      <TalentPoolClient
        initialCandidates={data.items}
        activeProjects={data.activeProjects}
        initialOpenClaims={data.openClaims}
        initialSelectedClaimId={sp.replacementClaimId ?? ""}
        initialQueueCounts={data.queueCounts}
      />
    </div>
  );
}

export default function TalentPoolPage({
  searchParams,
}: {
  searchParams: Promise<{ replacementClaimId?: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="flex items-center gap-2 text-sm text-slate-600 py-8">
          <Loader2 className="h-4 w-4 animate-spin text-emerald-600" />
          <span>Memuat Warm Talent Pool...</span>
        </div>
      }
    >
      <TalentPoolContent searchParams={searchParams} />
    </Suspense>
  );
}
