import { Suspense } from "react";
import { headers } from "next/headers";
import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import {
  CalendarCheck2,
  CheckCircle2,
  Loader2,
  MessageSquare,
  ScanEye,
  ShieldCheck,
} from "lucide-react";
import { BrandLogo } from "@/components/BrandLogo";
import { getAuthenticatedTenant } from "@/lib/auth";
import { classifySubdomain, extractRequestHost } from "@/lib/domains";
import { env } from "@/lib/env";
import { LoginForm } from "./_components/LoginForm";

async function LoginContent({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  await connection();
  const tenant = await getAuthenticatedTenant();
  const params = await searchParams;
  const { hostname } = extractRequestHost(await headers());
  const role = classifySubdomain(hostname);
  const defaultDestination = role === "tenant" ? "/" : "/overview";
  const nextPath = params.next || defaultDestination;

  if (tenant) {
    redirect(nextPath.startsWith("/") ? nextPath : defaultDestination);
  }

  let mockEnabled = false;
  try {
    mockEnabled = env.MOCK_WHATSAPP;
  } catch {
    mockEnabled = false;
  }

  return (
    <main className="min-h-screen bg-[#faf8f5] text-slate-900 flex flex-col justify-center py-10 px-4 sm:px-6 lg:px-8">
      <div className="mx-auto w-full max-w-6xl grid gap-10 lg:grid-cols-12 items-center">
        {/* Left: Business Front Value Proposition */}
        <section className="lg:col-span-7 space-y-6">
          <BrandLogo size="lg" subtitle="Platform Rekrutmen Massal B2B" />

          <div className="space-y-3">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-800">
              <ShieldCheck className="h-3.5 w-3.5" />
              Otomatisasi Screening WhatsApp + Gemini AI Vision
            </span>
            <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-slate-900 leading-tight">
              Saring ribuan pelamar operasional dalam hitungan menit, bukan minggu.
            </h1>
            <p className="text-sm sm:text-base text-slate-600 leading-relaxed max-w-xl">
              Dirancang khusus untuk agensi outsourcing Indonesia. Pelamar cukup kirim 1 pesan WhatsApp, lalu AI memvalidasi syarat mutlak, memeriksa keaslian KTP/SKCK/Sertifikat, dan mengunci jadwal wawancara otomatis.
            </p>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-2xs space-y-1.5">
              <MessageSquare className="h-5 w-5 text-emerald-700" />
              <p className="text-sm font-bold text-slate-900">1. WA Magic Link</p>
              <p className="text-sm text-slate-600 leading-relaxed">
                1 pelamar unik per proyek = 1 kredit atomik. Tanpa perlu install aplikasi.
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-2xs space-y-1.5">
              <ScanEye className="h-5 w-5 text-teal-700" />
              <p className="text-sm font-bold text-slate-900">2. AI Vision OCR</p>
              <p className="text-sm text-slate-600 leading-relaxed">
                Cek keterbacaan &amp; masa berlaku e-KTP, SIM, SKCK, hingga Gada Pratama.
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-2xs space-y-1.5">
              <CalendarCheck2 className="h-5 w-5 text-amber-600" />
              <p className="text-sm font-bold text-slate-900">3. Shortlist &amp; Closing</p>
              <p className="text-sm text-slate-600 leading-relaxed">
                Kunci slot wawancara WIB dan bagikan tautan shortlist read-only ke klien.
              </p>
            </div>
          </div>

          {mockEnabled && (
            <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
              <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold">
                <CheckCircle2 className="h-4 w-4" />
                Mode Dev Lokal Aktif:
              </span>
              <Link
                href="/dev/wa-simulator"
                className="font-semibold text-teal-700 underline underline-offset-2 hover:text-teal-900"
              >
                Buka Simulator WhatsApp (/dev/wa-simulator)
              </Link>
            </div>
          )}
        </section>

        {/* Right: Tenant Login Card */}
        <section className="lg:col-span-5">
          <div className="rounded-2xl border border-slate-200/90 bg-white p-6 sm:p-8 shadow-sm space-y-5">
            <div>
              <h2 className="text-xl font-bold text-slate-900">
                Masuk Portal Agensi
              </h2>
              <p className="mt-1 text-sm text-slate-600">
                Masuk untuk mengelola lowongan, pipeline kandidat, kredit PAYG, dan shortlist klien.
              </p>
            </div>

            <LoginForm redirectTo={nextPath} />

            <div className="rounded-xl bg-[#faf8f5] border border-slate-200/80 p-3.5 text-xs text-slate-600 leading-relaxed">
              Sesi agensi dilindungi oleh cookie HTTP-only terenkripsi HMAC. Hubungi admin agensi Anda jika belum memiliki kredensial terdaftar.
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}

export default function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  return (
    <Suspense
      fallback={
        <main className="min-h-screen bg-[#faf8f5] flex items-center justify-center p-6">
          <div className="flex items-center gap-2 text-sm text-slate-600">
            <Loader2 className="h-4 w-4 animate-spin text-emerald-600" />
            <span>Memuat halaman masuk...</span>
          </div>
        </main>
      }
    >
      <LoginContent searchParams={searchParams} />
    </Suspense>
  );
}
