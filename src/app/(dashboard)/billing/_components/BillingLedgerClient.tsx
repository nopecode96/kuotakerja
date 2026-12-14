"use client";

import { useState } from "react";
import type { CreditEntryType, CreditOrderStatus } from "@prisma/client";
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  Loader2,
  Receipt,
  Search,
} from "lucide-react";
import { formatRupiah, formatWibDateTimeShort } from "@/lib/format";

export type LedgerEntryRow = {
  id: string;
  delta: number;
  balanceAfter: number;
  type: CreditEntryType;
  description: string;
  projectCode: string | null;
  expiresAt: string | null;
  createdAt: string;
};

export type CreditOrderRow = {
  id: string;
  planCode: string;
  creditAmount: number;
  amountIdr: number;
  status: CreditOrderStatus;
  externalRef: string;
  paidAt: string | null;
  createdAt: string;
};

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

type BillingLedgerClientProps = {
  initialBalance: number;
  lowCreditThreshold: number;
  initialLedger: LedgerEntryRow[];
  initialOrders: CreditOrderRow[];
  mockPaymentEnabled: boolean;
};

export function BillingLedgerClient({
  initialBalance,
  lowCreditThreshold,
  initialLedger,
  initialOrders,
  mockPaymentEnabled,
}: BillingLedgerClientProps) {
  const [balance, setBalance] = useState(initialBalance);
  const [ledger, setLedger] = useState<LedgerEntryRow[]>(initialLedger);
  const [orders, setOrders] = useState<CreditOrderRow[]>(initialOrders);

  const [typeFilter, setTypeFilter] = useState<"ALL" | CreditEntryType>("ALL");
  const [search, setSearch] = useState("");
  const [creatingPlan, setCreatingPlan] = useState<string | null>(null);
  const [confirmingRef, setConfirmingRef] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const filteredLedger = ledger.filter((entry) => {
    if (typeFilter !== "ALL" && entry.type !== typeFilter) return false;
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      entry.description.toLowerCase().includes(q) ||
      (entry.projectCode?.toLowerCase().includes(q) ?? false)
    );
  });

  const exportUrl = (() => {
    const sp = new URLSearchParams();
    if (typeFilter !== "ALL") sp.set("type", typeFilter);
    if (search.trim()) sp.set("q", search.trim());
    const qs = sp.toString();
    return `/api/billing/ledger/export${qs ? `?${qs}` : ""}`;
  })();

  async function handleCreateInvoice(planCode: "PAYG_500" | "PRO_1500" | "ENTERPRISE_5000") {
    setCreatingPlan(planCode);
    setFeedback(null);
    try {
      const res = await fetch("/api/billing/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ planCode }),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        order?: CreditOrderRow;
        error?: string;
      };
      if (!res.ok || !json.order) {
        setFeedback(json.error || "Gagal membuat invoice pembelian kredit.");
        return;
      }
      setOrders((prev) => [json.order!, ...prev]);
      setFeedback(
        `Invoice ${json.order.externalRef} berhasil dibuat. Selesaikan pembayaran atau uji webhook pembayaran di bawah.`
      );
    } finally {
      setCreatingPlan(null);
    }
  }

  async function handleSimulatePaymentWebhook(externalRef: string) {
    setConfirmingRef(externalRef);
    setFeedback(null);
    try {
      const res = await fetch("/api/webhooks/payment", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          externalRef,
          status: "PAID",
          channel: "LOCAL_TEST_QRIS",
        }),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        balanceAfter?: number | null;
        order?: CreditOrderRow;
        error?: string;
      };
      if (!res.ok || !json.ok || !json.order) {
        setFeedback(json.error || "Gagal memproses webhook pembayaran.");
        return;
      }
      setOrders((prev) =>
        prev.map((o) => (o.externalRef === externalRef ? json.order! : o))
      );
      if (typeof json.balanceAfter === "number") {
        setBalance(json.balanceAfter);
        setLedger((prev) => [
          {
            id: `paid-${externalRef}`,
            delta: json.order!.creditAmount,
            balanceAfter: json.balanceAfter!,
            type: "TOP_UP",
            description: `Pembayaran Invoice ${externalRef} (${json.order!.planCode})`,
            projectCode: null,
            expiresAt: null,
            createdAt: new Date().toISOString(),
          },
          ...prev,
        ]);
      }
      setFeedback(
        `Pembayaran ${externalRef} lunas. Saldo kredit otomatis bertambah +${json.order.creditAmount}.`
      );
    } finally {
      setConfirmingRef(null);
    }
  }

  return (
    <div className="space-y-6">
      {balance <= lowCreditThreshold && (
        <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 flex items-start gap-3 text-sm text-amber-950">
          <AlertTriangle className="h-5 w-5 text-amber-600 shrink-0 mt-0.5" />
          <div>
            <p className="font-bold">
              Peringatan Kuota Menipis (Sisa {balance} kredit, ambang batas {lowCreditThreshold})
            </p>
            <p className="text-xs text-amber-900 mt-0.5">
              Segera isi ulang paket kredit agar screening pelamar WhatsApp &amp; verifikasi AI tidak terhenti otomatis.
            </p>
          </div>
        </div>
      )}

      {feedback && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-900">
          {feedback}
        </div>
      )}

      {/* Invoice & Payment Gateway Section */}
      <section className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-2xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Receipt className="h-4.5 w-4.5 text-emerald-700" />
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Pemesanan Paket Kredit &amp; Status Invoice
              </h2>
              <p className="text-xs text-slate-500">
                Buat invoice pembayaran paket dan konfirmasi otomatis via webhook pembayaran.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            {(
              [
                { code: "PAYG_500", label: "+ Invoice 500 Kredit" },
                { code: "PRO_1500", label: "+ Invoice 1.500 Kredit" },
              ] as const
            ).map((btn) => (
              <button
                key={btn.code}
                type="button"
                disabled={creatingPlan !== null}
                onClick={() => handleCreateInvoice(btn.code)}
                className="min-h-[40px] rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 disabled:opacity-50"
              >
                {creatingPlan === btn.code ? "Membuat..." : btn.label}
              </button>
            ))}
          </div>
        </div>

        {orders.length === 0 ? (
          <p className="text-xs text-slate-500">
            Belum ada invoice pembelian paket tercatat.
          </p>
        ) : (
          <div className="divide-y divide-slate-100">
            {orders.map((order) => (
              <div
                key={order.id}
                className="py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs"
              >
                <div>
                  <p className="font-mono font-bold text-slate-900">
                    {order.externalRef}{" "}
                    <span className="font-sans font-semibold text-emerald-800">
                      (+{order.creditAmount.toLocaleString("id-ID")} kredit)
                    </span>
                  </p>
                  <p className="text-slate-500">
                    {order.planCode} · {formatRupiah(order.amountIdr)} ·{" "}
                    {formatWibDateTimeShort(order.createdAt)} WIB
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span
                    className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                      order.status === "PAID"
                        ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                        : order.status === "PENDING"
                          ? "border-amber-200 bg-amber-50 text-amber-800"
                          : "border-rose-200 bg-rose-50 text-rose-700"
                    }`}
                  >
                    {order.status}
                  </span>
                  {order.status === "PENDING" && mockPaymentEnabled && (
                    <button
                      type="button"
                      disabled={confirmingRef === order.externalRef}
                      onClick={() =>
                        handleSimulatePaymentWebhook(order.externalRef)
                      }
                      className="inline-flex min-h-[36px] items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1 text-[11px] font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                    >
                      {confirmingRef === order.externalRef ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <CheckCircle2 className="h-3.5 w-3.5" />
                      )}
                      Simulasi Bayar Lunas
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Filterable Quota Ledger + CSV Export */}
      <section className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-2xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <h2 className="text-base font-bold text-slate-900">
            Audit Trail Mutasi Kredit (CreditLedger)
          </h2>

          <a
            href={exportUrl}
            className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-[#faf8f5] px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100 shrink-0"
          >
            <Download className="h-3.5 w-3.5 text-emerald-700" />
            Ekspor CSV
          </a>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari kode proyek atau keterangan mutasi..."
              className="w-full min-h-[42px] rounded-xl border border-slate-300 bg-white pl-9 pr-3.5 py-2 text-xs text-slate-900"
            />
          </div>
          <select
            value={typeFilter}
            onChange={(e) =>
              setTypeFilter(e.target.value as "ALL" | CreditEntryType)
            }
            className="min-h-[42px] rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs text-slate-900"
          >
            <option value="ALL">Semua Tipe Mutasi</option>
            <option value="TOP_UP">Top-Up</option>
            <option value="SCREENING_DEDUCTION">Screening Pelamar</option>
            <option value="REFUND">Refund</option>
            <option value="ADJUSTMENT">Penyesuaian</option>
          </select>
        </div>

        {filteredLedger.length === 0 ? (
          <p className="text-sm text-slate-500 py-6 text-center">
            Tidak ada mutasi kredit yang cocok dengan filter saat ini.
          </p>
        ) : (
          <div className="divide-y divide-slate-100">
            {filteredLedger.map((entry) => {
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
                      {entry.projectCode && (
                        <span className="rounded bg-[#faf8f5] border border-slate-200 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-slate-700">
                          {entry.projectCode}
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
