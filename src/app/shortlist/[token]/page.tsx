import { Suspense } from "react";
import { connection } from "next/server";
import { CandidateStatus } from "@prisma/client";
import {
  AlertCircle,
  Briefcase,
  CalendarCheck2,
  CheckCircle2,
  Clock,
  Loader2,
  MapPin,
  ShieldCheck,
} from "lucide-react";
import { BrandLogo } from "@/components/BrandLogo";
import {
  CANDIDATE_STATUS_META,
  formatWibDate,
  formatWibDateTimeShort,
  formatWibTime,
} from "@/lib/format";
import { prisma } from "@/lib/prisma";

async function loadShortlistData(token: string) {
  const now = new Date();
  const project = await prisma.project.findUnique({
    where: { shortlistToken: token },
    include: {
      tenant: {
        select: { name: true },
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

  return { status: "OK" as const, project };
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

  const { project } = loaded;

  return (
    <main className="min-h-screen bg-[#faf8f5] text-slate-900 py-8 px-4">
      <div className="mx-auto max-w-4xl space-y-6">
        {/* Header Card */}
        <header className="rounded-2xl border border-slate-200/90 bg-white p-6 shadow-2xs space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <BrandLogo size="sm" />
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-teal-50 border border-teal-200 px-3 py-1 text-xs font-semibold text-teal-800">
                <ShieldCheck className="h-3.5 w-3.5" />
                Portal Shortlist Klien (Read-Only)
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
              {project.location && (
                <span className="inline-flex items-center gap-1">
                  <MapPin className="h-4 w-4 text-slate-400" />
                  {project.location}
                </span>
              )}
            </div>
          </div>

          <div className="pt-3 border-t border-slate-100 text-xs text-slate-600">
            Menampilkan <strong>{project.candidates.length}</strong> kandidat terverifikasi AI Vision &amp; siap penempatan.
          </div>
        </header>

        {/* Shortlisted Candidates */}
        {project.candidates.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
            Belum ada kandidat yang lolos verifikasi dokumen untuk proyek ini.
          </div>
        ) : (
          <div className="space-y-3">
            {project.candidates.map((candidate) => {
              const meta = CANDIDATE_STATUS_META[candidate.status];
              return (
                <article
                  key={candidate.id}
                  className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-2xs space-y-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <h2 className="text-base font-bold text-slate-900">
                        {candidate.fullName ||
                          candidate.waProfileName ||
                          "Kandidat Terverifikasi"}
                      </h2>
                      <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
                        {candidate.domicile && (
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="h-3.5 w-3.5 text-slate-400" />
                            {candidate.domicile}
                          </span>
                        )}
                        <span>WA: {candidate.waPhone}</span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {candidate.shortlistedAt && (
                        <span className="rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-800">
                          Dikurasi Agensi
                        </span>
                      )}
                      <span
                        className={`rounded-full border px-3 py-1 text-xs font-semibold ${meta.badgeClass}`}
                      >
                        {meta.label}
                      </span>
                    </div>
                  </div>

                  {/* Verified Docs */}
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-medium text-slate-500">
                      Dokumen Terverifikasi:
                    </span>
                    {candidate.documents.map((doc) => (
                      <span
                        key={doc.id}
                        className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-800"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        {doc.type}
                        {doc.expiryDate && (
                          <span className="font-normal opacity-80">
                            (s/d{" "}
                            {new Date(doc.expiryDate).toLocaleDateString(
                              "id-ID"
                            )}
                            )
                          </span>
                        )}
                      </span>
                    ))}
                  </div>

                  {/* Scheduled Interview Slot */}
                  {candidate.interviewSlot && (
                    <div className="flex flex-wrap items-center gap-2 rounded-xl border border-teal-200/80 bg-teal-50/50 px-3.5 py-2.5 text-xs text-teal-950">
                      <CalendarCheck2 className="h-4 w-4 text-teal-700 shrink-0" />
                      <span>
                        <strong>Jadwal Wawancara:</strong>{" "}
                        {formatWibDate(candidate.interviewSlot.startTime)},{" "}
                        {formatWibTime(candidate.interviewSlot.startTime)} –{" "}
                        {formatWibTime(candidate.interviewSlot.endTime)} WIB
                        {candidate.interviewSlot.locationOrLink
                          ? ` · ${candidate.interviewSlot.locationOrLink}`
                          : ""}
                      </span>
                    </div>
                  )}

                  {/* Closing Decision Banner */}
                  {candidate.closedAt && candidate.closingDecision && (
                    <div className="rounded-xl border border-emerald-300 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-950 space-y-1">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-bold">
                          Keputusan Akhir (Closing): {candidate.closingDecision}
                        </span>
                        <span className="text-emerald-800">
                          {formatWibDateTimeShort(candidate.closedAt)} WIB
                        </span>
                      </div>
                      {candidate.closingNotes && (
                        <p className="text-emerald-900">
                          {candidate.closingNotes}
                        </p>
                      )}
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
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
