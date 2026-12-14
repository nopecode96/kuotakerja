import { Suspense } from "react";
import { headers } from "next/headers";
import Image from "next/image";
import Link from "next/link";
import { connection } from "next/server";
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  Filter,
  Loader2,
  Lock,
  MessageSquare,
  ShieldCheck,
  Sparkles,
  XCircle,
} from "lucide-react";
import { BrandLogo } from "@/components/BrandLogo";
import { getPortalUrls } from "@/lib/domains";
import { env } from "@/lib/env";
import { LANDING_FAQS } from "./_components/faq-data";
import { FaqAccordion } from "./_components/FaqAccordion";
import { HeroFunnelPreview } from "./_components/HeroFunnelPreview";
import { LandingNav } from "./_components/LandingNav";
import { RoiCalculator } from "./_components/RoiCalculator";
import { WorkflowShowcase } from "./_components/WorkflowShowcase";

const COMPARISON_ROWS = [
  {
    dimension: "Akuisisi & Intake Pelamar",
    manual: "Admin membalas ratusan chat WhatsApp satu per satu lalu menyalin data ke Excel.",
    kuotakerja:
      "1 pesan berkode lowongan (#SATPAM-BDG) langsung dibalas Magic Link pribadi; 1 pelamar unik = 1 kredit.",
  },
  {
    dimension: "Screening Syarat Mutlak",
    manual: "Kandidat tanpa sertifikat atau tinggi badan kurang tetap dipanggil wawancara.",
    kuotakerja:
      "Pertanyaan Knockout menyaring otomatis di langkah pertama dan memberi penolakan sopan seketika.",
  },
  {
    dimension: "Verifikasi KTP, SKCK & Sertifikat",
    manual: "Foto buram atau masa berlaku SKCK kedaluwarsa baru ketahuan saat hari interview.",
    kuotakerja:
      "Upload drag-and-drop diverifikasi Gemini 2.5 Flash Vision: keterbacaan, jenis dokumen, dan expiry date.",
  },
  {
    dimension: "Penjadwalan & Shortlist Klien",
    manual: "Kirim folder ZIP / spreadsheet ke klien; jadwal wawancara sering bentrok di chat.",
    kuotakerja:
      "Kandidat memilih sendiri slot WIB anti-bentrok; klien meninjau shortlist read-only hingga closing HIRED.",
  },
] as const;

function buildStructuredData() {
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Organization",
        "@id": "https://kuotakerja.com/#organization",
        name: "KuotaKerja",
        url: "https://kuotakerja.com",
        logo: "https://kuotakerja.com/icon.svg",
        email: "ops@kuotakerja.com",
        description:
          "Platform SaaS B2B untuk otomatisasi rekrutmen massal via WhatsApp, verifikasi dokumen AI Vision, dan penjadwalan wawancara bagi agensi outsourcing dan HR di Indonesia.",
        areaServed: {
          "@type": "Country",
          name: "Indonesia",
        },
      },
      {
        "@type": "SoftwareApplication",
        "@id": "https://kuotakerja.com/#software",
        name: "KuotaKerja",
        applicationCategory: "BusinessApplication",
        operatingSystem: "Web",
        url: "https://kuotakerja.com",
        inLanguage: "id-ID",
        publisher: {
          "@id": "https://kuotakerja.com/#organization",
        },
        description:
          "Software rekrutmen massal otomatis berbasis WhatsApp Cloud API, knockout screening, verifikasi dokumen KTP/SKCK/Sertifikat menggunakan Gemini AI Vision, self-service interview booking WIB, dan portal shortlist klien.",
        offers: [
          {
            "@type": "Offer",
            name: "Starter (500 Kredit PAYG)",
            price: "1250000",
            priceCurrency: "IDR",
            description: "500 kredit screening pelamar unik (masa aktif 3 bulan).",
          },
          {
            "@type": "Offer",
            name: "Growth Agency (1.500 Kredit)",
            price: "3000000",
            priceCurrency: "IDR",
            description: "1.500 kredit screening pelamar unik (masa aktif 12 bulan).",
          },
        ],
      },
      {
        "@type": "FAQPage",
        "@id": "https://kuotakerja.com/#faq",
        mainEntity: LANDING_FAQS.map((item) => ({
          "@type": "Question",
          name: item.q,
          acceptedAnswer: {
            "@type": "Answer",
            text: item.a,
          },
        })),
      },
    ],
  };
}

