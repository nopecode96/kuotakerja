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
    stepLabel: "01. Intake WA",
    label: "100 Kandidat Masuk",
    metric: "100 WA",
    conversion: "100%",
    detail:
      "Pelamar mengirim pesan berkode #SATPAM-BDG ke nomor WhatsApp agensi. Sistem memotong 1 kredit atomik per nomor unik dan membalas Magic Link pribadi.",
    samplePayload: 'INBOUND 6281298765432 → "Halo, saya ingin melamar #SATPAM-BDG"',
    badge: "Kredit -1 Atomik",
    icon: MessageSquare,
    barWidth: "100%",
    barColor: "bg-slate-700",
  },
  {
    id: "knockout",
    stepLabel: "02. Knockout",
    label: "Screening Syarat Mutlak",
    metric: "62 Lolos",
    conversion: "62%",
    detail:
      "38 pelamar yang tidak memiliki sertifikat Gada Pratama atau tinggi badan di bawah 168 cm langsung tersaring sopan sebelum menyentuh admin HR.",
    samplePayload: 'Gada Pratama = "YA" · Tinggi = 173 cm → PASSED',
    badge: "Filter Instan",
    icon: Filter,
    barWidth: "62%",
    barColor: "bg-amber-500",
  },
  {
    id: "verified",
    stepLabel: "03. AI Vision",
    label: "Validasi Dokumen Kredensial",
    metric: "48 Valid AI",
    conversion: "48%",
    detail:
      "KTP, SKCK aktif, dan Sertifikat Gada Pratama diverifikasi Gemini 2.5 Flash Vision: terbaca jelas, jenis cocok, dan masa berlaku aktif.",
    samplePayload: "KTP (NIK 3273...) + SKCK + Gada Pratama → VERIFIED",
    badge: "Gemini 2.5 Flash",
    icon: FileCheck2,
    barWidth: "48%",
    barColor: "bg-teal-500",
  },
  {
    id: "booked",
    stepLabel: "04. Booking",
    label: "Jadwal Interview Terkunci",
    metric: "34 Booking",
    conversion: "34%",
    detail:
      "Kandidat memilih sendiri slot 09:00–10:00 WIB. Database mengunci kuota agar tidak bentrok dan mengirim konfirmasi WhatsApp otomatis.",
    samplePayload: "Slot 09:00–10:00 WIB · INTERVIEW_SCHEDULED → WA Sent",
    badge: "Lock Anti-Bentrok",
    icon: CalendarCheck2,
    barWidth: "34%",
    barColor: "bg-emerald-500",
  },
  {
    id: "closing",
    stepLabel: "05. Closing",
    label: "Shortlist & Keputusan Klien",
    metric: "18 HIRED",
    conversion: "18%",
    detail:
      "Klien korporat meninjau kandidat terkurasi di client.kuotakerja.com dan mencatat keputusan HIRED dengan riwayat audit lengkap.",
    samplePayload: "client.kuotakerja.com/shortlist/... → SHORTLISTED → HIRED",
    badge: "Audit Penuh",
    icon: UserCheck,
    barWidth: "24%",
    barColor: "bg-emerald-400",
  },
] as const;

export function HeroFunnelPreview() {
  const [activeId, setActiveId] = useState<string>("verified");
  const activeStage = STAGES.find((s) => s.id === activeId) ?? STAGES[2];

  return (
    <div className="rounded-3xl border border-white/15 bg-slate-900/90 backdrop-blur-md p-5 sm:p-6 text-white shadow-2xl space-y-4">
      {/* Window Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-white/10">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-300">
            Pratinjau Alur Kerja · #SATPAM-BDG
          </p>
          <p className="text-sm font-bold text-white">
            Simulasi Funnel 100 Pelamar Masuk
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/20 border border-emerald-400/40 px-3 py-1 text-[11px] font-semibold text-emerald-200">
          <CheckCircle2 className="h-3.5 w-3.5" />
          Live Engine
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
                  ? "border-emerald-400/80 bg-emerald-950/80 ring-1 ring-emerald-400/40"
                  : "border-white/10 bg-white/5 hover:border-white/25 hover:bg-white/10"
              }`}
            >
              <div className="flex items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2 font-semibold text-white min-w-0">
                  <Icon className="h-4 w-4 text-emerald-300 shrink-0" />
                  <span className="truncate">{stage.label}</span>
                </div>
                <div className="flex items-center gap-2 shrink-0 tabular-nums">
                  <span className="font-mono font-bold text-emerald-200">
                    {stage.metric}
                  </span>
                  <span className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] font-semibold text-slate-200">
                    {stage.conversion}
                  </span>
                </div>
              </div>
              <div className="mt-2 h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${stage.barColor}`}
                  style={{ width: stage.barWidth }}
                />
              </div>
            </button>
          );
        })}
      </div>

      {/* Active Stage Telemetry */}
      <div className="rounded-2xl border border-emerald-400/30 bg-slate-950/90 p-4 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-bold text-emerald-300">
            {activeStage.stepLabel} — {activeStage.label}
          </span>
          <span className="rounded-full bg-emerald-500/20 border border-emerald-400/30 px-2.5 py-0.5 text-[10px] font-bold text-emerald-200">
            {activeStage.badge}
          </span>
        </div>
        <p className="text-xs text-slate-200 leading-relaxed">
          {activeStage.detail}
        </p>
        <p className="rounded-lg bg-white/5 border border-white/10 px-2.5 py-1.5 font-mono text-[11px] text-emerald-200 break-all">
          {activeStage.samplePayload}
        </p>
      </div>
    </div>
  );
}
