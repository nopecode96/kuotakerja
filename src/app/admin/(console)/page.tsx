import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import {
  CreditOrderStatus,
  ProjectStatus,
  ReplacementClaimStatus,
  WhatsAppQueueStatus,
} from "@prisma/client";
import {
  Activity,
  ArrowRight,
  Briefcase,
  Building2,
  Coins,
  Loader2,
  MapPin,
  MessageSquare,
  PlusCircle,
  ShieldCheck,
  Users,
} from "lucide-react";
import { formatRupiah, formatWibDateTimeShort } from "@/lib/format";
import { prisma } from "@/lib/prisma";
import { formatStandardLocationLabel } from "@/lib/regions";

async function loadOverviewStats() {
  const startMs = Date.now();
  await prisma.$queryRaw`SELECT 1`;
  const dbLatencyMs = Date.now() - startMs;

  const [
    tenants,
    activeProjectsCount,
    totalProjectsCount,
    totalCandidatesCount,
    hiredCount,
    paidOrdersAgg,
    queuedWaCount,
    openClaimsCount,
    recentLedger,
  ] = await Promise.all([
    prisma.tenant.findMany({
      orderBy: { createdAt: "desc" },
      take: 5,
      include: {
        province: { select: { name: true } },
        regency: { select: { name: true } },
        _count: { select: { projects: true, candidates: true } },
      },
    }),
    prisma.project.count({ where: { status: ProjectStatus.ACTIVE } }),
    prisma.project.count(),
    prisma.candidate.count(),
    prisma.candidate.count({ where: { status: "HIRED" } }),
    prisma.creditOrder.aggregate({
      where: { status: CreditOrderStatus.PAID },
      _count: { id: true },
      _sum: { amountIdr: true },
    }),
    prisma.whatsAppDispatchQueue.count({
      where: {
        status: {
          in: [WhatsAppQueueStatus.QUEUED, WhatsAppQueueStatus.PROCESSING],
        },
      },
    }),
    prisma.replacementClaim.count({
      where: { status: ReplacementClaimStatus.OPEN },
    }),
    prisma.creditLedger.findMany({
      orderBy: { createdAt: "desc" },
      take: 6,
      include: {
        tenant: { select: { name: true } },
        project: { select: { code: true } },
      },
    }),
  ]);

  const totalCreditsAgg = await prisma.tenant.aggregate({
    _count: { id: true },
    _sum: { creditBalance: true },
  });

  return {
    dbLatencyMs,
    totalTenants: totalCreditsAgg._count.id,
    totalCredits: totalCreditsAgg._sum.creditBalance ?? 0,
    activeProjectsCount,
    totalProjectsCount,
    totalCandidatesCount,
    hiredCount,
    paidOrdersCount: paidOrdersAgg._count.id,
    paidRevenueIdr: paidOrdersAgg._sum.amountIdr ?? 0,
    queuedWaCount,
    openClaimsCount,
    recentTenants: tenants,
    recentLedger,
  };
}

