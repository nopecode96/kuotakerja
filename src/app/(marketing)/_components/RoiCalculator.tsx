"use client";

import { useState } from "react";
import { Clock, Coins, TrendingDown, Users } from "lucide-react";
import { formatRupiah } from "@/lib/format";

export function RoiCalculator() {
  const [targetHires, setTargetHires] = useState(50);

  const estimatedApplicants = targetHires * 4;
  const manualHours = Math.round((estimatedApplicants * 18) / 60);
  const automatedHours = Math.max(2, Math.round((targetHires * 4) / 60));
  const hoursSaved = Math.max(0, manualHours - automatedHours);
  const creditCostPerApplicant = estimatedApplicants >= 1500 ? 2000 : 2500;
  const totalCreditBudget = estimatedApplicants * creditCostPerApplicant;
  const costPerHire = Math.round(totalCreditBudget / targetHires);

  return (
    <div className="rounded-3xl border border-slate-200 bg-white p-6 sm:p-8 shadow-sm space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <span className="text-xs font-bold uppercase tracking-wider text-teal-800">
            Kalkulator ROI &amp; Kuota Kredit
          </span>
          <h3 className="font-display text-xl sm:text-2xl font-bold text-slate-900">
            Simulasi Kebutuhan Penempatan Bulanan
          </h3>
          <p className="text-xs sm:text-sm text-slate-600">
            Geser target kandidat diterima untuk melihat estimasi jam kerja HR yang dihemat dan kebutuhan kuota kredit.
          </p>
        </div>

        <div className="rounded-2xl bg-emerald-950 px-5 py-3 text-white sm:text-right shrink-0">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-300">
            Target Penempatan
          </p>
          <p className="text-2xl font-extrabold tabular-nums">
            {targetHires} Orang
          </p>
        </div>
      </div>

      {/* Touch-friendly Slider */}
      <div className="space-y-2 pt-1">
        <div className="flex min-h-[44px] items-center">
          <input
            type="range"
            min={10}
            max={500}
            step={10}
            value={targetHires}
            onChange={(e) => setTargetHires(Number(e.target.value))}
            aria-label="Target jumlah kandidat diterima"
            className="w-full h-3 rounded-lg appearance-none cursor-pointer bg-slate-200 accent-emerald-700"
          />
        </div>
        <div className="flex justify-between text-xs font-medium text-slate-600 tabular-nums">
          <span>10</span>
          <span>150</span>
          <span>300</span>
          <span>500 Kandidat</span>
        </div>
      </div>

      {/* Metrics Grid */}
      <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-[#faf8f5] p-4 space-y-1">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
            <Users className="h-4 w-4 text-teal-700 shrink-0" />
            <span>Pelamar Disaring</span>
          </div>
          <p className="text-2xl font-extrabold text-slate-900 tabular-nums">
            {estimatedApplicants.toLocaleString("id-ID")}
          </p>
          <p className="text-[11px] text-slate-600">
            Asumsi rasio 4 pelamar / penempatan
          </p>
        </div>

        <div className="rounded-2xl border border-emerald-300 bg-emerald-50 p-4 space-y-1">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-900">
            <Clock className="h-4 w-4 text-emerald-700 shrink-0" />
            <span>Jam Kerja HR Dihemat</span>
          </div>
          <p className="text-2xl font-extrabold text-emerald-950 tabular-nums">
            {hoursSaved.toLocaleString("id-ID")} Jam
          </p>
          <p className="text-[11px] text-emerald-900 tabular-nums">
            Dari {manualHours} jam manual → {automatedHours} jam
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-[#faf8f5] p-4 space-y-1">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
            <Coins className="h-4 w-4 text-amber-700 shrink-0" />
            <span>Estimasi Budget Kredit</span>
          </div>
          <p className="text-2xl font-extrabold text-slate-900 tabular-nums">
            {formatRupiah(totalCreditBudget)}
          </p>
          <p className="text-[11px] text-slate-600 tabular-nums">
            {formatRupiah(creditCostPerApplicant)} / pelamar unik
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-[#faf8f5] p-4 space-y-1">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
            <TrendingDown className="h-4 w-4 text-emerald-700 shrink-0" />
            <span>Biaya / Kandidat Lolos</span>
          </div>
          <p className="text-2xl font-extrabold text-slate-900 tabular-nums">
            {formatRupiah(costPerHire)}
          </p>
          <p className="text-[11px] text-slate-600">
            Tanpa biaya seat admin bulanan
          </p>
        </div>
      </div>
    </div>
  );
}
