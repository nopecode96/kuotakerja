"use client";

import { useState } from "react";
import { Clock, Coins, TrendingDown, Users } from "lucide-react";
import { formatRupiah } from "@/lib/format";

export function RoiCalculator() {
  const [targetHires, setTargetHires] = useState(50);

  // Realistic operational recruitment funnel ratios:
  // ~4 applicants per qualified hire -> e.g. 50 hires => ~200 unique WA applicants
  const estimatedApplicants = targetHires * 4;
  // Manual HR screening averages ~18 mins per applicant (chat + check KTP/SKCK + schedule)
  const manualHours = Math.round((estimatedApplicants * 18) / 60);
  // KuotaKerja reduces admin work to final shortlist review (~1.5 mins per qualified applicant)
  const automatedHours = Math.max(2, Math.round((targetHires * 4) / 60));
  const hoursSaved = Math.max(0, manualHours - automatedHours);
  const creditCostPerApplicant = estimatedApplicants >= 1500 ? 2000 : 2500;
  const totalCreditBudget = estimatedApplicants * creditCostPerApplicant;

  return (
    <div className="rounded-3xl border border-slate-200/90 bg-white p-6 sm:p-8 shadow-sm space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <span className="text-xs font-bold uppercase tracking-wider text-teal-700">
            Kalkulator ROI &amp; Kuota Kredit
          </span>
          <h3 className="text-xl sm:text-2xl font-bold text-slate-900">
            Target Kebutuhan Penempatan Bulan Ini
          </h3>
        </div>
        <div className="rounded-2xl bg-emerald-50 border border-emerald-200 px-4 py-2 text-right shrink-0">
          <p className="text-[11px] font-semibold text-emerald-800">
            Target Kandidat Lolos
          </p>
          <p className="text-2xl font-extrabold text-emerald-900">
            {targetHires} Orang
          </p>
        </div>
      </div>

      {/* Slider */}
      <div className="space-y-2">
        <input
          type="range"
          min={10}
          max={500}
          step={10}
          value={targetHires}
          onChange={(e) => setTargetHires(Number(e.target.value))}
          aria-label="Target jumlah kandidat diterima"
          className="w-full h-2.5 rounded-lg appearance-none cursor-pointer bg-slate-200 accent-emerald-600"
        />
        <div className="flex justify-between text-xs font-medium text-slate-500">
          <span>10 Kandidat</span>
          <span>150 Kandidat</span>
          <span>300 Kandidat</span>
          <span>500 Kandidat</span>
        </div>
      </div>

      {/* Metrics Grid */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200/80 bg-[#faf8f5] p-4 space-y-1">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-600">
            <Users className="h-4 w-4 text-teal-700" />
            <span>Pelamar Disaring</span>
          </div>
          <p className="text-2xl font-extrabold text-slate-900">
            {estimatedApplicants.toLocaleString("id-ID")}
          </p>
          <p className="text-[11px] text-slate-500">
            Estimasi 4 pelamar per penempatan
          </p>
        </div>

        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 space-y-1">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-800">
            <Clock className="h-4 w-4 text-emerald-700" />
            <span>Jam Kerja HR Dihemat</span>
          </div>
          <p className="text-2xl font-extrabold text-emerald-900">
            {hoursSaved.toLocaleString("id-ID")} Jam
          </p>
          <p className="text-[11px] text-emerald-800">
            Dari {manualHours} jam manual → {automatedHours} jam
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-[#faf8f5] p-4 space-y-1">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-600">
            <Coins className="h-4 w-4 text-amber-600" />
            <span>Estimasi Kuota Kredit</span>
          </div>
          <p className="text-2xl font-extrabold text-slate-900">
            {formatRupiah(totalCreditBudget)}
          </p>
          <p className="text-[11px] text-slate-500">
            {formatRupiah(creditCostPerApplicant)} / pelamar unik
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-[#faf8f5] p-4 space-y-1">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-600">
            <TrendingDown className="h-4 w-4 text-emerald-700" />
            <span>Biaya / Kandidat Lolos</span>
          </div>
          <p className="text-2xl font-extrabold text-slate-900">
            {formatRupiah(Math.round(totalCreditBudget / targetHires))}
          </p>
          <p className="text-[11px] text-slate-500">
            Tanpa biaya langganan per user HR
          </p>
        </div>
      </div>
    </div>
  );
}
