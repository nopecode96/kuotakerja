import { Suspense } from "react";
import { headers } from "next/headers";
import Link from "next/link";
import { connection } from "next/server";
import { CandidateStatus, ProjectStatus, ReplacementClaimStatus } from "@prisma/client";
import {
  AlertTriangle,
  ArrowRight,
  Briefcase,
  CalendarCheck2,
  CheckCircle2,
  Coins,
  Loader2,
  MessageSquare,
  Plus,
  RefreshCw,
  Users,
} from "lucide-react";
import { getWhatsAppQueueCounts } from "@/lib/whatsapp-queue";
import { buildClientShortlistUrl } from "@/lib/domains";
import {
  CANDIDATE_STATUS_META,
  formatWibDateTimeShort,
  PROJECT_STATUS_META,
} from "@/lib/format";
import { prisma } from "@/lib/prisma";
import { requireDashboardTenant } from "@/lib/tenant";

async function loadOverviewData() {
  const tenant = await requireDashboardTenant();

  const [
    totalCandidates,
    verifiedAndScheduledCount,
    scheduledCount,
    activeProjects,
    recentCandidates,
    openClaimsCount,
    waQueueCounts,
  ] = await Promise.all([
    prisma.candidate.count({ where: { tenantId: tenant.id } }),
    prisma.candidate.count({
      where: {
        tenantId: tenant.id,
        status: {
          in: [
            CandidateStatus.VERIFIED,
            CandidateStatus.INTERVIEW_SCHEDULED,
            CandidateStatus.SHORTLISTED,
            CandidateStatus.WARM_POOL,
            CandidateStatus.HIRED,
          ],
        },
      },
    }),
    prisma.candidate.count({
      where: {
        tenantId: tenant.id,
        status: CandidateStatus.INTERVIEW_SCHEDULED,
      },
    }),
    prisma.project.findMany({
      where: { tenantId: tenant.id, status: ProjectStatus.ACTIVE },
      orderBy: { createdAt: "desc" },
      take: 4,
      include: {
        _count: { select: { candidates: true } },
        interviewSlots: { select: { status: true } },
      },
    }),
    prisma.candidate.findMany({
      where: { tenantId: tenant.id },
      orderBy: { updatedAt: "desc" },
      take: 6,
      include: {
        project: { select: { code: true, title: true } },
        interviewSlot: { select: { startTime: true } },
      },
    }),
    prisma.replacementClaim.count({
      where: {
        tenantId: tenant.id,
        status: ReplacementClaimStatus.OPEN,
      },
    }),
    getWhatsAppQueueCounts(tenant.id),
  ]);

  return {
    tenant,
    totalCandidates,
    verifiedAndScheduledCount,
    scheduledCount,
    activeProjects,
    recentCandidates,
    openClaimsCount,
    waQueueCounts,
  };
}

