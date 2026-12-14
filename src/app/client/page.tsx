import { Suspense } from "react";
import { headers } from "next/headers";
import Link from "next/link";
import { connection } from "next/server";
import { CheckCircle2, Loader2, ShieldCheck } from "lucide-react";
import { BrandLogo } from "@/components/BrandLogo";
import { getPortalUrls } from "@/lib/domains";
import { ClientTokenLookup } from "./_components/ClientTokenLookup";

async function ClientPortalContent() {
  await connection();
  const urls = getPortalUrls(await headers());

  return (
    <main className="min-h-screen bg-[#faf8f5] text-slate-900 py-10 px-4 sm:px-6 lg:px-8">
      <div className="mx-auto w-full max-w-5xl space-y-8">
        <header className="flex flex-wrap items-center justify-between gap-4">
          <Link href={urls.apex}>
            <BrandLogo size="md" subtitle="Portal Shortlist Klien Korporat" />
          </Link>
          <Link
            href={`${urls.tenant}/login`}
            className="text-sm font-semibold text-slate-600 hover:text-slate-900"
          >
            Masuk Agensi →
          </Link>
        </header>

        <section className="space-y-3">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-teal-200 bg-teal-50 px-3.5 py-1 text-xs font-semibold text-teal-800">
            <ShieldCheck className="h-3.5 w-3.5" />
            Akses Read-Only Berbasis Token Proyek
          </span>
          <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-slate-900">
            Tinjau Kandidat Terverifikasi &amp; Status Closing
          </h1>
          <p className="text-base text-slate-600 leading-relaxed max-w-3xl">
            Masukkan token shortlist yang dikirimkan oleh agensi outsourcing mitra Anda untuk meninjau dokumen tervalidasi, jadwal wawancara WIB, dan keputusan akhir (closing).
          </p>
        </section>

        <ClientTokenLookup />

        <section className="grid gap-4 sm:grid-cols-3">
          {[
            {
              title: "Kredensial Valid AI",
              desc: "Setiap kandidat melewati pengecekan KTP, SKCK, dan sertifikat kompetensi.",
            },
            {
              title: "Jadwal Terkunci WIB",
              desc: "Lihat slot wawancara terkonfirmasi tanpa perlu koordinasi chat manual.",
            },
            {
              title: "Audit Keputusan Akhir",
              desc: "Status SHORTLISTED & HIRED tercatat transparan dengan timestamp.",
            },
          ].map((item) => (
            <div
              key={item.title}
              className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-2xs space-y-1.5"
            >
              <CheckCircle2 className="h-5 w-5 text-emerald-600" />
              <h2 className="text-base font-bold text-slate-900">{item.title}</h2>
              <p className="text-sm text-slate-600 leading-relaxed">{item.desc}</p>
            </div>
          ))}
        </section>
      </div>
    </main>
  );
}

export default function ClientPortalPage() {
  return (
    <Suspense
      fallback={
        <main className="min-h-screen bg-[#faf8f5] flex items-center justify-center p-6">
          <div className="flex items-center gap-2 text-sm text-slate-600">
            <Loader2 className="h-4 w-4 animate-spin text-emerald-600" />
            <span>Memuat portal klien...</span>
          </div>
        </main>
      }
    >
      <ClientPortalContent />
    </Suspense>
  );
}
