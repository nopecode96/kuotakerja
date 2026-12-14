import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import type { CreditEntryType } from "@prisma/client";
import { ArrowUpRight, Coins, Loader2, Plus } from "lucide-react";
import { formatWibDateTimeShort } from "@/lib/format";
import { prisma } from "@/lib/prisma";
import { resolveActiveTenant } from "@/lib/tenant";

const ENTRY_TYPE_META: Record<
  CreditEntryType,
  { label: string; badgeClass: string }
> = {
  TOP_UP: {
    label: "Top-Up",
    badgeClass: "bg-emerald-50 text-emerald-800 border-emerald-200",
  },
  SCREENING_DEDUCTION: {
    label: "Screening Pelamar",
    badgeClass: "bg-slate-100 text-slate-700 border-slate-200",
  },
  REFUND: {
    label: "Refund",
    badgeClass: "bg-sky-50 text-sky-800 border-sky-200",
  },
  ADJUSTMENT: {
    label: "Penyesuaian",
    badgeClass: "bg-amber-50 text-amber-800 border-amber-200",
  },
};

async function loadBillingData() {
  const tenant = await resolveActiveTenant();
  if (!tenant) return null;

  const ledger = await prisma.creditLedger.findMany({
    where: { tenantId: tenant.id },
    orderBy: { createdAt: "desc" },
    take: 50,
    include: {
      project: { select: { code: true } },
    },
  });

  return { tenant, ledger };
}

async function BillingContent() {
  await connection();
  const data = await loadBillingData();
  if (!data) return null;

  const { tenant, ledger } = data;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-teal-700">
            PAYG & Riwayat Kredit
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
            Kredit & Billing
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            1 kredit dipotong secara atomik per pelamar unik per proyek saat tautan pendaftaran dikirim via WhatsApp.
          </p>
        </div>

        <Link
          href="/billing/topup"
          className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-emerald-700 shrink-0"
        >
          <Plus className="h-4 w-4" />
          Top-Up Kredit
        </Link>
      </div>

      {/* Balance Card */}
      <section className="rounded-2xl border border-emerald-200/80 bg-white p-6 shadow-2xs flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-700">
            <Coins className="h-7 w-7" />
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Saldo Kredit Tersedia
            </p>
            <p className="text-3xl font-bold tracking-tight text-slate-900">
              {tenant.creditBalance.toLocaleString("id-ID")}{" "}
              <span className="text-base font-medium text-slate-500">
                kredit
              </span>
            </p>
          </div>
        </div>

        <Link
          href="/billing/topup"
          className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2 text-sm font-semibold text-emerald-800 hover:bg-emerald-100"
        >
          Pilih Paket Kredit
          <ArrowUpRight className="h-4 w-4" />
        </Link>
      </section>

      {/* Ledger History */}
      <section className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-2xs space-y-4">
        <h2 className="text-base font-bold text-slate-900">
          Riwayat Mutasi Kredit (CreditLedger)
        </h2>

        {ledger.length === 0 ? (
          <p className="text-sm text-slate-500 py-6 text-center">
            Belum ada transaksi kredit tercatat.
          </p>
        ) : (
          <div className="divide-y divide-slate-100">
            {ledger.map((entry) => {
              const meta = ENTRY_TYPE_META[entry.type];
              const isPositive = entry.delta > 0;
              return (
                <div
                  key={entry.id}
                  className="py-3.5 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${meta.badgeClass}`}
                      >
                        {meta.label}
                      </span>
                      {entry.project?.code && (
                        <span className="rounded bg-[#faf8f5] border border-slate-200 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-slate-700">
                          {entry.project.code}
                        </span>
                      )}
                      <span className="text-xs text-slate-500">
                        {formatWibDateTimeShort(entry.createdAt)} WIB
                      </span>
                    </div>
                    <p className="text-sm text-slate-800">
                      {entry.description}
                    </p>
                    {entry.expiresAt && (
                      <p className="text-[11px] text-amber-700">
                        Berlaku s/d{" "}
                        {new Date(entry.expiresAt).toLocaleDateString("id-ID", {
                          day: "numeric",
                          month: "short",
                          year: "numeric",
                        })}
                      </p>
                    )}
                  </div>

                  <div className="flex sm:flex-col items-center sm:items-end justify-between gap-1 shrink-0">
                    <span
                      className={`text-base font-bold ${
                        isPositive ? "text-emerald-700" : "text-slate-800"
                      }`}
                    >
                      {isPositive ? `+${entry.delta}` : entry.delta}
                    </span>
                    <span className="text-xs text-slate-500">
                      Saldo: {entry.balanceAfter.toLocaleString("id-ID")}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}

export default function BillingPage() {
  return (
    <Suspense
      fallback={
        <div className="flex items-center gap-2 text-sm text-slate-600 py-8">
          <Loader2 className="h-4 w-4 animate-spin text-emerald-600" />
          <span>Memuat data billing...</span>
        </div>
      }
    >
      <BillingContent />
    </Suspense>
  );
}
