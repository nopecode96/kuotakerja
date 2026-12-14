import { Suspense } from "react";
import { connection } from "next/server";
import { CandidateStatus, SlotStatus } from "@prisma/client";
import {
  AlertCircle,
  Briefcase,
  Clock,
  Loader2,
  MapPin,
  ShieldCheck,
} from "lucide-react";
import { BrandLogo } from "@/components/BrandLogo";
import { maskNik, maskPhone } from "@/lib/pdp";
import { prisma } from "@/lib/prisma";
import {
  computeCandidateLocationMatch,
  formatStandardLocationLabel,
} from "@/lib/regions";
import {
  ShortlistPortalClient,
  type ShortlistPortalCandidate,
} from "./_components/ShortlistPortalClient";

async function loadShortlistData(token: string) {
  const now = new Date();
  const project = await prisma.project.findUnique({
    where: { shortlistToken: token },
    include: {
      tenant: {
        select: { name: true },
      },
      province: { select: { name: true } },
      regency: { select: { name: true } },
      placementLocations: {
        select: {
          provinceId: true,
          regencyId: true,
          label: true,
        },
      },
      interviewSlots: {
        where: {
          status: SlotStatus.AVAILABLE,
          candidateId: null,
          startTime: { gt: now },
        },
        orderBy: { startTime: "asc" },
        take: 10,
      },
      candidates: {
        where: {
          OR: [
            { shortlistedAt: { not: null } },
            {
              status: {
                in: [
                  CandidateStatus.VERIFIED,
                  CandidateStatus.INTERVIEW_SCHEDULED,
                  CandidateStatus.SHORTLISTED,
                  CandidateStatus.HIRED,
                ],
              },
            },
          ],
        },
        orderBy: [{ shortlistedAt: "desc" }, { updatedAt: "desc" }],
        include: {
          domicileProvince: { select: { name: true } },
          domicileRegency: { select: { name: true } },
          preferredLocations: {
            select: {
              provinceId: true,
              regencyId: true,
              label: true,
            },
          },
          documents: {
            where: { verificationStatus: "VERIFIED" },
            orderBy: { type: "asc" },
            select: {
              id: true,
              type: true,
              expiryDate: true,
            },
          },
          interviewSlot: {
            select: {
              startTime: true,
              endTime: true,
              locationOrLink: true,
              attendanceStatus: true,
              checkedInAt: true,
            },
          },
        },
      },
    },
  });

  if (!project) return { status: "NOT_FOUND" as const };

  if (
    project.shortlistExpiresAt &&
    project.shortlistExpiresAt.getTime() < now.getTime()
  ) {
    return { status: "EXPIRED" as const };
  }

  const totalApplicants = await prisma.candidate.count({
    where: { projectId: project.id },
  });

  return { status: "OK" as const, project, totalApplicants };
}

