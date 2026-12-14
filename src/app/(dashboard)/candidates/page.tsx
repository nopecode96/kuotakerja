import { Suspense } from "react";
import { connection } from "next/server";
import { Loader2 } from "lucide-react";
import { buildClientShortlistUrl, buildJobsMagicLink } from "@/lib/domains";
import { prisma } from "@/lib/prisma";
import { requireDashboardTenant } from "@/lib/tenant";
import {
  CandidatesPipelineClient,
  type PipelineCandidateItem,
} from "./_components/CandidatesPipelineClient";

async function loadPipelineData() {
  const tenant = await requireDashboardTenant();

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
            shortlistToken: true,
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
        auditLogs: {
          orderBy: { createdAt: "desc" },
          take: 5,
          select: {
            id: true,
            actor: true,
            action: true,
            fromStatus: true,
            toStatus: true,
            notes: true,
            createdAt: true,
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
    shortlistedAt: c.shortlistedAt?.toISOString() ?? null,
    closingDecision: c.closingDecision,
    closingNotes: c.closingNotes,
    closedAt: c.closedAt?.toISOString() ?? null,
    closedBy: c.closedBy,
    rejectionReason: c.rejectionReason,
    magicLinkToken: c.magicLinkToken,
    magicLinkUrl: buildJobsMagicLink(c.magicLinkToken),
    shortlistUrl: buildClientShortlistUrl(c.project.shortlistToken),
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
    auditLogs: c.auditLogs.map((l) => ({
      ...l,
      createdAt: l.createdAt.toISOString(),
    })),
  }));

  return { items, projects };
}

async function CandidatesContent() {
  await connection();
  const data = await loadPipelineData();

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-semibold uppercase tracking-wider text-teal-700">
          Screening, Shortlist &amp; Closing
        </p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
          Pipeline Kandidat
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Pantau kelengkapan dokumen hasil verifikasi Gemini AI, kurasi ke shortlist klien, dan catat keputusan closing akhir.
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