async function AdminOverviewContent() {
  await connection();
  const stats = await loadOverviewStats();

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 border border-emerald-200 px-3 py-1 text-xs font-semibold text-emerald-800">
            <Activity className="h-3.5 w-3.5" />
            PostgreSQL Healthy · {stats.dbLatencyMs} ms
          </span>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900">
            Ringkasan Platform KuotaKerja
          </h1>
          <p className="text-sm text-slate-600">
            Pantau agensi tenant, peredaran kredit, pipeline pelamar, antrean WhatsApp, dan kepatuhan operasional secara terpusat.
          </p>
        </div>

        <div className="flex flex-wrap gap-2.5">
          <Link
            href="/admin/tenants/new"
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-emerald-700"
          >
            <PlusCircle className="h-4 w-4" />
            Tambah Tenant Baru
          </Link>
          <Link
            href="/admin/ledger"
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50"
          >
            Audit Kredit Global
          </Link>
        </div>
      </div>

      {/* Primary KPI Grid */}
      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Link
          href="/admin/tenants"
          className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-2xs transition-colors hover:border-emerald-300"
        >
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Total Tenant Agensi</span>
            <Building2 className="h-4 w-4 text-emerald-600" />
          </div>
          <p className="mt-2 text-3xl font-extrabold text-slate-900 tabular-nums">
            {stats.totalTenants.toLocaleString("id-ID")}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Klik untuk kelola kuota &amp; profil
          </p>
        </Link>

        <Link
          href="/admin/projects"
          className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-2xs transition-colors hover:border-emerald-300"
        >
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Proyek Lowongan</span>
            <Briefcase className="h-4 w-4 text-teal-600" />
          </div>
          <p className="mt-2 text-3xl font-extrabold text-slate-900 tabular-nums">
            {stats.activeProjectsCount.toLocaleString("id-ID")}
            <span className="text-base font-semibold text-slate-400">
              {" "}
              / {stats.totalProjectsCount.toLocaleString("id-ID")}
            </span>
          </p>
          <p className="mt-1 text-xs text-slate-500">Proyek aktif dari total</p>
        </Link>

        <Link
          href="/admin/candidates"
          className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-2xs transition-colors hover:border-emerald-300"
        >
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Kandidat &amp; Penempatan</span>
            <Users className="h-4 w-4 text-emerald-600" />
          </div>
          <p className="mt-2 text-3xl font-extrabold text-slate-900 tabular-nums">
            {stats.totalCandidatesCount.toLocaleString("id-ID")}
          </p>
          <p className="mt-1 text-xs text-emerald-700 font-semibold">
            {stats.hiredCount.toLocaleString("id-ID")} kandidat closing HIRED
          </p>
        </Link>

        <Link
          href="/admin/ledger"
          className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-2xs transition-colors hover:border-emerald-300"
        >
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Kredit Beredar</span>
            <Coins className="h-4 w-4 text-amber-600" />
          </div>
          <p className="mt-2 text-3xl font-extrabold text-slate-900 tabular-nums">
            {stats.totalCredits.toLocaleString("id-ID")}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {stats.paidOrdersCount} order lunas ·{" "}
            {formatRupiah(stats.paidRevenueIdr)}
          </p>
        </Link>
      </section>

      {/* Secondary Operations Strip */}
      <section className="grid gap-4 md:grid-cols-2">
        <Link
          href="/admin/whatsapp"
          className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-2xs flex items-center justify-between gap-4 hover:border-teal-300 transition-colors"
        >
          <div className="flex items-center gap-3.5">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-teal-50 border border-teal-200 text-teal-700 shrink-0">
              <MessageSquare className="h-5 w-5" />
            </div>
            <div>
              <p className="text-sm font-bold text-slate-900">
                Antrean Broadcast WhatsApp
              </p>
              <p className="text-xs text-slate-600 mt-0.5">
                {stats.queuedWaCount} pesan sedang menunggu / diproses lintas agensi
              </p>
            </div>
          </div>
          <ArrowRight className="h-4 w-4 text-slate-400 shrink-0" />
        </Link>

        <Link
          href="/admin/compliance"
          className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-2xs flex items-center justify-between gap-4 hover:border-amber-300 transition-colors"
        >
          <div className="flex items-center gap-3.5">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-amber-50 border border-amber-200 text-amber-700 shrink-0">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <p className="text-sm font-bold text-slate-900">
                Klaim Garansi &amp; Kepatuhan UU PDP
              </p>
              <p className="text-xs text-slate-600 mt-0.5">
                {stats.openClaimsCount} klaim garansi penggantian berstatus OPEN
              </p>
            </div>
          </div>
          <ArrowRight className="h-4 w-4 text-slate-400 shrink-0" />
        </Link>
      </section>

      {/* Two-Column Snapshots */}
      <section className="grid gap-6 lg:grid-cols-12">
        {/* Recent Tenants */}
        <div className="lg:col-span-6 rounded-2xl border border-slate-200/90 bg-white p-5 shadow-2xs space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900">
              Agensi Tenant Terdaftar
            </h2>
            <Link
              href="/admin/tenants"
              className="text-xs font-semibold text-emerald-700 hover:underline"
            >
              Kelola semua →
            </Link>
          </div>

          <div className="space-y-2.5">
            {stats.recentTenants.map((t) => {
              const loc =
                formatStandardLocationLabel({
                  regencyName: t.regency?.name,
                  provinceName: t.province?.name,
                }) || t.headquartersLabel;
              return (
                <div
                  key={t.id}
                  className="rounded-xl border border-slate-200/80 bg-[#faf8f5] p-3.5 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0 space-y-0.5">
                    <p className="text-sm font-bold text-slate-900 truncate">
                      {t.name}
                    </p>
                    <p className="text-xs text-slate-600 truncate">
                      {t.email || t.slug} · {t._count.projects} proyek ·{" "}
                      {t._count.candidates} kandidat
                    </p>
                    {loc && (
                      <p className="inline-flex items-center gap-1 text-xs text-emerald-800 font-medium">
                        <MapPin className="h-3 w-3 shrink-0" />
                        {loc}
                      </p>
                    )}
                  </div>
                  <span className="shrink-0 rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-900 tabular-nums">
                    {t.creditBalance.toLocaleString("id-ID")} Kredit
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Recent Ledger */}
        <div className="lg:col-span-6 rounded-2xl border border-slate-200/90 bg-white p-5 shadow-2xs space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900">
              Mutasi Kredit Terbaru
            </h2>
            <Link
              href="/admin/ledger"
              className="text-xs font-semibold text-emerald-700 hover:underline"
            >
              Lihat ledger lengkap →
            </Link>
          </div>

          <div className="divide-y divide-slate-100">
            {stats.recentLedger.map((row) => (
              <div
                key={row.id}
                className="py-2.5 flex items-center justify-between gap-3 text-xs"
              >
                <div className="min-w-0">
                  <p className="font-semibold text-slate-900 truncate">
                    {row.tenant.name}{" "}
                    {row.project?.code && (
                      <span className="font-mono text-slate-500">
                        ({row.project.code})
                      </span>
                    )}
                  </p>
                  <p className="text-slate-600 truncate">{row.description}</p>
                  <p className="text-slate-400">
                    {formatWibDateTimeShort(row.createdAt)} WIB
                  </p>
                </div>
                <span
                  className={`shrink-0 text-sm font-bold tabular-nums ${
                    row.delta > 0 ? "text-emerald-700" : "text-slate-800"
                  }`}
                >
                  {row.delta > 0 ? `+${row.delta}` : row.delta}
                </span>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}

export default function AdminOverviewPage() {
  return (
    <Suspense
      fallback={
        <div className="flex items-center gap-2 text-sm text-slate-600 py-10">
          <Loader2 className="h-4 w-4 animate-spin text-emerald-600" />
          <span>Memuat ringkasan platform...</span>
        </div>
      }
    >
      <AdminOverviewContent />
    </Suspense>
  );
}
