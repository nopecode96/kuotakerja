"use client";

import { useMemo, useState } from "react";
import type { CreditEntryType, CreditOrderStatus } from "@prisma/client";
import { Download, Search } from "lucide-react";
import { formatRupiah, formatWibDateTimeShort } from "@/lib/format";

export type AdminLedgerRow = {
  id: string;
  delta: number;
  balanceAfter: number;
  type: CreditEntryType;
  description: string;
  idempotencyKey: string | null;
  createdAt: string;
  tenantName: string;
  projectCode: string | null;
};

export type AdminOrderRow = {
  id: string;
  planCode: string;
  creditAmount: number;
  amountIdr: number;
  status: CreditOrderStatus;
  externalRef: string;
  tenantName: string;
  paidAt: string | null;
  createdAt: string;
};

const ORDER_STATUS_BADGE: Record<CreditOrderStatus, string> = {
  PAID: "bg-emerald-50 text-emerald-800 border-emerald-200",
  PENDING: "bg-amber-50 text-amber-800 border-amber-200",
  EXPIRED: "bg-slate-100 text-slate-700 border-slate-200",
  FAILED: "bg-rose-50 text-rose-800 border-rose-200",
};

export function AdminLedgerClient({
  ledger,
  orders,
}: {
  ledger: AdminLedgerRow[];
  orders: AdminOrderRow[];
}) {
  const [typeFilter, setTypeFilter] = useState<"ALL" | CreditEntryType>("ALL");
  const [query, setQuery] = useState("");

  const filteredLedger = useMemo(() => {
    const q = query.trim().toLowerCase();
    return ledger.filter((row) => {
      if (typeFilter !== "ALL" && row.type !== typeFilter) return false;
      if (q) {
        const hay = `${row.tenantName} ${row.projectCode ?? ""} ${row.description} ${row.idempotencyKey ?? ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [ledger, query, typeFilter]);

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
            Kredit, Order Billing &amp; Ledger Global
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Audit seluruh transaksi pembelian kuota (CreditOrder) dan pemotongan kredit atomik di seluruh tenant.
          </p>
        </div>
        <a
          href="/api/billing/ledger/export?scope=admin"
          className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white shadow-xs hover:bg-emerald-700"
        >
          <Download className="h-4 w-4" />
          Ekspor CSV Global
        </a>
      </div>

      {/* Orders Section */}
      <section className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-2xs space-y-4">
        <h2 className="text-base font-bold text-slate-900">
          Riwayat Order Pembelian Kredit ({orders.length})
        </h2>

        {orders.length === 0 ? (
          <p className="text-sm text-slate-500 py-4">
            Belum ada order pembelian kredit tercatat.
          </p>
        ) : (
          <div className="divide-y divide-slate-100">
            {orders.map((ord) => (
              <div
                key={ord.id}
                className="py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs"
              >
                <div className="space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-slate-900 text-sm">
                      {ord.tenantName}
                    </span>
                    <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-xs font-semibold text-slate-700">
                      {ord.planCode}
                    </span>
                    <span
                      className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${ORDER_STATUS_BADGE[ord.status]}`}
                    >
                      {ord.status}
                    </span>
                  </div>
                  <p className="text-slate-500 font-mono">{ord.externalRef}</p>
                  <p className="text-slate-400">
                    Dibuat {formatWibDateTimeShort(ord.createdAt)} WIB
                    {ord.paidAt
                      ? ` · Lunas ${formatWibDateTimeShort(ord.paidAt)} WIB`
                      : ""}
                  </p>
                </div>
                <div className="text-left sm:text-right shrink-0">
                  <p className="text-sm font-bold text-slate-900 tabular-nums">
                    {formatRupiah(ord.amountIdr)}
                  </p>
                  <p className="text-xs font-semibold text-emerald-700 tabular-nums">
                    +{ord.creditAmount.toLocaleString("id-ID")} Kredit
                  </p>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Ledger Section */}
      <section className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-2xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h2 className="text-base font-bold text-slate-900">
            Credit Ledger Global ({filteredLedger.length})
          </h2>
          <div className="flex flex-wrap gap-2.5">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Cari tenant, deskripsi, atau key..."
                className="min-h-[40px] rounded-xl border border-slate-300 bg-white pl-9 pr-3 py-1.5 text-sm"
              />
            </div>
            <select
              aria-label="Filter tipe ledger"
              value={typeFilter}
              onChange={(e) =>
                setTypeFilter(e.target.value as "ALL" | CreditEntryType)
              }
              className="min-h-[40px] rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-sm"
            >
              <option value="ALL">Semua Tipe</option>
              <option value="TOP_UP">TOP_UP</option>
              <option value="SCREENING_DEDUCTION">SCREENING_DEDUCTION</option>
              <option value="REFUND">REFUND</option>
              <option value="ADJUSTMENT">ADJUSTMENT</option>
            </select>
          </div>
        </div>

        <div className="divide-y divide-slate-100">
          {filteredLedger.map((row) => (
            <div
              key={row.id}
              className="py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs"
            >
              <div className="space-y-0.5">
                <p className="font-semibold text-slate-900 text-sm">
                  {row.tenantName}{" "}
                  {row.projectCode && (
                    <span className="font-mono text-xs text-slate-600">
                      ({row.projectCode})
                    </span>
                  )}
                </p>
                <p className="text-slate-600">{row.description}</p>
                <p className="text-slate-400">
                  {formatWibDateTimeShort(row.createdAt)} WIB
                  {row.idempotencyKey ? ` · ${row.idempotencyKey}` : ""}
                </p>
              </div>

              <div className="flex items-center gap-3 shrink-0">
                <span className="rounded-md bg-slate-100 px-2.5 py-0.5 font-mono text-xs font-semibold text-slate-700">
                  {row.type}
                </span>
                <div className="text-right min-w-[72px]">
                  <p
                    className={`text-sm font-bold tabular-nums ${
                      row.delta > 0 ? "text-emerald-700" : "text-slate-800"
                    }`}
                  >
                    {row.delta > 0 ? `+${row.delta}` : row.delta}
                  </p>
                  <p className="text-[11px] text-slate-500 tabular-nums">
                    Saldo: {row.balanceAfter}
                  </p>
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
