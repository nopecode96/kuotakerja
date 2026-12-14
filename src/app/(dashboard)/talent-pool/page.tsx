import { Suspense } from "react";
import { connection } from "next/server";
import { CandidateStatus, ProjectStatus } from "@prisma/client";
import { Loader2 } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { resolveActiveTenant } from "@/lib/tenant";
import {
  TalentPoolClient,
  type PoolCandidateItem,
} from "./_components/TalentPoolClient";

async function loadTalentPoolData() {
  const tenant = await resolveActiveTenant();
  if (!tenant) return null;

  const [candidates, activeProjects] = await Promise.all([
    prisma.candidate.findMany({
      where: {
        tenantId: tenant.id,
        OR: [
          { inTalentPool: true },
          {
            status: {
              in: [
                CandidateStatus.WARM_POOL,
                CandidateStatus.VERIFIED,
                CandidateStatus.INTERVIEW_SCHEDULED,
                CandidateStatus.WAITLIST,
              ],
            },
          },
        ],
      },
      orderBy: { updatedAt: "desc" },
      include: {
        project: { select: { code: true, title: true } },
      },
    }),
    prisma.project.findMany({
      where: { tenantId: tenant.id, status: ProjectStatus.ACTIVE },
      orderBy: { createdAt: "desc" },
      select: { id: true, code: true, title: true },
    }),
  ]);

  const items: PoolCandidateItem[] = candidates.map((c) => ({
    id: c.id,
    fullName: c.fullName,
    waProfileName: c.waProfileName,
    waPhone: c.waPhone,
    domicile: c.domicile,
    status: c.status,
    inTalentPool: c.inTalentPool,
    talentPoolNotes: c.talentPoolNotes,
    projectCode: c.project.code,
    projectTitle: c.project.title,
  }));

  return { items, activeProjects };
}

async function TalentPoolContent() {
  await connection();
  const data = await loadTalentPoolData();
  if (!data) return null;

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-semibold uppercase tracking-wider text-teal-700">
          Re-Engagement Kandidat
        </p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
          Warm Talent Pool
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Database kandidat terverifikasi yang siap dipanggil kembali untuk proyek penempatan baru tanpa biaya screening ulang.
        </p>
      </div>

      <TalentPoolClient
        initialCandidates={data.items}
        activeProjects={data.activeProjects}
      />
    </div>
  );
}

export default function TalentPoolPage() {
  return (
    <Suspense
      fallback={
        <div className="flex items-center gap-2 text-sm text-slate-600 py-8">
          <Loader2 className="h-4 w-4 animate-spin text-emerald-600" />
          <span>Memuat Warm Talent Pool...</span>
        </div>
      }
    >
      <TalentPoolContent />
    </Suspense>
  );
}
