import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { ProjectStatus } from "@prisma/client";
import { Briefcase, ExternalLink, Loader2, MapPin, MessageSquare } from "lucide-react";
import { BrandLogo } from "@/components/BrandLogo";
import { getPortalUrls } from "@/lib/domains";
import { prisma } from "@/lib/prisma";
import { buildWaMeLink } from "@/lib/whatsapp";
import { JobsTokenLookup } from "./_components/JobsTokenLookup";

async function JobsPortalContent() {
  await connection();
  const urls = getPortalUrls();

  const activeProjects = await prisma.project.findMany({
    where: { status: ProjectStatus.ACTIVE },
    orderBy: { createdAt: "desc" },
    take: 20,
    include: {
      tenant: {
        select: { name: true, waDisplayNumber: true },
      },
    },
  });

  return (
    <main className="min-h-screen bg-[#faf8f5] text-slate-900 py-8 px-4">
      <div className="mx-auto max-w-4xl space-y-8">
        <header className="flex flex-wrap items-center justify-between gap-4">
          <Link href={urls.apex}>
            <BrandLogo size="md" subtitle="Portal Pelamar Kerja" />
          </Link>
          <Link
            href={urls.apex}
            className="text-xs font-semibold text-slate-600 hover:text-slate-900"
          >
            Tentang KuotaKerja →
          </Link>
        </header>

        <section className="space-y-3">
          <span className="inline-block rounded-full bg-emerald-50 border border-emerald-200 px-3 py-1 text-xs font-semibold text-emerald-800">
            Tanpa Install Aplikasi · Tanpa Buat Akun
          </span>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900">
            Lamar Kerja &amp; Pilih Jadwal Interview Mandiri
          </h1>
          <p className="text-sm text-slate-600 max-w-2xl">
            Sudah menerima tautan pribadi di WhatsApp? Tempel token Anda di bawah ini, atau pilih lowongan aktif di bawah untuk langsung mendaftar via WhatsApp.
          </p>
        </section>

        <JobsTokenLookup />

        <section className="space-y-4">
          <h2 className="text-base font-bold text-slate-900">
            Lowongan Aktif Tersedia ({activeProjects.length})
          </h2>

          {activeProjects.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
              Belum ada lowongan aktif saat ini.
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2">
              {activeProjects.map((project) => {
                const waUrl = buildWaMeLink(
                  project.tenant.waDisplayNumber,
                  project.code
                );
                return (
                  <article
                    key={project.id}
                    className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-2xs flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="rounded-md bg-[#faf8f5] border border-slate-200 px-2.5 py-0.5 font-mono text-xs font-bold text-slate-800">
                          {project.code}
                        </span>
                        <span className="text-xs font-medium text-teal-700">
                          {project.tenant.name}
                        </span>
                      </div>
                      <h3 className="text-base font-bold text-slate-900">
                        {project.title}
                      </h3>
                      <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500">
                        {project.location && (
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="h-3.5 w-3.5 text-slate-400" />
                            {project.location}
                          </span>
                        )}
                        {project.clientName && (
                          <span className="inline-flex items-center gap-1">
                            <Briefcase className="h-3.5 w-3.5 text-slate-400" />
                            Penempatan: {project.clientName}
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {project.requiredDocuments.map((doc) => (
                          <span
                            key={doc}
                            className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700"
                          >
                            {doc}
                          </span>
                        ))}
                      </div>
                    </div>

                    <a
                      href={waUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-emerald-700"
                    >
                      <MessageSquare className="h-4 w-4" />
                      Lamar via WhatsApp
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}

export default function JobsPortalPage() {
  return (
    <Suspense
      fallback={
        <main className="min-h-screen bg-[#faf8f5] flex items-center justify-center p-6">
          <div className="flex items-center gap-2 text-sm text-slate-600">
            <Loader2 className="h-4 w-4 animate-spin text-emerald-600" />
            <span>Memuat portal pelamar...</span>
          </div>
        </main>
      }
    >
      <JobsPortalContent />
    </Suspense>
  );
}
