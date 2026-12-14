import { Suspense } from "react";
import { headers } from "next/headers";
import { connection } from "next/server";
import { ReplacementClaimStatus } from "@prisma/client";
import { Loader2 } from "lucide-react";
import { buildClientShortlistUrl, buildJobsMagicLink } from "@/lib/domains";
import { prisma } from "@/lib/prisma";
import {
  computeCandidateLocationMatch,
  formatStandardLocationLabel,
} from "@/lib/regions";
import { requireDashboardTenant } from "@/lib/tenant";
import {
  CandidatesPipelineClient,
  type PipelineCandidateItem,
} from "./_components/CandidatesPipelineClient";

async function loadPipelineData() {
  const [tenant, hdrs] = await Promise.all([requireDashboardTenant(), headers()]);

  const [candidates, projects, openClaims] = await Promise.all([
    prisma.candidate.findMany({
      where: { tenantId: tenant.id },
      orderBy: { updatedAt: "desc" },
      include: {
        project: {
          select: {
            id: true,
            code: true,
            title: true,
            category: true,
            shortlistToken: true,
            requiredDocuments: true,
            provinceId: true,
            regencyId: true,
            placementLocations: {
              select: {
                provinceId: true,
                regencyId: true,
                label: true,
              },
            },
          },
        },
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
            attendanceStatus: true,
            qrCheckinToken: true,
            checkedInAt: true,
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
    prisma.replacementClaim.findMany({
      where: { tenantId: tenant.id, status: ReplacementClaimStatus.OPEN },
      orderBy: { createdAt: "desc" },
      include: {
        project: { select: { code: true, title: true } },
        originalCandidate: { select: { fullName: true, waPhone: true } },
      },
    }),
  ]);

  const items: PipelineCandidateItem[] = candidates.map((c) => {
    const locationMatch = computeCandidateLocationMatch(
      {
        domicileProvinceId: c.domicileProvinceId,
        domicileRegencyId: c.domicileRegencyId,
        preferredLocations: c.preferredLocations,
      },
      {
        provinceId: c.project.provinceId,
        regencyId: c.project.regencyId,
        placementLocations: c.project.placementLocations,
      }
    );

    return {
      id: c.id,
      fullName: c.fullName,
      waProfileName: c.waProfileName,
      waPhone: c.waPhone,
      nik: c.nik,
      domicile:
        formatStandardLocationLabel({
          regencyName: c.domicileRegency?.name,
          provinceName: c.domicileProvince?.name,
        }) || c.domicile,
      domicileProvinceId: c.domicileProvinceId,
      domicileRegencyId: c.domicileRegencyId,
      preferredLocations: c.preferredLocations,
      locationMatch,
      status: c.status,
      inTalentPool: c.inTalentPool,
      shortlistedAt: c.shortlistedAt?.toISOString() ?? null,
      closingDecision: c.closingDecision,
      closingNotes: c.closingNotes,
      closedAt: c.closedAt?.toISOString() ?? null,
      closedBy: c.closedBy,
      rejectionReason: c.rejectionReason,
      magicLinkToken: c.magicLinkToken,
      magicLinkUrl: buildJobsMagicLink(c.magicLinkToken, hdrs),
      shortlistUrl: buildClientShortlistUrl(c.project.shortlistToken, hdrs),
      aiMatchScore: c.aiMatchScore,
      aiSummary: c.aiSummary,
      pdpConsentAt: c.pdpConsentAt?.toISOString() ?? null,
      createdAt: c.createdAt.toISOString(),
      project: {
        id: c.project.id,
        code: c.project.code,
        title: c.project.title,
        category: c.project.category,
        shortlistToken: c.project.shortlistToken,
        requiredDocuments: c.project.requiredDocuments,
      },
      documents: c.documents.map((d) => ({
        ...d,
        expiryDate: d.expiryDate?.toISOString() ?? null,
      })),
      interviewSlot: c.interviewSlot
        ? {
            startTime: c.interviewSlot.startTime.toISOString(),
            endTime: c.interviewSlot.endTime.toISOString(),
            locationOrLink: c.interviewSlot.locationOrLink,
            attendanceStatus: c.interviewSlot.attendanceStatus,
            qrCheckinToken: c.interviewSlot.qrCheckinToken,
            checkedInAt: c.interviewSlot.checkedInAt?.toISOString() ?? null,
          }
        : null,
      auditLogs: c.auditLogs.map((l) => ({
        ...l,
        createdAt: l.createdAt.toISOString(),
      })),
    };
  });

  return {
    items,
    projects,
    openClaims: openClaims.map((cl) => ({
      id: cl.id,
      projectCode: cl.project.code,
      projectTitle: cl.project.title,
      originalCandidateName:
        cl.originalCandidate.fullName || cl.originalCandidate.waPhone,
      reason: cl.reason,
      guaranteeExpiresAt: cl.guaranteeExpiresAt.toISOString(),
    })),
  };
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
        initialOpenClaims={data.openClaims}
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
