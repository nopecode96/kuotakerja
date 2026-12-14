"use client";

import { useState } from "react";
import {
  CalendarCheck2,
  CheckCircle2,
  FileCheck2,
  Filter,
  MessageSquare,
  UserCheck,
} from "lucide-react";

const STAGES = [
  {
    id: "intake",
    label: "100 Kandidat Masuk",
    metric: "100 WA",
    conversion: "100%",
    detail:
      "Pelamar kirim kode #SATPAM-BDG via WhatsApp → 100 kredit terpakai transparan & Magic Link terkirim otomatis.",
    badge: "Akuisisi Instan",
    icon: MessageSquare,
    barWidth: "100%",
    tone: "bg-slate-900 text-white",
  },
  {
    id: "knockout",
    label: "Knockout Otomatis",
    metric: "62 Lolos",
    conversion: "62%",
    detail:
      "38 pelamar tanpa sertifikat Gada Pratama atau tinggi < 168 cm langsung tersaring sopan sebelum admin menyentuh berkas.",
    badge: "Filter Syarat Mutlak",
    icon: Filter,
    barWidth: "62%",
    tone: "bg-amber-600 text-white",
  },
  {
    id: "verified",
    label: "Dokumen Verified",
    metric: "48 Valid AI",
    conversion: "48%",
    detail:
      "KTP, SKCK aktif, dan Sertifikat Gada Pratama diverifikasi Gemini 2.5 Flash Vision (terbaca, tidak kedaluwarsa, cocok).",
    badge: "Gemini AI Vision",
    icon: FileCheck2,
    barWidth: "48%",
    tone: "bg-teal-600 text-white",
  },
  {
    id: "booked",
    label: "Jadwal Terkunci",
    metric: "34 Booking",
    conversion: "34%",
    detail:
      "Kandidat memilih sendiri slot 09:00–10:00 WIB. Sistem mengunci kuota & mengirim pengingat WhatsApp H-24 jam.",
    badge: "Self-Service WIB",
    icon: CalendarCheck2,
    barWidth: "34%",
    tone: "bg-emerald-600 text-white",
  },
  {
    id: "closing",
    label: "Closing Klien",
    metric: "18 HIRED",
    conversion: "18%",
    detail:
      "Klien meninjau shortlist terkurasi di client.kuotakerja.com dan mencatat keputusan HIRED secara real-time.",
    badge: "Audit Lengkap",
    icon: UserCheck,
    barWidth: "24%",
    tone: "bg-emerald-800 text-white",
  },
] as const;

export function HeroFunnelPreview() {
  const [activeId, setActiveId] = useState<string>("verified");
  const activeStage = STAGES.find((s) => s.id === activeId) ?? STAGES[2];

  return (
    <div className="rounded-3xl border border-slate-200/90 bg-white p-5 sm:p-6 shadow-xl shadow-slate-900/5 space-y-5">
      <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-wider text-teal-700">
            Live Funnel Preview · #SATPAM-BDG
          </p>
          <p className="text-sm font-bold text-slate-900">
            Simulasi Pipeline 100 Pelamar
          </p>
        </div>
        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-1 text-[11px] font-semibold text-emerald-800">
          <CheckCircle2 className="h-3.5 w-3.5" />
          Real-Time
        </span>
      </div>

      {/* Funnel Interactive Rows */}
      <div className="space-y-2">
        {STAGES.map((stage) => {
          const Icon = stage.icon;
          const isActive = stage.id === activeStage.id;

          return (
            <button
              key={stage.id}
              type="button"
              onClick={() => setActiveId(stage.id)}
              className={`w-full rounded-xl border p-3 text-left transition-all ${
                isActive
                  ? "border-emerald-500 bg-emerald-50/60 ring-2 ring-emerald-100"
                  : "border-slate-200/80 bg-[#faf8f5] hover:border-slate-300"
              }`}
            >
              <div className="flex items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2 font-semibold text-slate-900">
                  <Icon className="h-4 w-4 text-emerald-700 shrink-0" />
                  <span>{stage.label}</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="font-mono font-bold text-slate-800">
                    {stage.metric}
                  </span>
                  <span className="rounded bg-white border border-slate-200 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">
                    {stage.conversion}
                  </span>
                </div>
              </div>
              <div className="mt-2 h-1.5 w-full rounded-full bg-slate-200/80 overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all ${stage.tone.split(" ")[0]}`}
                  style={{ width: stage.barWidth }}
                />
              </div>
            </button>
          );
        })}
      </div>

      {/* Active Stage Explanation */}
      <div className="rounded-2xl border border-teal-200/80 bg-teal-50/70 p-4 space-y-1.5">
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold text-teal-900">
            {activeStage.label}
          </span>
          <span className="rounded-full bg-white px-2.5 py-0.5 text-[10px] font-bold text-teal-800 border border-teal-200">
            {activeStage.badge}
          </span>
        </div>
        <p className="text-xs text-teal-950/90 leading-relaxed">
          {activeStage.detail}
        </p>
      </div>
    </div>
  );
}