async function ShortlistContent({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  await connection();
  const { token } = await params;
  const loaded = await loadShortlistData(token);

  if (loaded.status === "NOT_FOUND") {
    return (
      <main className="min-h-screen bg-[#faf8f5] flex items-center justify-center p-4">
        <div className="max-w-md w-full rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-xs space-y-3">
          <AlertCircle className="mx-auto h-10 w-10 text-rose-500" />
          <h1 className="text-lg font-bold text-slate-900">
            Shortlist Tidak Ditemukan
          </h1>
          <p className="text-sm text-slate-600">
            Tautan daftar kandidat klien ini tidak valid atau sudah dicabut.
          </p>
        </div>
      </main>
    );
  }

  if (loaded.status === "EXPIRED") {
    return (
      <main className="min-h-screen bg-[#faf8f5] flex items-center justify-center p-4">
        <div className="max-w-md w-full rounded-2xl border border-amber-200 bg-white p-6 text-center shadow-xs space-y-3">
          <Clock className="mx-auto h-10 w-10 text-amber-500" />
          <h1 className="text-lg font-bold text-slate-900">
            Tautan Shortlist Kedaluwarsa
          </h1>
          <p className="text-sm text-slate-600">
            Masa akses portal shortlist klien ini telah berakhir. Hubungi agensi Anda untuk tautan terbaru.
          </p>
        </div>
      </main>
    );
  }

  const { project, totalApplicants } = loaded;

  const clientCandidates: ShortlistPortalCandidate[] = project.candidates.map(
    (c) => {
      const domicileLabel =
        formatStandardLocationLabel({
          regencyName: c.domicileRegency?.name,
          provinceName: c.domicileProvince?.name,
        }) || c.domicile;

      const locationMatch = computeCandidateLocationMatch(
        {
          domicileProvinceId: c.domicileProvinceId,
          domicileRegencyId: c.domicileRegencyId,
          preferredLocations: c.preferredLocations,
        },
        {
          provinceId: project.provinceId,
          regencyId: project.regencyId,
          placementLocations: project.placementLocations,
        }
      );

      return {
        id: c.id,
        fullName: c.fullName,
        waProfileName: c.waProfileName,
        maskedPhone: maskPhone(c.waPhone),
        maskedNik: maskNik(c.nik),
        domicileLabel,
        locationMatch,
        status: c.status,
        shortlistedAt: c.shortlistedAt?.toISOString() ?? null,
        clientDecision: c.clientDecision,
        clientDecisionAt: c.clientDecisionAt?.toISOString() ?? null,
        clientDecisionNotes: c.clientDecisionNotes,
        closingDecision: c.closingDecision,
        closingNotes: c.closingNotes,
        closedAt: c.closedAt?.toISOString() ?? null,
        aiMatchScore: c.aiMatchScore,
        aiSummary: c.aiSummary,
        aiStrengths: c.aiStrengths,
        pdpConsentAt: c.pdpConsentAt?.toISOString() ?? null,
        documents: c.documents.map((d) => ({
          id: d.id,
          type: d.type,
          expiryDate: d.expiryDate?.toISOString() ?? null,
        })),
        interviewSlot: c.interviewSlot
          ? {
              startTime: c.interviewSlot.startTime.toISOString(),
              endTime: c.interviewSlot.endTime.toISOString(),
              locationOrLink: c.interviewSlot.locationOrLink,
              attendanceStatus: c.interviewSlot.attendanceStatus,
              checkedInAt: c.interviewSlot.checkedInAt?.toISOString() ?? null,
            }
          : null,
      };
    }
  );

  const funnelCounts = {
    totalApplicants,
    verifiedCount: project.candidates.length,
    scheduledCount: project.candidates.filter(
      (c) => c.status === CandidateStatus.INTERVIEW_SCHEDULED || Boolean(c.interviewSlot)
    ).length,
    hiredCount: project.candidates.filter(
      (c) => c.status === CandidateStatus.HIRED
    ).length,
  };

  return (
    <main className="min-h-screen bg-[#faf8f5] text-slate-900 py-8 sm:py-10 px-4 sm:px-6 lg:px-8">
      <div className="mx-auto w-full max-w-6xl space-y-6">
        <header className="rounded-2xl border border-slate-200/90 bg-white p-6 shadow-2xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <BrandLogo size="sm" />
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-teal-50 border border-teal-200 px-3 py-1 text-xs font-semibold text-teal-800">
                <ShieldCheck className="h-3.5 w-3.5" />
                Portal Klien Korporat · Data Termasking UU PDP
              </span>
              <span className="rounded-md bg-[#faf8f5] border border-slate-200 px-2.5 py-0.5 font-mono text-xs font-bold text-slate-800">
                {project.code}
              </span>
            </div>
          </div>

          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              {project.title}
            </h1>
            <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-slate-600">
              <span className="inline-flex items-center gap-1.5">
                <Briefcase className="h-4 w-4 text-emerald-700" />
                Agensi: <strong>{project.tenant.name}</strong>
              </span>
              {project.clientName && (
                <span>
                  Klien: <strong>{project.clientName}</strong>
                </span>
              )}
              {(project.location || project.regency || project.province) && (
                <span className="inline-flex items-center gap-1">
                  <MapPin className="h-4 w-4 text-slate-400" />
                  {formatStandardLocationLabel({
                    regencyName: project.regency?.name,
                    provinceName: project.province?.name,
                  }) || project.location}
                </span>
              )}
            </div>
          </div>

          {/* Client Recruitment Funnel Summary */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-3 border-t border-slate-100 text-xs">
            {[
              { label: "Total Pelamar", val: funnelCounts.totalApplicants },
              { label: "Lolos Dokumen AI", val: funnelCounts.verifiedCount },
              { label: "Terjadwal Interview", val: funnelCounts.scheduledCount },
              { label: "Disetujui / Hired", val: funnelCounts.hiredCount },
            ].map((item) => (
              <div
                key={item.label}
                className="rounded-xl border border-slate-200/80 bg-[#faf8f5] px-3 py-2"
              >
                <p className="text-slate-500">{item.label}</p>
                <p className="mt-0.5 text-lg font-bold text-slate-900">
                  {item.val}
                </p>
              </div>
            ))}
          </div>
        </header>

        <ShortlistPortalClient
          token={token}
          initialCandidates={clientCandidates}
          initialAvailableSlots={project.interviewSlots.map((s) => ({
            id: s.id,
            startTime: s.startTime.toISOString(),
            endTime: s.endTime.toISOString(),
            locationOrLink: s.locationOrLink,
          }))}
        />
      </div>
    </main>
  );
}

export default function ShortlistPortalPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  return (
    <Suspense
      fallback={
        <main className="min-h-screen bg-[#faf8f5] flex items-center justify-center p-6">
          <div className="flex items-center gap-2 text-sm text-slate-600">
            <Loader2 className="h-4 w-4 animate-spin text-emerald-600" />
            <span>Memuat portal shortlist klien...</span>
          </div>
        </main>
      }
    >
      <ShortlistContent params={params} />
    </Suspense>
  );
}
