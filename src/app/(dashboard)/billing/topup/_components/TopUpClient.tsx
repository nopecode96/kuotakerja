"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Coins,
  Loader2,
} from "lucide-react";
import { formatRupiah } from "@/lib/format";

type PlanCode = "PAYG_500" | "PRO_1500";

const PACKAGES: Array<{
  code: PlanCode;
  name: string;
  credits: number;
  priceIdr: number;
  validityLabel: string;
  perApplicantLabel: string;
  highlight?: boolean;
}> = [
  {
    code: "PAYG_500",
    name: "Paket PAYG 500",
    credits: 500,
    priceIdr: 1250000,
    validityLabel: "Masa aktif 3 bulan",
    perApplicantLabel: "Rp 2.500 / pelamar unik",
  },
  {
    code: "PRO_1500",
    name: "Paket PRO 1.500",
    credits: 1500,
    priceIdr: 3000000,
    validityLabel: "Masa aktif 12 bulan",
    perApplicantLabel: "Rp 2.000 / pelamar unik",
    highlight: true,
  },
];

type TopUpClientProps = {
  tenantId: string;
  tenantName: string;
  currentBalance: number;
};

export function TopUpClient({
  tenantId,
  tenantName,
  currentBalance,
}: TopUpClientProps) {
  const router = useRouter();
  const [selectedPlan, setSelectedPlan] = useState<PlanCode>("PAYG_500");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleTopUp() {
    setError(null);
    setSubmitting(true);

    try {
      const res = await fetch("/api/billing/topup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tenantId,
          planCode: selectedPlan,
        }),
      });

      const data = (await res.json()) as { error?: string; ok?: boolean };
      if (!res.ok || !data.ok) {
        setError(data.error || "Gagal memproses top-up kredit.");
        return;
      }

      router.push("/billing");
      router.refresh();
    } catch {
      setError("Gagal terhubung ke server.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-6 max-w-2xl">
      <div>
        <Link
          href="/billing"
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
        >
          <ArrowLeft className="h-4 w-4" />
          Kembali ke Billing
        </Link>
      </div>

      <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-2xs flex items-center justify-between gap-3">
        <div>
          <p className="text-xs text-slate-500">Agensi</p>
          <p className="text-sm font-bold text-slate-900">{tenantName}</p>
        </div>
        <div className="text-right">
          <p className="text-xs text-slate-500">Saldo Saat Ini</p>
          <p className="text-base font-bold text-emerald-700">
            {currentBalance.toLocaleString("id-ID")} kredit
          </p>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        {PACKAGES.map((pkg) => {
          const isSelected = selectedPlan === pkg.code;
          return (
            <button
              key={pkg.code}
              type="button"
              onClick={() => setSelectedPlan(pkg.code)}
              className={`rounded-2xl border p-5 text-left transition-all space-y-3 ${
                isSelected
                  ? "border-emerald-600 bg-emerald-50/40 ring-2 ring-emerald-100"
                  : "border-slate-200/90 bg-white hover:border-slate-300"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold uppercase tracking-wider text-teal-700">
                  {pkg.name}
                </span>
                {isSelected && (
                  <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0" />
                )}
              </div>

              <div>
                <p className="text-2xl font-bold text-slate-900">
                  {pkg.credits.toLocaleString("id-ID")} Kredit
                </p>
                <p className="mt-1 text-lg font-semibold text-emerald-700">
                  {formatRupiah(pkg.priceIdr)}
                </p>
              </div>

              <div className="pt-2 border-t border-slate-200/70 space-y-1 text-xs text-slate-600">
                <p>{pkg.perApplicantLabel}</p>
                <p className="font-medium text-amber-700">
                  {pkg.validityLabel}
                </p>
              </div>
            </button>
          );
        })}
      </div>

      {error && (
        <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-sm text-rose-800">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-rose-600" />
          <span>{error}</span>
        </div>
      )}

      <button
        type="button"
        disabled={submitting}
        onClick={handleTopUp}
        className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-6 py-3 text-sm font-semibold text-white shadow-xs hover:bg-emerald-700 disabled:opacity-60"
      >
        {submitting ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" />
            Memproses Top-Up...
          </>
        ) : (
          <>
            <Coins className="h-4 w-4" />
            Proses Top-Up Kredit ({selectedPlan === "PAYG_500" ? "500" : "1.500"} Kredit)
          </>
        )}
      </button>
    </div>
  );
}
