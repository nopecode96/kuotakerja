import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import {
  ArrowRight,
  Building2,
  CalendarCheck2,
  CheckCircle2,
  FileCheck2,
  Filter,
  Loader2,
  MessageSquare,
  ShieldCheck,
  Sparkles,
  UserCheck,
  XCircle,
} from "lucide-react";
import { BrandLogo } from "@/components/BrandLogo";
import { getPortalUrls } from "@/lib/domains";
import { env } from "@/lib/env";
import { FaqAccordion } from "./_components/FaqAccordion";
import { HeroFunnelPreview } from "./_components/HeroFunnelPreview";
import { RoiCalculator } from "./_components/RoiCalculator";

async function LandingPageContent() {
  await connection();
  const urls = getPortalUrls();
  const mockEnabled = env.MOCK_WHATSAPP;
  const demoHref = mockEnabled ? `${urls.tenant}/dev/wa-simulator` : `${urls.tenant}/login`;

  return (
    <div className="min-h-screen bg-[#faf8f5] text-slate-900">
      {/* Sticky Navigation Bar */}
      <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3.5 sm:px-6">
          <Link href="/" aria-label="KuotaKerja Beranda">
            <BrandLogo size="md" suffix=".com" subtitle="Portal Rekrutmen B2B" />
          </Link>

          <nav
            aria-label="Navigasi Utama"
            className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600"
          >
            <a href="#cara-kerja" className="hover:text-emerald-700">
              Cara Kerja
            </a>
            <a href="#fitur" className="hover:text-emerald-700">
              Fitur Utama
            </a>
            <a href="#kalkulator" className="hover:text-emerald-700">
              Simulasi ROI
            </a>
            <a href="#harga" className="hover:text-emerald-700">
              Harga Kredit
            </a>
          </nav>

          <div className="flex items-center gap-2.5">
            <Link
              href={`${urls.tenant}/login`}
              className="inline-flex min-h-[40px] items-center justify-center rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs sm:text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              Masuk Tenant
            </Link>
            <Link
              href={demoHref}
              className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 sm:px-4 py-2 text-xs sm:text-sm font-semibold text-white shadow-xs hover:bg-emerald-700"
            >
              Coba Demo Gratis
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      </header>

      <main>
        {/* Hero Section */}
        <section className="mx-auto max-w-6xl px-4 pt-12 pb-16 sm:px-6 lg:pt-16 lg:pb-24">
          <div className="grid gap-10 lg:grid-cols-12 items-center">
            <div className="lg:col-span-6 space-y-6">
              <span className="inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-3.5 py-1.5 text-xs font-semibold text-emerald-800">
                <Sparkles className="h-3.5 w-3.5" />
                Platform Rekrutmen Otomatis Berbasis WhatsApp &amp; Verifikasi Kredit
              </span>

              <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight text-slate-900 leading-[1.12]">
                Rekrut Ribuan Kandidat Siap Kerja dalam Hitungan Jam, Bukan Minggu.
              </h1>

              <p className="text-base sm:text-lg text-slate-600 leading-relaxed">
                Otomatisasi <em>screening</em> syarat mutlak via WhatsApp, validasi dokumen (KTP, SKCK, Sertifikat), <em>booking</em> jadwal wawancara mandiri, hingga <em>shortlist</em> siap <em>closing</em> untuk klien—bayar hanya per kandidat terproses dengan sistem kuota transparan.
              </p>

              <div className="flex flex-col sm:flex-row gap-3 pt-1">
                <Link
                  href={`${urls.tenant}/login`}
                  className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-emerald-600 px-6 py-3 text-sm font-semibold text-white shadow-sm hover:bg-emerald-700"
                >
                  Mulai Gratis (100 Kredit)
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <Link
                  href={urls.client}
                  className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-6 py-3 text-sm font-semibold text-slate-800 hover:bg-slate-50"
                >
                  Lihat Portal Shortlist Klien
                </Link>
              </div>

              <div className="flex flex-wrap items-center gap-x-6 gap-y-2 pt-2 text-xs font-medium text-slate-600">
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                  1 Pelamar Unik / Proyek = 1 Kredit
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                  Tanpa Biaya Kursi Admin Bulanan
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                  Siap Multi-Cabang &amp; Klien
                </span>
              </div>
            </div>

            <div className="lg:col-span-6">
              <HeroFunnelPreview />
            </div>
          </div>
        </section>

        {/* Pain Points vs Solution */}
        <section id="fitur" className="border-y border-slate-200/80 bg-white py-16 sm:py-20">
          <div className="mx-auto max-w-6xl px-4 sm:px-6 space-y-10">
            <div className="max-w-2xl space-y-2">
              <span className="text-xs font-bold uppercase tracking-wider text-teal-700">
                Mengapa Agensi &amp; HR Beralih ke KuotaKerja
              </span>
              <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900">
                Akhiri Kekacauan Chat WhatsApp &amp; CV PDF Manual
              </h2>
            </div>

            <div className="grid gap-6 md:grid-cols-2">
              {/* Before */}
              <div className="rounded-3xl border border-rose-200/80 bg-rose-50/40 p-6 sm:p-7 space-y-4">
                <div className="inline-flex items-center gap-2 rounded-full bg-rose-100 px-3 py-1 text-xs font-bold text-rose-800">
                  <XCircle className="h-4 w-4" />
                  Sebelum KuotaKerja (Proses Manual)
                </div>
                <ul className="space-y-3 text-sm text-slate-700">
                  {[
                    "Admin HR kewalahan membalas ratusan chat WhatsApp pelamar satu per satu.",
                    "Pelamar tidak memenuhi syarat (tanpa Gada Pratama / SIM) tetap mengirim berkas.",
                    "Foto KTP buram atau SKCK kedaluwarsa baru ketahuan saat hari wawancara.",
                    "Kirim rekap kandidat ke klien lewat spreadsheet & folder ZIP yang berantakan.",
                  ].map((item) => (
                    <li key={item} className="flex items-start gap-2.5">
                      <XCircle className="h-4 w-4 text-rose-500 shrink-0 mt-0.5" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {/* After */}
              <div className="rounded-3xl border border-emerald-200 bg-emerald-50/50 p-6 sm:p-7 space-y-4">
                <div className="inline-flex items-center gap-2 rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-900">
                  <CheckCircle2 className="h-4 w-4" />
                  Dengan KuotaKerja (Otomatis End-to-End)
                </div>
                <ul className="space-y-3 text-sm text-slate-800 font-medium">
                  {[
                    "1 pesan WhatsApp berkode lowongan langsung membalas Magic Link pribadi.",
                    "Pertanyaan syarat mutlak (Knockout) otomatis menyaring pelamar non-kualifikasi.",
                    "Gemini 2.5 Flash AI memverifikasi keterbacaan, jenis, dan masa berlaku dokumen.",
                    "1 klik bagikan portal shortlist read-only ke klien korporat hingga closing HIRED.",
                  ].map((item) => (
                    <li key={item} className="flex items-start gap-2.5">
                      <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </section>

        {/* 4-Step End-to-End Workflow */}
        <section id="cara-kerja" className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-20 space-y-10">
          <div className="max-w-2xl space-y-2">
            <span className="text-xs font-bold uppercase tracking-wider text-teal-700">
              Alur Kerja 4 Langkah
            </span>
            <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900">
              Dari Pesan Pertama WhatsApp hingga Closing Klien
            </h2>
          </div>

          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {[
              {
                step: "01",
                title: "Akuisisi WhatsApp Instan",
                desc: "Pelamar klik link wa.me berkode unik (#SATPAM-BDG). Sistem memotong 1 kredit secara atomik dan mengirim Magic Link pribadi.",
                icon: MessageSquare,
              },
              {
                step: "02",
                title: "Knockout & Verifikasi Dokumen",
                desc: "Pelamar menjawab syarat mutlak (sertifikat/tinggi badan) dan unggah KTP, SKCK, serta Sertifikat untuk validasi AI Vision VERIFIED.",
                icon: FileCheck2,
              },
              {
                step: "03",
                title: "Self-Service Interview Booking",
                desc: "Kandidat terverifikasi langsung mengunci slot jadwal wawancara WIB yang tersedia, lengkap dengan konfirmasi dan pengingat WA otomatis.",
                icon: CalendarCheck2,
              },
              {
                step: "04",
                title: "Client Shortlist & Closing",
                desc: "Klien korporat meninjau shortlist kandidat di client.kuotakerja.com dan mencatat keputusan closing HIRED dengan audit lengkap.",
                icon: UserCheck,
              },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.step}
                  className="rounded-3xl border border-slate-200/90 bg-white p-6 shadow-2xs space-y-4"
                >
                  <div className="flex items-center justify-between">
                    <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700">
                      <Icon className="h-5 w-5" />
                    </span>
                    <span className="font-mono text-xs font-bold text-slate-400">
                      STEP {item.step}
                    </span>
                  </div>
                  <h3 className="text-base font-bold text-slate-900">
                    {item.title}
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                    {item.desc}
                  </p>
                </div>
              );
            })}
          </div>
        </section>

        {/* Interactive ROI Calculator */}
        <section id="kalkulator" className="border-y border-slate-200/80 bg-white py-16 sm:py-20">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <RoiCalculator />
          </div>
        </section>

        {/* Transparent Credit-Based Pricing */}
        <section id="harga" className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-20 space-y-10">
          <div className="text-center max-w-2xl mx-auto space-y-2">
            <span className="text-xs font-bold uppercase tracking-wider text-teal-700">
              Harga Transparan Berbasis Kuota Kredit
            </span>
            <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900">
              Bayar Hanya Saat Pelamar Unik Diproses
            </h2>
            <p className="text-sm text-slate-600">
              Tanpa biaya kursi admin per bulan. Kredit dipotong maksimal 1x per nomor WhatsApp unik per proyek.
            </p>
          </div>

          <div className="grid gap-6 lg:grid-cols-3">
            {[
              {
                name: "Starter",
                badge: "Cocok untuk Uji Coba Proyek",
                price: "Rp 1.250.000",
                unit: "500 Kredit Screening (Rp 2.500/pelamar)",
                features: [
                  "Masa aktif kredit 3 bulan (PAYG)",
                  "Unlimited proyek lowongan & slot WIB",
                  "Verifikasi dokumen Gemini AI Vision",
                  "Portal Shortlist Klien read-only",
                ],
                cta: "Mulai Paket Starter",
                href: `${urls.tenant}/billing/topup`,
                highlighted: false,
              },
              {
                name: "Growth Agency",
                badge: "Paling Populer · Agensi Aktif",
                price: "Rp 3.000.000",
                unit: "1.500 Kredit Screening (Rp 2.000/pelamar)",
                features: [
                  "Masa aktif kredit 12 bulan",
                  "Warm Talent Pool lintas proyek & re-invite WA",
                  "Pengingat interview otomatis H-24j & H-3j",
                  "Riwayat audit keputusan closing klien",
                ],
                cta: "Pilih Growth Agency",
                href: `${urls.tenant}/billing/topup`,
                highlighted: true,
              },
              {
                name: "Enterprise Outsourcing",
                badge: "Multi-Cabang & Volume Tinggi",
                price: "Custom",
                unit: "5.000+ Kredit / SLA Khusus",
                features: [
                  "Dedicated WhatsApp Business number routing",
                  "Custom domain & branding portal shortlist",
                  "Akses SaaS Admin & alokasi kredit cabang",
                  "Dukungan onboarding & integrasi HRIS",
                ],
                cta: "Masuk Portal Tenant",
                href: `${urls.tenant}/login`,
                highlighted: false,
              },
            ].map((tier) => (
              <div
                key={tier.name}
                className={`rounded-3xl border p-6 sm:p-7 flex flex-col justify-between gap-6 ${
                  tier.highlighted
                    ? "border-emerald-600 bg-white ring-2 ring-emerald-100 shadow-md"
                    : "border-slate-200/90 bg-white shadow-2xs"
                }`}
              >
                <div className="space-y-4">
                  <div className="space-y-1">
                    <span
                      className={`inline-block rounded-full px-3 py-0.5 text-[11px] font-bold ${
                        tier.highlighted
                          ? "bg-emerald-100 text-emerald-900"
                          : "bg-slate-100 text-slate-700"
                      }`}
                    >
                      {tier.badge}
                    </span>
                    <h3 className="text-xl font-bold text-slate-900 pt-1">
                      {tier.name}
                    </h3>
                  </div>

                  <div>
                    <p className="text-3xl font-extrabold text-slate-900">
                      {tier.price}
                    </p>
                    <p className="mt-1 text-xs font-medium text-teal-700">
                      {tier.unit}
                    </p>
                  </div>

                  <ul className="space-y-2.5 pt-2 border-t border-slate-100 text-sm text-slate-700">
                    {tier.features.map((f) => (
                      <li key={f} className="flex items-start gap-2">
                        <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
                        <span>{f}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <Link
                  href={tier.href}
                  className={`inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl px-5 py-3 text-sm font-semibold transition-colors ${
                    tier.highlighted
                      ? "bg-emerald-600 text-white hover:bg-emerald-700"
                      : "border border-slate-300 bg-[#faf8f5] text-slate-900 hover:bg-slate-100"
                  }`}
                >
                  {tier.cta}
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </div>
            ))}
          </div>
        </section>

        {/* FAQ */}
        <section className="mx-auto max-w-4xl px-4 pb-16 sm:px-6 space-y-6">
          <div className="text-center space-y-2">
            <span className="text-xs font-bold uppercase tracking-wider text-teal-700">
              Pertanyaan Umum
            </span>
            <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900">
              Siap untuk Kebutuhan Enterprise &amp; Outsourcing Skala Besar
            </h2>
          </div>

          <FaqAccordion />
        </section>

        {/* Final CTA Banner */}
        <section className="mx-auto max-w-6xl px-4 pb-16 sm:px-6">
          <div className="rounded-3xl bg-gradient-to-br from-emerald-700 via-emerald-800 to-teal-900 p-8 sm:p-12 text-white shadow-lg flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
            <div className="space-y-2 max-w-2xl">
              <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
                Siap Mengotomatiskan Rekrutmen Massal Agensi Anda?
              </h2>
              <p className="text-sm sm:text-base text-emerald-100">
                Uji alur WhatsApp hingga Closing hari ini dengan 100 kredit awal untuk proyek pertama Anda.
              </p>
            </div>
            <div className="flex flex-col sm:flex-row gap-3 shrink-0">
              <Link
                href={`${urls.tenant}/login`}
                className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-white px-6 py-3 text-sm font-bold text-emerald-900 hover:bg-emerald-50"
              >
                Masuk Workspace Tenant
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                href={urls.jobs}
                className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-emerald-400/50 bg-emerald-900/40 px-6 py-3 text-sm font-semibold text-white hover:bg-emerald-900/70"
              >
                Portal Pelamar
              </Link>
            </div>
          </div>
        </section>
      </main>

      {/* Footer + Portal Switcher */}
      <footer className="border-t border-slate-200 bg-white py-10 px-4 sm:px-6">
        <div className="mx-auto max-w-6xl flex flex-col gap-8 md:flex-row md:items-start md:justify-between">
          <div className="space-y-2 max-w-xs">
            <BrandLogo size="sm" suffix=".com" subtitle="Rekrutmen Massal Berbasis Kuota" />
            <p className="text-xs text-slate-500 leading-relaxed">
              Platform SaaS B2B untuk otomatisasi screening WhatsApp, verifikasi dokumen AI Vision, dan penjadwalan wawancara agensi outsourcing Indonesia.
            </p>
          </div>

          <div className="space-y-2.5">
            <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Portal Ekosistem KuotaKerja
            </p>
            <div className="flex flex-wrap gap-2">
              {[
                { label: "Beranda (Apex)", href: urls.apex, icon: Building2 },
                { label: "Tenant Workspace", href: urls.tenant, icon: Filter },
                { label: "Portal Pelamar (Jobs)", href: urls.jobs, icon: MessageSquare },
                { label: "Portal Shortlist Klien", href: urls.client, icon: ShieldCheck },
                { label: "SaaS Admin", href: urls.admin, icon: Sparkles },
              ].map((p) => {
                const Icon = p.icon;
                return (
                  <Link
                    key={p.label}
                    href={p.href}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-[#faf8f5] px-3 py-1.5 text-xs font-semibold text-slate-700 hover:border-emerald-300 hover:text-emerald-800"
                  >
                    <Icon className="h-3.5 w-3.5 text-emerald-700" />
                    {p.label}
                  </Link>
                );
              })}
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}

export default function MarketingHomePage() {
  return (
    <Suspense
      fallback={
        <main className="min-h-screen bg-[#faf8f5] flex items-center justify-center p-6">
          <Loader2 className="h-5 w-5 animate-spin text-emerald-600" />
        </main>
      }
    >
      <LandingPageContent />
    </Suspense>
  );
}