async function LandingPageContent() {
  await connection();
  const urls = getPortalUrls(await headers());
  const mockEnabled = env.MOCK_WHATSAPP;
  const tenantLoginHref = `${urls.tenant}/login`;
  const demoHref = mockEnabled
    ? `${urls.tenant}/dev/wa-simulator`
    : tenantLoginHref;
  const structuredData = buildStructuredData();

  return (
    <div className="min-h-screen bg-[#faf8f5] text-slate-900 overflow-x-clip">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }}
      />

      <LandingNav tenantLoginHref={tenantLoginHref} demoHref={demoHref} />

      <main>
        {/* 1. HERO SHOWCASE WITH REAL PHOTOGRAPHY BACKDROP & INTERACTIVE FUNNEL */}
        <section className="relative isolate overflow-hidden bg-slate-950 text-white">
          <Image
            src="/images/landing/hero-operations.webp"
            alt="Tim HR dan operasional rekrutmen memantau kandidat di ruang kerja modern"
            fill
            priority
            sizes="100vw"
            className="object-cover object-center opacity-35"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-br from-slate-950/95 via-slate-950/85 to-emerald-950/80"
          />

          <div className="relative mx-auto w-full max-w-7xl px-4 py-14 sm:px-6 sm:py-20 lg:px-8 lg:py-24">
            <div className="grid gap-10 lg:grid-cols-12 lg:items-center">
              <div className="lg:col-span-6 space-y-6 kk-enter">
                <span className="inline-flex items-center gap-2 rounded-full border border-emerald-400/35 bg-emerald-500/15 px-3.5 py-1.5 text-xs font-semibold text-emerald-200">
                  <Sparkles className="h-3.5 w-3.5 text-amber-300 shrink-0" />
                  Platform Rekrutmen Otomatis Berbasis WhatsApp &amp; Verifikasi Kredit
                </span>

                <h1 className="font-display text-3xl sm:text-5xl font-extrabold tracking-tight text-white leading-[1.1]">
                  Rekrut Ribuan Kandidat Siap Kerja dalam Hitungan Jam, Bukan Minggu.
                </h1>

                <p className="text-base sm:text-lg text-slate-200 leading-relaxed">
                  Otomatisasi <em>screening</em> syarat mutlak via WhatsApp, validasi dokumen (KTP, SKCK, Sertifikat), <em>booking</em> jadwal wawancara mandiri, hingga <em>shortlist</em> siap <em>closing</em> untuk klien—bayar hanya per kandidat terproses dengan sistem kuota transparan.
                </p>

                <div className="flex flex-col sm:flex-row gap-3 pt-1">
                  <Link
                    href={tenantLoginHref}
                    className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-emerald-500 px-6 py-3 text-sm font-bold text-slate-950 shadow-sm transition-colors hover:bg-emerald-400"
                  >
                    Mulai Gratis (100 Kredit)
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link
                    href={urls.client}
                    className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-white/25 bg-white/10 px-6 py-3 text-sm font-semibold text-white backdrop-blur transition-colors hover:bg-white/20"
                  >
                    Lihat Portal Shortlist Klien
                  </Link>
                </div>

                <dl className="grid grid-cols-3 gap-3 pt-4 border-t border-white/15 text-xs">
                  <div>
                    <dt className="text-slate-300">Model Kuota</dt>
                    <dd className="mt-0.5 font-bold text-white tabular-nums">
                      1 Pelamar = 1 Kredit
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-300">Biaya Seat HR</dt>
                    <dd className="mt-0.5 font-bold text-emerald-300 tabular-nums">
                      Rp 0 / bulan
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-300">Audit &amp; Slot</dt>
                    <dd className="mt-0.5 font-bold text-white">
                      Atomik &amp; Anti-Bentrok
                    </dd>
                  </div>
                </dl>
              </div>

              <div className="lg:col-span-6 kk-enter-delay-1">
                <HeroFunnelPreview />
              </div>
            </div>
          </div>
        </section>

        {/* 2. GEO / AEO DEFINITION + E-E-A-T TRANSPARENCY STRIP (ASYMMETRIC SPLIT) */}
        <section
          id="definisi"
          className="mx-auto w-full max-w-7xl px-4 py-14 sm:px-6 sm:py-18 lg:px-8"
        >
          <div className="grid gap-8 lg:grid-cols-12 items-start">
            <article className="lg:col-span-7 space-y-4">
              <span className="text-xs font-bold uppercase tracking-wider text-teal-800">
                Definisi &amp; Arsitektur Platform
              </span>
              <h2 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900">
                Apa Itu KuotaKerja dan Siapa yang Paling Terbantu?
              </h2>
              <p className="text-sm sm:text-base text-slate-700 leading-relaxed">
                <strong>KuotaKerja</strong> adalah platform otomasi rekrutmen massal B2B (<em>high-volume recruitment automation</em>) yang menggabungkan alur pesan WhatsApp dengan formulir web <em>Magic Link</em> tanpa login, validasi dokumen berbasis AI Vision, dan penjadwalan wawancara mandiri.
              </p>
              <p className="text-sm sm:text-base text-slate-700 leading-relaxed">
                Platform ini dirancang khusus bagi <strong>agensi rekrutmen</strong>, <strong>penyedia tenaga kerja alih daya (<em>outsourcing</em>)</strong> untuk posisi operasional (seperti Satpam bersertifikat Gada Pratama, kurir/driver, operator pabrik, dan staf ritel), serta <strong>tim HR perusahaan</strong> yang menangani ratusan hingga ribuan pelamar per kampanye.
              </p>
            </article>

            {/* Concrete E-E-A-T Facts Ledger */}
            <aside className="lg:col-span-5 rounded-3xl border border-slate-200 bg-white p-6 shadow-2xs space-y-4">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-emerald-800">
                <Lock className="h-4 w-4" />
                <span>Fakta Teknis &amp; Transparansi Sistem</span>
              </div>
              <dl className="divide-y divide-slate-100 text-xs sm:text-sm">
                <div className="py-2.5 first:pt-0 flex items-start justify-between gap-4">
                  <dt className="text-slate-600">Pemotongan Kredit</dt>
                  <dd className="font-semibold text-slate-900 text-right">
                    Transaksi atomik + idempotency key (anti-double charge)
                  </dd>
                </div>
                <div className="py-2.5 flex items-start justify-between gap-4">
                  <dt className="text-slate-600">Keamanan Kredensial</dt>
                  <dd className="font-semibold text-slate-900 text-right">
                    Enkripsi token AES-256-GCM &amp; sesi HMAC-SHA256
                  </dd>
                </div>
                <div className="py-2.5 flex items-start justify-between gap-4">
                  <dt className="text-slate-600">Validasi Dokumen</dt>
                  <dd className="font-semibold text-slate-900 text-right">
                    Gemini 2.5 Flash JSON Schema + cek masa berlaku WIB
                  </dd>
                </div>
                <div className="py-2.5 last:pb-0 flex items-start justify-between gap-4">
                  <dt className="text-slate-600">Akses Klien Korporat</dt>
                  <dd className="font-semibold text-slate-900 text-right">
                    Portal read-only terpisah di client.kuotakerja.com
                  </dd>
                </div>
              </dl>
            </aside>
          </div>
        </section>

        {/* 3. PAIN POINTS VS SOLUTION (CRISP TYPOGRAPHIC COMPARISON TABLE) */}
        <section
          id="fitur"
          className="border-y border-slate-200/80 bg-white py-16 sm:py-20"
        >
          <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8 space-y-8">
            <div className="max-w-2xl space-y-2">
              <span className="text-xs font-bold uppercase tracking-wider text-teal-800">
                Perbandingan Operasional Nyata
              </span>
              <h2 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900">
                Hentikan Kebocoran Waktu di Chat WhatsApp &amp; Berkas Manual
              </h2>
            </div>

            {/* Desktop Table */}
            <div className="hidden md:block overflow-hidden rounded-3xl border border-slate-200">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-[#faf8f5]">
                    <th className="w-1/4 px-6 py-4 text-xs font-bold uppercase tracking-wider text-slate-600">
                      Tahap Proses
                    </th>
                    <th className="w-[37.5%] px-6 py-4 text-xs font-bold uppercase tracking-wider text-rose-800 bg-rose-50/70">
                      Cara Manual (Chat &amp; Spreadsheet)
                    </th>
                    <th className="w-[37.5%] px-6 py-4 text-xs font-bold uppercase tracking-wider text-emerald-900 bg-emerald-50/80">
                      Alur Otomatis KuotaKerja
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 bg-white">
                  {COMPARISON_ROWS.map((row) => (
                    <tr key={row.dimension}>
                      <td className="px-6 py-5 font-bold text-slate-900 align-top">
                        {row.dimension}
                      </td>
                      <td className="px-6 py-5 text-slate-700 bg-rose-50/20 align-top">
                        <div className="flex items-start gap-2.5">
                          <XCircle className="h-4.5 w-4.5 text-rose-600 shrink-0 mt-0.5" />
                          <span>{row.manual}</span>
                        </div>
                      </td>
                      <td className="px-6 py-5 text-slate-900 font-medium bg-emerald-50/30 align-top">
                        <div className="flex items-start gap-2.5">
                          <CheckCircle2 className="h-4.5 w-4.5 text-emerald-700 shrink-0 mt-0.5" />
                          <span>{row.kuotakerja}</span>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile Stacked Comparison */}
            <div className="grid gap-4 md:hidden">
              {COMPARISON_ROWS.map((row) => (
                <div
                  key={row.dimension}
                  className="rounded-2xl border border-slate-200 bg-[#faf8f5] p-4 space-y-3"
                >
                  <h3 className="text-sm font-bold text-slate-900">
                    {row.dimension}
                  </h3>
                  <div className="rounded-xl border border-rose-200 bg-rose-50/70 p-3 text-xs text-slate-800 flex items-start gap-2">
                    <XCircle className="h-4 w-4 text-rose-600 shrink-0 mt-0.5" />
                    <span>{row.manual}</span>
                  </div>
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs font-medium text-slate-900 flex items-start gap-2">
                    <CheckCircle2 className="h-4 w-4 text-emerald-700 shrink-0 mt-0.5" />
                    <span>{row.kuotakerja}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* 4. INTERACTIVE 4-STEP END-TO-END WORKFLOW SHOWCASE */}
        <section
          id="cara-kerja"
          className="mx-auto w-full max-w-7xl px-4 py-16 sm:px-6 sm:py-20 lg:px-8 space-y-10"
        >
          <div className="max-w-2xl space-y-2">
            <span className="text-xs font-bold uppercase tracking-wider text-teal-800">
              Alur End-to-End Teruji
            </span>
            <h2 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900">
              4 Tahap Otomatis dari Pesan WhatsApp hingga Closing Klien
            </h2>
            <p className="text-sm sm:text-base text-slate-600">
              Klik setiap langkah untuk melihat bagaimana kandidat diproses dari intake awal hingga penempatan akhir.
            </p>
          </div>

          <WorkflowShowcase />
        </section>

        {/* 5. INTERACTIVE ROI / QUOTA CALCULATOR */}
        <section
          id="kalkulator"
          className="border-y border-slate-200/80 bg-white py-16 sm:py-20"
        >
          <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8">
            <RoiCalculator />
          </div>
        </section>

        {/* 6. TRANSPARENT CREDIT-BASED PRICING TIERS */}
        <section
          id="harga"
          className="mx-auto w-full max-w-7xl px-4 py-16 sm:px-6 sm:py-20 lg:px-8 space-y-10"
        >
          <div className="text-center max-w-2xl mx-auto space-y-2">
            <span className="text-xs font-bold uppercase tracking-wider text-teal-800">
              Harga Kredit Transparan
            </span>
            <h2 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900">
              Bayar Sesuai Kuota Pelamar Terproses
            </h2>
            <p className="text-sm sm:text-base text-slate-600">
              Tidak ada biaya per kursi admin HR. Setiap kredit hanya dipotong 1x saat pelamar unik mendaftar pada suatu proyek.
            </p>
          </div>

          <div className="grid gap-6 lg:grid-cols-3 lg:items-stretch">
            {/* Starter */}
            <div className="rounded-3xl border border-slate-200 bg-white p-6 sm:p-7 flex flex-col justify-between gap-6 shadow-2xs">
              <div className="space-y-4">
                <div>
                  <span className="inline-block rounded-full bg-slate-100 px-3 py-0.5 text-[11px] font-bold text-slate-700">
                    Uji Coba &amp; Proyek Perdana
                  </span>
                  <h3 className="mt-2 font-display text-xl font-bold text-slate-900">
                    Starter (PAYG)
                  </h3>
                </div>
                <div>
                  <p className="text-3xl font-extrabold text-slate-900 tabular-nums">
                    Rp 1.250.000
                  </p>
                  <p className="mt-1 text-xs font-semibold text-teal-800 tabular-nums">
                    500 Kredit Screening · Rp 2.500 / pelamar
                  </p>
                </div>
                <ul className="space-y-2.5 pt-3 border-t border-slate-100 text-sm text-slate-700">
                  {[
                    "Masa aktif kredit 3 bulan",
                    "Unlimited proyek & slot jadwal WIB",
                    "Verifikasi dokumen Gemini AI Vision",
                    "Portal Shortlist Klien read-only",
                  ].map((f) => (
                    <li key={f} className="flex items-start gap-2">
                      <CheckCircle2 className="h-4 w-4 text-emerald-700 shrink-0 mt-0.5" />
                      <span>{f}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <Link
                href={`${urls.tenant}/billing/topup`}
                className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-slate-300 bg-[#faf8f5] px-5 py-3 text-sm font-semibold text-slate-900 transition-colors hover:bg-slate-100"
              >
                Pilih Paket Starter
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>

            {/* Growth Agency (Highlighted) */}
            <div className="rounded-3xl border-2 border-emerald-700 bg-emerald-950 p-6 sm:p-8 text-white flex flex-col justify-between gap-6 shadow-xl">
              <div className="space-y-4">
                <div>
                  <span className="inline-block rounded-full bg-emerald-400 px-3 py-0.5 text-[11px] font-extrabold text-slate-950">
                    Paling Populer · Agensi Aktif
                  </span>
                  <h3 className="mt-2 font-display text-2xl font-bold text-white">
                    Growth Agency
                  </h3>
                </div>
                <div>
                  <p className="text-3xl sm:text-4xl font-extrabold text-white tabular-nums">
                    Rp 3.000.000
                  </p>
                  <p className="mt-1 text-xs font-semibold text-emerald-300 tabular-nums">
                    1.500 Kredit Screening · Rp 2.000 / pelamar
                  </p>
                </div>
                <ul className="space-y-2.5 pt-3 border-t border-white/15 text-sm text-slate-100">
                  {[
                    "Masa aktif kredit 12 bulan penuh",
                    "Warm Talent Pool lintas proyek & re-invite WA",
                    "Pengingat interview otomatis H-24j & H-3j",
                    "Riwayat audit keputusan closing HIRED klien",
                  ].map((f) => (
                    <li key={f} className="flex items-start gap-2">
                      <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" />
                      <span>{f}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <Link
                href={`${urls.tenant}/billing/topup`}
                className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-emerald-500 px-5 py-3 text-sm font-bold text-slate-950 transition-colors hover:bg-emerald-400"
              >
                Pilih Growth Agency
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>

            {/* Enterprise Outsourcing */}
            <div className="rounded-3xl border border-slate-200 bg-white p-6 sm:p-7 flex flex-col justify-between gap-6 shadow-2xs">
              <div className="space-y-4">
                <div>
                  <span className="inline-block rounded-full bg-teal-50 border border-teal-200 px-3 py-0.5 text-[11px] font-bold text-teal-900">
                    Multi-Cabang &amp; Volume Tinggi
                  </span>
                  <h3 className="mt-2 font-display text-xl font-bold text-slate-900">
                    Enterprise Outsourcing
                  </h3>
                </div>
                <div>
                  <p className="text-3xl font-extrabold text-slate-900">
                    Custom
                  </p>
                  <p className="mt-1 text-xs font-semibold text-teal-800 tabular-nums">
                    5.000+ Kredit · Routing Multi-Nomor WA
                  </p>
                </div>
                <ul className="space-y-2.5 pt-3 border-t border-slate-100 text-sm text-slate-700">
                  {[
                    "Dedicated WhatsApp Cloud API routing",
                    "Multi-cabang dengan SaaS Admin Console",
                    "Alokasi kredit terpusat & audit ledger",
                    "Dukungan onboarding proyek massal",
                  ].map((f) => (
                    <li key={f} className="flex items-start gap-2">
                      <CheckCircle2 className="h-4 w-4 text-emerald-700 shrink-0 mt-0.5" />
                      <span>{f}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <Link
                href={tenantLoginHref}
                className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-slate-300 bg-[#faf8f5] px-5 py-3 text-sm font-semibold text-slate-900 transition-colors hover:bg-slate-100"
              >
                Masuk Workspace Tenant
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </div>
        </section>

        {/* 7. FAQ SECTION (SYNCED WITH JSON-LD) */}
        <section id="faq" className="mx-auto w-full max-w-5xl px-4 pb-16 sm:px-6 lg:px-8 space-y-6">
          <div className="text-center space-y-2">
            <span className="text-xs font-bold uppercase tracking-wider text-teal-800">
              Pertanyaan Umum (FAQ)
            </span>
            <h2 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900">
              Jawaban Jelas Mengenai Integrasi, Keamanan &amp; Kredit
            </h2>
          </div>

          <FaqAccordion />
        </section>

        {/* 8. DARK CONTRAST CLOSING CALLOUT WITH PHOTO BACKDROP */}
        <section className="mx-auto w-full max-w-7xl px-4 pb-16 sm:px-6 lg:px-8">
          <div className="relative isolate overflow-hidden rounded-3xl bg-slate-950 text-white shadow-xl">
            <Image
              src="/images/landing/closing-briefing.webp"
              alt="Pimpinan HR dan operasional menyepakati penempatan kandidat terverifikasi"
              fill
              sizes="(max-width: 1280px) 100vw, 1152px"
              className="object-cover object-center opacity-30"
            />
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-gradient-to-r from-slate-950/95 via-emerald-950/90 to-slate-950/75"
            />
            <div className="relative p-8 sm:p-12 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
              <div className="space-y-2.5 max-w-2xl">
                <span className="inline-block rounded-full bg-emerald-500/20 border border-emerald-400/40 px-3 py-1 text-xs font-semibold text-emerald-200">
                  Siap Dijalankan Hari Ini
                </span>
                <h2 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight">
                  Siap Memangkas Waktu Screening Hingga 80% pada Proyek Berikutnya?
                </h2>
                <p className="text-sm sm:text-base text-slate-200 leading-relaxed">
                  Buat kode kampanye pertama Anda, uji alur pesan WhatsApp hingga verifikasi dokumen AI Vision, dan bagikan portal shortlist ke klien dalam hitungan menit.
                </p>
              </div>
              <div className="flex flex-col sm:flex-row gap-3 shrink-0">
                <Link
                  href={tenantLoginHref}
                  className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-emerald-500 px-6 py-3 text-sm font-bold text-slate-950 transition-colors hover:bg-emerald-400"
                >
                  Masuk Workspace Tenant
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <Link
                  href={urls.jobs}
                  className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-white/25 bg-white/10 px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-white/20"
                >
                  Portal Pelamar
                </Link>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* 9. E-E-A-T FOOTER + PORTAL SWITCHER */}
      <footer className="border-t border-slate-200 bg-white py-12 px-4 sm:px-6 lg:px-8">
        <div className="mx-auto w-full max-w-7xl grid gap-8 md:grid-cols-12 items-start">
          <div className="md:col-span-5 space-y-3">
            <BrandLogo size="sm" suffix=".com" subtitle="Otomatisasi Rekrutmen B2B" />
            <p className="text-sm text-slate-600 leading-relaxed max-w-md">
              KuotaKerja adalah platform perangkat lunak B2B untuk otomatisasi screening pelamar via WhatsApp, verifikasi dokumen AI Vision, dan penjadwalan wawancara bagi agensi outsourcing dan HR Indonesia.
            </p>
            <div className="text-sm text-slate-600 space-y-1">
              <p>
                Kontak Operasional:{" "}
                <a
                  href="mailto:ops@kuotakerja.com"
                  className="font-semibold text-emerald-800 hover:underline"
                >
                  ops@kuotakerja.com
                </a>
              </p>
              <p>Arsitektur: Multi-Tenant PostgreSQL · Cloudflare Flexible SSL Ready</p>
            </div>
          </div>

          <div className="md:col-span-7 space-y-3">
            <p className="text-xs font-bold uppercase tracking-wider text-slate-600">
              Portal Ekosistem KuotaKerja
            </p>
            <div className="flex flex-wrap gap-2">
              {[
                { label: "Beranda (Apex)", href: urls.apex, icon: Building2 },
                { label: "Tenant Workspace", href: urls.tenant, icon: Filter },
                {
                  label: "Portal Pelamar (Jobs)",
                  href: urls.jobs,
                  icon: MessageSquare,
                },
                {
                  label: "Portal Shortlist Klien",
                  href: urls.client,
                  icon: ShieldCheck,
                },
                { label: "SaaS Admin", href: urls.admin, icon: Sparkles },
              ].map((p) => {
                const Icon = p.icon;
                return (
                  <Link
                    key={p.label}
                    href={p.href}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-200 bg-[#faf8f5] px-3.5 py-2 text-xs font-semibold text-slate-800 transition-colors hover:border-emerald-400 hover:text-emerald-900"
                  >
                    <Icon className="h-3.5 w-3.5 text-emerald-700 shrink-0" />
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
