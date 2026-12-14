import { Suspense } from "react";
import { connection } from "next/server";
import { Loader2 } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { resolveActiveTenant } from "@/lib/tenant";
import {
  CandidatesPipelineClient,
  type PipelineCandidateItem,
} from "./_components/CandidatesPipelineClient";

async function loadPipelineData() {
  const tenant = await resolveActiveTenant();
  if (!tenant) return null;

  const [candidates, projects] = await Promise.all([
    prisma.candidate.findMany({
      where: { tenantId: tenant.id },
      orderBy: { updatedAt: "desc" },
      include: {
        project: {
          select: {
            id: true,
            code: true,
            title: true,
            requiredDocuments: true,
          },
        },
        documents: {
          select: {
            id: true,
            type: true,
            verificationStatus: true,
            expiryDate: true,
            aiFailureReason: true,
          },
        },
        interviewSlot: {
          select: {
            startTime: true,
            endTime: true,
            locationOrLink: true,
          },
        },
      },
    }),
    prisma.project.findMany({
      where: { tenantId: tenant.id },
      orderBy: { createdAt: "desc" },
      select: { id: true, code: true, title: true },
    }),
  ]);

  const items: PipelineCandidateItem[] = candidates.map((c) => ({
    id: c.id,
    fullName: c.fullName,
    waProfileName: c.waProfileName,
    waPhone: c.waPhone,
    nik: c.nik,
    domicile: c.domicile,
    status: c.status,
    inTalentPool: c.inTalentPool,
    rejectionReason: c.rejectionReason,
    magicLinkToken: c.magicLinkToken,
    createdAt: c.createdAt.toISOString(),
    project: c.project,
    documents: c.documents.map((d) => ({
      ...d,
      expiryDate: d.expiryDate?.toISOString() ?? null,
    })),
    interviewSlot: c.interviewSlot
      ? {
          startTime: c.interviewSlot.startTime.toISOString(),
          endTime: c.interviewSlot.endTime.toISOString(),
          locationOrLink: c.interviewSlot.locationOrLink,
        }
      : null,
  }));

  return { items, projects };
}

async function CandidatesContent() {
  await connection();
  const data = await loadPipelineData();
  if (!data) return null;

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-semibold uppercase tracking-wider text-teal-700">
          Screening & Verifikasi
        </p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
          Pipeline Kandidat
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Pantau kelengkapan dokumen hasil verifikasi Gemini AI, jadwal interview, dan pindahkan kandidat potensial ke Warm Talent Pool.
        </p>
      </div>

      <CandidatesPipelineClient
        initialCandidates={data.items}
        projects={data.projects}
      />
    </div>
  );
}

export default function CandidatesPage() {
  return (
    <Suspense
      fallback={
        <div className="flex items-center gap-2 text-sm text-slate-600 py-8">
          <Loader2 className="h-4 w-4 animate-spin text-emerald-600" />
          <span>Memuat pipeline kandidat...</span>
        </div>
      }
    >
      <CandidatesContent />
    </Suspense>
  );
}