async function OverviewContent() {
  await connection();
  const [data, hdrs] = await Promise.all([loadOverviewData(), headers()]);
  if (!data) return null;

  const {
    tenant,
    totalCandidates,
    verifiedAndScheduledCount,
    scheduledCount,
    activeProjects,
    recentCandidates,
    openClaimsCount,
    waQueueCounts,
  } = data;

  const kpis = [
    {
      label: "Total Pelamar Masuk",
      value: totalCandidates,
      hint: "Dari WhatsApp & Magic Link",
      icon: Users,
      tone: "bg-sky-50 text-sky-700 border-sky-200/70",
    },
    {
      label: "Lolos AI Vision",
      value: verifiedAndScheduledCount,
      hint: "Dokumen wajib 100% valid",
      icon: CheckCircle2,
      tone: "bg-teal-50 text-teal-700 border-teal-200/70",
    },
    {
      label: "Jadwal Wawancara",
      value: scheduledCount,
      hint: "Slot interview terkunci",
      icon: CalendarCheck2,
      tone: "bg-emerald-50 text-emerald-700 border-emerald-200/70",
    },
    {
      label: "Sisa Kredit PAYG",
      value: tenant.creditBalance,
      hint: "1 kredit = 1 pelamar/proyek",
      icon: Coins,
      tone: "bg-amber-50 text-amber-800 border-amber-200/70",
    },
  ];

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-teal-700">
            Dashboard Operasional
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
            Ringkasan Rekrutmen — {tenant.name}
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Pantau pelamar masuk, hasil verifikasi dokumen Gemini AI, dan slot wawancara aktif secara real-time.
          </p>
        </div>

        <Link
          href="/projects/new"
          className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-emerald-700 shrink-0"
        >
          <Plus className="h-4 w-4" />
          Buat Proyek Baru
        </Link>
      </div>

      {/* Low-Credit Alert + Operational Highlights */}
      {tenant.creditBalance <= tenant.lowCreditThreshold && (
        <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 flex flex-wrap items-center justify-between gap-3 text-sm text-amber-950">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="h-5 w-5 text-amber-600 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold">
                Kuota Menipis: {tenant.creditBalance} kredit tersisa
              </p>
              <p className="text-xs text-amber-900">
                Ambang minimum disetel di {tenant.lowCreditThreshold} kredit. Isi ulang sebelum pelamar WhatsApp tertahan.
              </p>
            </div>
          </div>
          <Link
            href="/billing/topup"
            className="min-h-[40px] inline-flex items-center rounded-xl bg-amber-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-amber-700"
          >
            Top-Up Kredit
          </Link>
        </div>
      )}

      {/* KPI Cards */}
      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {kpis.map((kpi) => {
          const Icon = kpi.icon;
          return (
            <div
              key={kpi.label}
              className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-2xs space-y-3"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-600">
                  {kpi.label}
                </span>
                <span
                  className={`flex h-9 w-9 items-center justify-center rounded-xl border ${kpi.tone}`}
                >
                  <Icon className="h-4 w-4" />
                </span>
              </div>
              <p className="text-3xl font-bold tracking-tight text-slate-900">
                {kpi.value.toLocaleString("id-ID")}
              </p>
              <p className="text-xs text-slate-500">{kpi.hint}</p>
            </div>
          );
        })}
      </section>

      {/* Queue & Replacement Guarantee Operational Strip */}
      <section className="grid gap-4 sm:grid-cols-2">
        <div className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-2xs flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-50 border border-teal-200 text-teal-700">
              <MessageSquare className="h-4.5 w-4.5" />
            </span>
            <div>
              <p className="text-xs font-semibold text-slate-900">
                Antrean Broadcast WhatsApp
              </p>
              <p className="text-xs text-slate-500">
                {waQueueCounts.QUEUED} antre · {waQueueCounts.DELIVERED + waQueueCounts.SENT} terkirim
              </p>
            </div>
          </div>
          <Link
            href="/talent-pool"
            className="text-xs font-semibold text-teal-700 hover:underline"
          >
            Kelola Antrean →
          </Link>
        </div>

        <div className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-2xs flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 border border-indigo-200 text-indigo-700">
              <RefreshCw className="h-4.5 w-4.5" />
            </span>
            <div>
              <p className="text-xs font-semibold text-slate-900">
                Replacement Guarantee Terbuka
              </p>
              <p className="text-xs text-slate-500">
                {openClaimsCount} klaim aktif siap pengganti bebas kuota
              </p>
            </div>
          </div>
          <Link
            href="/candidates"
            className="text-xs font-semibold text-indigo-700 hover:underline"
          >
            Lihat Pipeline →
          </Link>
        </div>
      </section>

      {/* Two-Column Operational View */}
      <section className="grid gap-6 lg:grid-cols-12">
        {/* Active Projects */}
        <div className="lg:col-span-6 rounded-2xl border border-slate-200/90 bg-white p-5 shadow-2xs space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Briefcase className="h-4.5 w-4.5 text-emerald-700" />
              <h2 className="text-base font-bold text-slate-900">
                Proyek Lowongan Aktif
              </h2>
            </div>
            <Link
              href="/projects"
              className="inline-flex items-center gap-1 text-xs font-semibold text-teal-700 hover:text-teal-800"
            >
              Lihat Semua
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          {activeProjects.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 p-6 text-center space-y-2">
              <p className="text-sm text-slate-600">
                Belum ada proyek lowongan aktif.
              </p>
              <Link
                href="/projects/new"
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 hover:underline"
              >
                <Plus className="h-3.5 w-3.5" />
                Buat proyek pertama
              </Link>
            </div>
          ) : (
            <div className="space-y-3">
              {activeProjects.map((project) => {
                const availSlots = project.interviewSlots.filter(
                  (s) => s.status === "AVAILABLE"
                ).length;
                const statusMeta = PROJECT_STATUS_META[project.status];
                return (
                  <div
                    key={project.id}
                    className="rounded-xl border border-slate-200/80 bg-[#faf8f5] p-4 space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="inline-block rounded-md bg-white border border-slate-200 px-2 py-0.5 font-mono text-xs font-semibold text-slate-800">
                          {project.code}
                        </span>
                        <h3 className="mt-1.5 text-sm font-semibold text-slate-900">
                          {project.title}
                        </h3>
                        <p className="text-xs text-slate-500">
                          {project.clientName || "Internal"} ·{" "}
                          {project.location || "Lokasi fleksibel"}
                        </p>
                      </div>
                      <span
                        className={`shrink-0 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${statusMeta.badgeClass}`}
                      >
                        {statusMeta.label}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200/70 text-xs text-slate-600">
                      <span>
                        <strong>{project._count.candidates}</strong> pelamar ·{" "}
                        <strong>{availSlots}</strong> slot tersedia
                      </span>
                      <div className="flex items-center gap-3">
                        <Link
                          href={`/projects/${project.id}/slots`}
                          className="font-semibold text-teal-700 hover:underline"
                        >
                          Kelola Slot
                        </Link>
                        <Link
                          href={buildClientShortlistUrl(project.shortlistToken, hdrs)}
                          target="_blank"
                          className="font-semibold text-emerald-700 hover:underline"
                        >
                          Shortlist Klien
                        </Link>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Recent Candidates */}
        <div className="lg:col-span-6 rounded-2xl border border-slate-200/90 bg-white p-5 shadow-2xs space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Users className="h-4.5 w-4.5 text-teal-700" />
              <h2 className="text-base font-bold text-slate-900">
                Aktivitas Kandidat Terbaru
              </h2>
            </div>
            <Link
              href="/candidates"
              className="inline-flex items-center gap-1 text-xs font-semibold text-teal-700 hover:text-teal-800"
            >
              Buka Pipeline
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          {recentCandidates.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 p-6 text-center text-sm text-slate-500">
              Belum ada pelamar masuk. Bagikan tautan <code className="font-mono">wa.me</code> proyek atau gunakan Simulator WA.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {recentCandidates.map((c) => {
                const badge = CANDIDATE_STATUS_META[c.status];
                return (
                  <div
                    key={c.id}
                    className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 truncate">
                        {c.fullName || c.waProfileName || c.waPhone}
                      </p>
                      <p className="text-xs text-slate-500 truncate">
                        <span className="font-mono text-slate-700">
                          {c.project.code}
                        </span>{" "}
                        · {c.waPhone}
                        {c.interviewSlot
                          ? ` · Interview ${formatWibDateTimeShort(c.interviewSlot.startTime)}`
                          : ""}
                      </p>
                    </div>
                    <span
                      className={`shrink-0 rounded-full border px-2.5 py-1 text-[11px] font-semibold ${badge.badgeClass}`}
                    >
                      {badge.label}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}

export default function DashboardOverviewPage() {
  return (
    <Suspense
      fallback={
        <div className="flex items-center gap-2 text-sm text-slate-600 py-8">
          <Loader2 className="h-4 w-4 animate-spin text-emerald-600" />
          <span>Memuat ringkasan...</span>
        </div>
      }
    >
      <OverviewContent />
    </Suspense>
  );
}
