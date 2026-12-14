"use client";

import { useState } from "react";
import Image from "next/image";
import {
  CalendarCheck2,
  CheckCircle2,
  FileCheck2,
  MessageSquare,
  UserCheck,
} from "lucide-react";

const WORKFLOW_STEPS = [
  {
    step: "01",
    title: "Akuisisi WhatsApp Instan",
    subtitle: "Dari klik iklan lowongan langsung masuk funnel",
    desc: "Pelamar mengirim 1 pesan pembuka berkode proyek (#SATPAM-BDG) via wa.me. Webhook multi-tenant memotong 1 kredit secara atomik (tanpa double-charge) dan langsung membalas Magic Link unik ke WhatsApp pelamar.",
    image: "/images/landing/workflow-whatsapp.webp",
    imageAlt: "Kandidat memeriksa tautan pendaftaran WhatsApp di ponsel",
    telemetryTitle: "Webhook WhatsApp Multi-Tenant",
    telemetryLines: [
      "Route: phone_number_id → PT Mitra Karya Outsourcing",
      "Ledger: -1 Kredit (Idempotent screen:#SATPAM-BDG:62812...)",
      "Reply: https://jobs.kuotakerja.com/apply/...",
    ],
    icon: MessageSquare,
  },
  {
    step: "02",
    title: "Knockout & Verifikasi Dokumen AI",
    subtitle: "Hanya kandidat valid yang melaju ke jadwal wawancara",
    desc: "Pelamar menjawab pertanyaan syarat mutlak (sertifikat Gada Pratama, tinggi minimal, shift) lalu mengunggah foto KTP, SKCK, dan Sertifikat lewat drag-and-drop. AI Vision mengecek keterbacaan, jenis dokumen, dan masa berlaku.",
    image: "/images/landing/hero-operations.webp",
    imageAlt: "Tim HR meninjau dokumen kandidat yang sudah terverifikasi AI",
    telemetryTitle: "Gemini 2.5 Flash Document Check",
    telemetryLines: [
      "Knockout: Gada Pratama = YA · Tinggi = 173 cm → LOLOS",
      "KTP (NIK 3273121504960004) · SKCK Aktif · Sertifikat → VERIFIED",
      "Status pelamar otomatis siap memilih slot wawancara",
    ],
    icon: FileCheck2,
  },
  {
    step: "03",
    title: "Self-Service Interview Booking",
    subtitle: "Kunci slot jadwal WIB tanpa bolak-balik chat admin",
    desc: "Kandidat terverifikasi memilih slot wawancara yang tersedia (misal 09:00–10:00 WIB). Sistem mengunci slot secara transaksional agar tidak terjadi bentrok dan menjadwalkan pengingat WhatsApp H-24 jam & H-3 jam.",
    image: "/images/landing/workflow-whatsapp.webp",
    imageAlt: "Konfirmasi jadwal wawancara WIB langsung diterima kandidat di ponsel",
    telemetryTitle: "Slot Locking & Pengingat Otomatis",
    telemetryLines: [
      "Slot: Besok 09:00–10:00 WIB (Jl. Asia Afrika, Bandung)",
      "Status: INTERVIEW_SCHEDULED + Konfirmasi WA terkirim",
      "Cron H-24j & H-3j: Idempotent (anti kirim ganda)",
    ],
    icon: CalendarCheck2,
  },
  {
    step: "04",
    title: "Client Shortlist & Final Closing",
    subtitle: "Klien korporat meninjau & menyetujui penempatan langsung",
    desc: "Agensi mengkurasi kandidat ke shortlist klien (client.kuotakerja.com/shortlist/[token]). Klien melihat dokumen terverifikasi dan jadwal interview tanpa perlu login, lalu hasil closing HIRED tercatat lengkap di log audit.",
    image: "/images/landing/closing-briefing.webp",
    imageAlt: "Direktur HR dan manajer operasional menyepakati penempatan kandidat",
    telemetryTitle: "Portal Shortlist Klien & Audit Trail",
    telemetryLines: [
      "Shortlist: client.kuotakerja.com/shortlist/...",
      "Keputusan Akhir: SHORTLISTED → HIRED",
      "Kandidat cadangan masuk Warm Talent Pool untuk proyek berikutnya",
    ],
    icon: UserCheck,
  },
] as const;

export function WorkflowShowcase() {
  const [activeIndex, setActiveIndex] = useState(0);
  const current = WORKFLOW_STEPS[activeIndex] ?? WORKFLOW_STEPS[0];

  return (
    <div className="grid gap-8 lg:grid-cols-12 items-start">
      {/* Left: Step List */}
      <div className="lg:col-span-5 space-y-2.5">
        {WORKFLOW_STEPS.map((item, idx) => {
          const Icon = item.icon;
          const isActive = idx === activeIndex;
          return (
            <button
              key={item.step}
              type="button"
              onClick={() => setActiveIndex(idx)}
              className={`w-full min-h-[68px] rounded-2xl border p-4 text-left transition-all ${
                isActive
                  ? "border-emerald-600 bg-emerald-950 text-white shadow-md"
                  : "border-slate-200 bg-white text-slate-900 hover:border-emerald-300 hover:bg-emerald-50/30"
              }`}
            >
              <div className="flex items-start gap-3">
                <span
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-xs font-bold ${
                    isActive
                      ? "bg-emerald-500 text-slate-950"
                      : "bg-emerald-50 text-emerald-800 border border-emerald-200"
                  }`}
                >
                  <Icon className="h-4.5 w-4.5" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`font-mono text-[11px] font-bold ${
                        isActive ? "text-emerald-300" : "text-teal-700"
                      }`}
                    >
                      LANGKAH {item.step}
                    </span>
                  </div>
                  <p className="mt-0.5 text-sm sm:text-base font-bold leading-snug">
                    {item.title}
                  </p>
                  <p
                    className={`mt-1 text-xs leading-relaxed ${
                      isActive ? "text-slate-200" : "text-slate-600"
                    }`}
                  >
                    {item.subtitle}
                  </p>
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {/* Right: Editorial Image + Live Step Details */}
      <div className="lg:col-span-7 rounded-3xl border border-slate-200 bg-white overflow-hidden shadow-sm">
        <div className="relative aspect-[16/10] w-full bg-slate-900 overflow-hidden">
          <Image
            src={current.image}
            alt={current.imageAlt}
            fill
            sizes="(max-width: 1024px) 100vw, 60vw"
            className="object-cover transition-opacity duration-300"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/25 to-transparent" />
          <div className="absolute bottom-4 left-4 right-4 text-white space-y-1">
            <span className="inline-block rounded-full bg-emerald-500 px-3 py-0.5 text-[11px] font-bold text-slate-950">
              LANGKAH {current.step}
            </span>
            <h3 className="font-display text-xl sm:text-2xl font-bold">
              {current.title}
            </h3>
          </div>
        </div>

        <div className="p-6 space-y-4">
          <p className="text-sm sm:text-base text-slate-700 leading-relaxed">
            {current.desc}
          </p>

          <div className="rounded-2xl border border-slate-200 bg-[#faf8f5] p-4 space-y-2">
            <p className="text-xs font-bold uppercase tracking-wider text-teal-800">
              {current.telemetryTitle}
            </p>
            <ul className="space-y-1.5">
              {current.telemetryLines.map((line) => (
                <li
                  key={line}
                  className="flex items-start gap-2 text-xs font-mono text-slate-800"
                >
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-700 shrink-0 mt-0.5" />
                  <span className="break-all">{line}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
