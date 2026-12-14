import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { ArrowUpRight, Coins, Loader2, Plus } from "lucide-react";
import { env } from "@/lib/env";
import { prisma } from "@/lib/prisma";
import { requireDashboardTenant } from "@/lib/tenant";
import { BillingLedgerClient } from "./_components/BillingLedgerClient";

async function loadBillingData() {
  const tenant = await requireDashboardTenant();

  const [ledger, orders] = await Promise.all([
    prisma.creditLedger.findMany({
      where: { tenantId: tenant.id },
      orderBy: { createdAt: "desc" },
      take: 100,
      include: {
        project: { select: { code: true } },
      },
    }),
    prisma.creditOrder.findMany({
      where: { tenantId: tenant.id },
      orderBy: { createdAt: "desc" },
      take: 25,
    }),
  ]);

  let mockPaymentEnabled = false;
  try {
    mockPaymentEnabled = env.MOCK_WHATSAPP;
  } catch {
    mockPaymentEnabled = false;
  }

  return { tenant, ledger, orders, mockPaymentEnabled };
}

async function BillingContent() {
  await connection();
  const data = await loadBillingData();
  if (!data) return null;

  const { tenant, ledger, orders, mockPaymentEnabled } = data;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-teal-700">
            PAYG &amp; Deduplikasi Pelamar Unik
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
            Kredit &amp; Billing
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            1 kredit dipotong secara atomik per pelamar unik (jendela deduplikasi{" "}
            {tenant.dedupWindowDays} hari) dan bebas kuota untuk kandidat Replacement Guarantee.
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

      <BillingLedgerClient
        initialBalance={tenant.creditBalance}
        lowCreditThreshold={tenant.lowCreditThreshold}
        mockPaymentEnabled={mockPaymentEnabled}
        initialLedger={ledger.map((e) => ({
          id: e.id,
          delta: e.delta,
          balanceAfter: e.balanceAfter,
          type: e.type,
          description: e.description,
          projectCode: e.project?.code ?? null,
          expiresAt: e.expiresAt?.toISOString() ?? null,
          createdAt: e.createdAt.toISOString(),
        }))}
        initialOrders={orders.map((o) => ({
          id: o.id,
          planCode: o.planCode,
          creditAmount: o.creditAmount,
          amountIdr: o.amountIdr,
          status: o.status,
          externalRef: o.externalRef,
          paidAt: o.paidAt?.toISOString() ?? null,
          createdAt: o.createdAt.toISOString(),
        }))}
      />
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
