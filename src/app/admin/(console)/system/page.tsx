import { Suspense } from "react";
import { connection } from "next/server";
import {
  Activity,
  CheckCircle2,
  Database,
  Globe2,
  Loader2,
  XCircle,
} from "lucide-react";
import { env } from "@/lib/env";
import { prisma } from "@/lib/prisma";

async function loadSystemMetrics() {
  const startMs = Date.now();
  await prisma.$queryRaw`SELECT 1`;
  const dbLatencyMs = Date.now() - startMs;

  const [provinceCount, regencyCount, districtCount] = await Promise.all([
    prisma.province.count(),
    prisma.regency.count(),
    prisma.district.count(),
  ]);

  return { dbLatencyMs, provinceCount, regencyCount, districtCount };
}

async function AdminSystemContent() {
  await connection();

  const { dbLatencyMs, provinceCount, regencyCount, districtCount } =
    await loadSystemMetrics();

  const envChecks = [
    { label: "DATABASE_URL", ok: Boolean(env.DATABASE_URL) },
    { label: "AUTH_SESSION_SECRET", ok: Boolean(env.AUTH_SESSION_SECRET) },
    { label: "TOKEN_ENCRYPTION_KEY", ok: Boolean(env.TOKEN_ENCRYPTION_KEY) },
    { label: "GEMINI_API_KEY", ok: Boolean(env.GEMINI_API_KEY) },
    { label: "ADMIN_PASSWORD", ok: Boolean(env.ADMIN_PASSWORD) },
    { label: "CRON_SECRET", ok: Boolean(env.CRON_SECRET) },
    {
      label: "PAYMENT_WEBHOOK_SECRET",
      ok: Boolean(env.PAYMENT_WEBHOOK_SECRET),
    },
  ];

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
          Kesehatan Infrastruktur &amp; Master Wilayah
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Status koneksi PostgreSQL, ketersediaan data wilayah administratif Indonesia (Kemendagri), dan ringkasan runtime platform.
        </p>
      </div>

      {/* Infrastructure Cards */}
      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-2xs space-y-1.5">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>PostgreSQL Latency</span>
            <Activity className="h-4 w-4 text-emerald-600" />
          </div>
          <p className="text-3xl font-extrabold text-slate-900 tabular-nums">
            {dbLatencyMs} ms
          </p>
          <p className="text-xs font-semibold text-emerald-700">
            Status: Connected &amp; Healthy
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-2xs space-y-1.5">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Provinsi (Kemendagri)</span>
            <Globe2 className="h-4 w-4 text-teal-600" />
          </div>
          <p className="text-3xl font-extrabold text-slate-900 tabular-nums">
            {provinceCount.toLocaleString("id-ID")}
          </p>
          <p className="text-xs text-slate-500">Master Provinsi</p>
        </div>

        <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-2xs space-y-1.5">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Kota / Kabupaten</span>
            <Globe2 className="h-4 w-4 text-teal-600" />
          </div>
          <p className="text-3xl font-extrabold text-slate-900 tabular-nums">
            {regencyCount.toLocaleString("id-ID")}
          </p>
          <p className="text-xs text-slate-500">Master Kab/Kota</p>
        </div>

        <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-2xs space-y-1.5">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Kecamatan</span>
            <Database className="h-4 w-4 text-emerald-600" />
          </div>
          <p className="text-3xl font-extrabold text-slate-900 tabular-nums">
            {districtCount.toLocaleString("id-ID")}
          </p>
          <p className="text-xs text-slate-500">Master Kecamatan</p>
        </div>
      </section>

      {/* Runtime & Environment Status */}
      <section className="grid gap-6 lg:grid-cols-12">
        <div className="lg:col-span-6 rounded-2xl border border-slate-200/90 bg-white p-5 shadow-2xs space-y-4">
          <h2 className="text-base font-bold text-slate-900">
            Konfigurasi Runtime Aktif
          </h2>
          <dl className="divide-y divide-slate-100 text-sm">
            <div className="py-2.5 flex justify-between gap-4">
              <dt className="text-slate-500">Root Domain</dt>
              <dd className="font-mono font-semibold text-slate-900">
                {env.NEXT_PUBLIC_ROOT_DOMAIN}
              </dd>
            </div>
            <div className="py-2.5 flex justify-between gap-4">
              <dt className="text-slate-500">Model Gemini AI</dt>
              <dd className="font-mono font-semibold text-slate-900">
                {env.GEMINI_MODEL}
              </dd>
            </div>
            <div className="py-2.5 flex justify-between gap-4">
              <dt className="text-slate-500">Mode WhatsApp</dt>
              <dd className="font-mono font-semibold text-slate-900">
                {env.MOCK_WHATSAPP ? "MOCK_WHATSAPP=true" : `Meta Cloud (${env.WHATSAPP_API_VERSION})`}
              </dd>
            </div>
            <div className="py-2.5 flex justify-between gap-4">
              <dt className="text-slate-500">Jeda Batch Antrean WA</dt>
              <dd className="font-mono font-semibold text-slate-900">
                {env.WA_QUEUE_BATCH_DELAY_MS} ms
              </dd>
            </div>
            <div className="py-2.5 flex justify-between gap-4">
              <dt className="text-slate-500">Retensi Default UU PDP</dt>
              <dd className="font-mono font-semibold text-slate-900">
                {env.DATA_RETENTION_DAYS} hari
              </dd>
            </div>
          </dl>
        </div>

        <div className="lg:col-span-6 rounded-2xl border border-slate-200/90 bg-white p-5 shadow-2xs space-y-4">
          <h2 className="text-base font-bold text-slate-900">
            Status Kesiapan Variabel Keamanan
          </h2>
          <div className="divide-y divide-slate-100 text-sm">
            {envChecks.map((item) => (
              <div
                key={item.label}
                className="py-2.5 flex items-center justify-between gap-3"
              >
                <span className="font-mono text-xs text-slate-700">
                  {item.label}
                </span>
                {item.ok ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-xs font-semibold text-emerald-800">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Terkonfigurasi
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 border border-amber-200 px-2.5 py-0.5 text-xs font-semibold text-amber-800">
                    <XCircle className="h-3.5 w-3.5" />
                    Belum Diisi
                  </span>
                )}
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}

export default function AdminSystemPage() {
  return (
    <Suspense
      fallback={
        <div className="flex items-center gap-2 text-sm text-slate-600 py-10">
          <Loader2 className="h-4 w-4 animate-spin text-emerald-600" />
          <span>Memeriksa kesehatan sistem &amp; wilayah...</span>
        </div>
      }
    >
      <AdminSystemContent />
    </Suspense>
  );
}
