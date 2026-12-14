import { Suspense } from "react";
import { headers } from "next/headers";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { ProjectStatus, SlotStatus } from "@prisma/client";
import {
  ArrowLeft,
  Briefcase,
  CalendarClock,
  CheckCircle2,
  ExternalLink,
  FileCheck2,
  Loader2,
  MapPin,
  MessageSquare,
} from "lucide-react";
import { BrandLogo } from "@/components/BrandLogo";
import { getPortalUrls } from "@/lib/domains";
import { formatWibDate, formatWibTime } from "@/lib/format";
import { prisma } from "@/lib/prisma";
import {
  formatRegencyCompactName,
  formatStandardLocationLabel,
} from "@/lib/regions";
import { DOCUMENT_META, parseKnockoutQuestions } from "@/lib/screening";
import { buildWaMeLink } from "@/lib/whatsapp";

async function JobDetailContent({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await connection();
  const [{ id }, hdrs] = await Promise.all([params, headers()]);
  const urls = getPortalUrls(hdrs);

  const now = new Date();
  const project = await prisma.project.findFirst({
    where: {
      id,
      status: ProjectStatus.ACTIVE,
    },
    include: {
      tenant: {
        select: { name: true, waDisplayNumber: true },
      },
      province: { select: { name: true } },
      regency: { select: { name: true } },
      district: { select: { name: true } },
      placementLocations: {
        include: {
          province: { select: { name: true } },
          regency: { select: { name: true } },
        },
      },
      interviewSlots: {
        where: {
          status: SlotStatus.AVAILABLE,
          candidateId: null,
          startTime: { gt: now },
        },
        orderBy: { startTime: "asc" },
        take: 6,
      },
    },
  });

  if (!project) {
    notFound();
  }

  const primaryLocation =
    formatStandardLocationLabel({
      districtName: project.district?.name,
      regencyName: project.regency?.name,
      provinceName: project.province?.name,
    }) ||
    project.location ||
    "Indonesia";

  const placementBadges =
    project.placementLocations.length > 0
      ? project.placementLocations.map((pl) => pl.label)
      : [primaryLocation];

  const knockoutQuestions = parseKnockoutQuestions(project.knockoutQuestions);
  const waUrl = buildWaMeLink(project.tenant.waDisplayNumber, project.code);

  // Build JobPosting JSON-LD (AEO/GEO/Google Jobs compatible)
  const jobLocationsJsonLd =
    project.placementLocations.length > 0
      ? project.placementLocations.map((pl) => ({
          "@type": "Place",
          address: {
            "@type": "PostalAddress",
            addressLocality: pl.regency?.name
              ? formatRegencyCompactName(pl.regency.name)
              : primaryLocation,
            addressRegion: pl.province.name,
            addressCountry: "ID",
          },
        }))
      : [
          {
            "@type": "Place",
            address: {
              "@type": "PostalAddress",
              addressLocality: project.regency?.name
                ? formatRegencyCompactName(project.regency.name)
                : project.location || "Indonesia",
              addressRegion: project.province?.name || "Indonesia",
              addressCountry: "ID",
            },
          },
        ];

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "JobPosting",
    title: project.title,
    description:
      project.description ||
      `Lowongan ${project.title} (${project.code}) oleh ${project.tenant.name}. Daftar via WhatsApp, verifikasi dokumen otomatis, dan pilih jadwal interview mandiri.`,
    datePosted: project.createdAt.toISOString(),
    employmentType: "FULL_TIME",
    industry: project.category || undefined,
    hiringOrganization: {
      "@type": "Organization",
      name: project.clientName || project.tenant.name,
    },
    jobLocation:
      jobLocationsJsonLd.length === 1
        ? jobLocationsJsonLd[0]
        : jobLocationsJsonLd,
    directApply: true,
  };

  return (
    <main className="min-h-screen bg-[#faf8f5] text-slate-900 py-8 sm:py-10 px-4 sm:px-6 lg:px-8">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />

      <div className="mx-auto w-full max-w-5xl space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-4">
          <Link href={urls.jobs}>
            <BrandLogo size="md" subtitle="Detail Lowongan Kerja" />
          </Link>
          <Link
            href="/jobs"
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            <ArrowLeft className="h-4 w-4" />
            Semua Lowongan
          </Link>
        </header>

        <article className="rounded-2xl border border-slate-200/90 bg-white p-6 shadow-2xs space-y-6">
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-md bg-[#faf8f5] border border-slate-200 px-2.5 py-1 font-mono text-xs font-bold text-slate-800">
                {project.code}
              </span>
              {project.category && (
                <span className="rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-800">
                  {project.category}
                </span>
              )}
              <span className="text-xs font-medium text-teal-700">
                Diselenggarakan oleh {project.tenant.name}
              </span>
            </div>

            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900">
              {project.title}
            </h1>

            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-slate-600">
              {project.clientName && (
                <span className="inline-flex items-center gap-1.5">
                  <Briefcase className="h-4 w-4 text-emerald-700" />
                  Klien Penempatan: <strong>{project.clientName}</strong>
                </span>
              )}
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="h-4 w-4 text-emerald-700" />
                Lokasi Utama: <strong>{primaryLocation}</strong>
              </span>
            </div>

            {placementBadges.length > 0 && (
              <div className="pt-1 space-y-1.5">
                <p className="text-xs font-semibold text-slate-500">
                  Area Penempatan Dibutuhkan:
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {placementBadges.map((loc) => (
                    <span
                      key={loc}
                      className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-[#faf8f5] px-3 py-1 text-xs font-medium text-slate-800"
                    >
                      <MapPin className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                      {loc}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>

          {project.description && (
          <section className="space-y-2 border-t border-slate-100 pt-5">
            <h2 className="text-base font-bold text-slate-900">
              Deskripsi Posisi
            </h2>
            <p className="text-sm sm:text-base text-slate-600 whitespace-pre-line leading-relaxed">
              {project.description}
            </p>
          </section>
          )}

          <section className="grid gap-4 sm:grid-cols-2 border-t border-slate-100 pt-5">
            <div className="rounded-xl border border-slate-200/80 bg-[#faf8f5] p-5 space-y-2.5">
              <div className="flex items-center gap-2">
                <FileCheck2 className="h-4.5 w-4.5 text-emerald-700" />
                <h2 className="text-base font-bold text-slate-900">
                  Dokumen Wajib Diverifikasi
                </h2>
              </div>
              <ul className="space-y-2">
                {project.requiredDocuments.map((doc) => (
                  <li
                    key={doc}
                    className="flex items-center gap-2 text-sm text-slate-700"
                  >
                    <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                    <span>{DOCUMENT_META[doc]?.label || doc}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="rounded-xl border border-slate-200/80 bg-[#faf8f5] p-5 space-y-2.5">
              <div className="flex items-center gap-2">
                <CalendarClock className="h-4.5 w-4.5 text-teal-700" />
                <h2 className="text-base font-bold text-slate-900">
                  Jadwal Wawancara Tersedia ({project.interviewSlots.length})
                </h2>
              </div>
              {project.interviewSlots.length === 0 ? (
                <p className="text-sm text-slate-500">
                  Slot wawancara akan diinformasikan setelah Anda mengirim lamaran via WhatsApp.
                </p>
              ) : (
                <ul className="space-y-2">
                  {project.interviewSlots.map((slot) => (
                    <li key={slot.id} className="text-sm text-slate-700">
                      <span className="font-semibold">
                        {formatWibDate(slot.startTime)}
                      </span>{" "}
                      · {formatWibTime(slot.startTime)}–{formatWibTime(slot.endTime)} WIB
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>

          {knockoutQuestions.length > 0 && (
            <section className="space-y-2 border-t border-slate-100 pt-5">
              <h2 className="text-base font-bold text-slate-900">
                Ringkasan Kualifikasi Awal
              </h2>
              <ul className="list-disc pl-5 space-y-1.5 text-sm text-slate-600">
                {knockoutQuestions.map((q) => (
                  <li key={q.id}>{q.question}</li>
                ))}
              </ul>
            </section>
          )}

          <div className="border-t border-slate-100 pt-5 flex flex-col sm:flex-row gap-3">
            <a
              href={waUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 py-3 text-sm font-semibold text-white hover:bg-emerald-700"
            >
              <MessageSquare className="h-4 w-4" />
              Lamar Cepat via WhatsApp ({project.code})
              <ExternalLink className="h-4 w-4" />
            </a>
          </div>
        </article>
      </div>
    </main>
  );
}

export default function JobDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense
      fallback={
        <main className="min-h-screen bg-[#faf8f5] flex items-center justify-center p-6">
          <div className="flex items-center gap-2 text-sm text-slate-600">
            <Loader2 className="h-4 w-4 animate-spin text-emerald-600" />
            <span>Memuat detail lowongan...</span>
          </div>
        </main>
      }
    >
      <JobDetailContent params={params} />
    </Suspense>
  );
}
