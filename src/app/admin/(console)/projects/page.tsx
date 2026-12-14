import { Suspense } from "react";
import { headers } from "next/headers";
import { connection } from "next/server";
import {
  Briefcase,
  CalendarClock,
  ExternalLink,
  Loader2,
  MapPin,
  ShieldCheck,
  Users,
} from "lucide-react";
import { buildClientShortlistUrl } from "@/lib/domains";
import { formatWibDateTimeShort, PROJECT_STATUS_META } from "@/lib/format";
import { prisma } from "@/lib/prisma";
import { formatStandardLocationLabel } from "@/lib/regions";

async function AdminProjectsContent() {
  await connection();
  const [projects, hdrs] = await Promise.all([
    prisma.project.findMany({
      orderBy: { createdAt: "desc" },
      include: {
        tenant: { select: { name: true, slug: true } },
        province: { select: { name: true } },
        regency: { select: { name: true } },
        placementLocations: { select: { label: true } },
        _count: { select: { candidates: true, interviewSlots: true } },
      },
    }),
    headers(),
  ]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
          Proyek &amp; Lowongan Lintas Agensi
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Seluruh kampanye rekrutmen aktif maupun terjeda beserta lokasi penempatan, garansi penggantian, dan tautan shortlist klien.
        </p>
      </div>

      {projects.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
          Belum ada proyek terdaftar di PostgreSQL.
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {projects.map((p) => {
            const meta = PROJECT_STATUS_META[p.status];
            const locLabel =
              formatStandardLocationLabel({
                regencyName: p.regency?.name,
                provinceName: p.province?.name,
              }) || p.location;
            const shortlistUrl = buildClientShortlistUrl(p.shortlistToken, hdrs);

            return (
              <div
                key={p.id}
                className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-2xs flex flex-col justify-between gap-4"
              >
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-md bg-slate-900 px-2 py-0.5 font-mono text-xs font-semibold text-white">
                          {p.code}
                        </span>
                        {p.category && (
                          <span className="rounded-full bg-teal-50 border border-teal-200 px-2.5 py-0.5 text-xs font-semibold text-teal-800">
                            {p.category}
                          </span>
                        )}
                      </div>
                      <h2 className="mt-2 text-base font-bold text-slate-900">
                        {p.title}
                      </h2>
                    </div>
                    <span
                      className={`shrink-0 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${meta.badgeClass}`}
                    >
                      {meta.label}
                    </span>
                  </div>

                  <p className="text-xs text-slate-600">
                    Agensi: <strong className="text-slate-900">{p.tenant.name}</strong>
                    {p.clientName && (
                      <>
                        {" "}
                        · Klien: <strong className="text-slate-900">{p.clientName}</strong>
                      </>
                    )}
                  </p>

                  {locLabel && (
                    <p className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-800">
                      <MapPin className="h-3.5 w-3.5 shrink-0" />
                      {locLabel}
                    </p>
                  )}

                  {p.placementLocations.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {p.placementLocations.map((pl) => (
                        <span
                          key={pl.label}
                          className="rounded-md bg-[#faf8f5] border border-slate-200 px-2 py-0.5 text-[11px] font-medium text-slate-700"
                        >
                          {pl.label}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600">
                  <div className="flex flex-wrap items-center gap-3">
                    <span className="inline-flex items-center gap-1">
                      <Users className="h-3.5 w-3.5 text-slate-400" />
                      {p._count.candidates} kandidat
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <CalendarClock className="h-3.5 w-3.5 text-slate-400" />
                      {p._count.interviewSlots} slot
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
                      Garansi {p.replacementGuaranteeDays} hari
                    </span>
                  </div>

                  <a
                    href={shortlistUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 font-semibold text-emerald-700 hover:underline"
                  >
                    <Briefcase className="h-3.5 w-3.5" />
                    Shortlist
                    <ExternalLink className="h-3 w-3" />
                  </a>
                </div>
                <p className="text-[11px] text-slate-400">
                  Dibuat {formatWibDateTimeShort(p.createdAt)} WIB
                </p>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default function AdminProjectsPage() {
  return (
    <Suspense
      fallback={
        <div className="flex items-center gap-2 text-sm text-slate-600 py-10">
          <Loader2 className="h-4 w-4 animate-spin text-emerald-600" />
          <span>Memuat daftar proyek lintas agensi...</span>
        </div>
      }
    >
      <AdminProjectsContent />
    </Suspense>
  );
}
