import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { ArrowLeft, Loader2, ShieldAlert } from "lucide-react";
import { BrandLogo } from "@/components/BrandLogo";
import { env } from "@/lib/env";
import { prisma } from "@/lib/prisma";
import { SimulatorClient } from "./_components/SimulatorClient";

async function WaSimulatorContent() {
  await connection();

  let mockEnabled = false;
  let envError: string | null = null;

  try {
    mockEnabled = env.MOCK_WHATSAPP;
  } catch (err) {
    envError =
      err instanceof Error
        ? err.message
        : "Environment configuration is invalid.";
  }

  if (envError) {
    return (
      <main className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-2xl border border-rose-200 bg-white p-6 space-y-2 shadow-xs">
          <div className="flex items-center gap-2 text-rose-700 font-semibold">
            <ShieldAlert className="h-5 w-5" />
            <span>Konfigurasi Environment Belum Lengkap</span>
          </div>
          <p className="text-sm text-slate-600">{envError}</p>
        </div>
      </main>
    );
  }

  if (!mockEnabled) {
    return (
      <main className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-2xl border border-amber-200 bg-white p-6 text-center space-y-2 shadow-xs">
          <ShieldAlert className="mx-auto h-10 w-10 text-amber-600" />
          <h1 className="text-lg font-bold text-slate-900">
            Simulator Dinonaktifkan (403)
          </h1>
          <p className="text-sm text-slate-600">
            Halaman simulator WhatsApp lokal hanya aktif jika{" "}
            <code className="font-mono bg-slate-100 px-1.5 py-0.5 rounded">
              MOCK_WHATSAPP=&quot;true&quot;
            </code>{" "}
            di file <code className="font-mono">.env</code>.
          </p>
        </div>
      </main>
    );
  }

  const [tenants, projects, messages, candidates] = await Promise.all([
    prisma.tenant.findMany({
      orderBy: { createdAt: "asc" },
      select: {
        id: true,
        name: true,
        slug: true,
        waPhoneNumberId: true,
        waDisplayNumber: true,
        creditBalance: true,
      },
    }),
    prisma.project.findMany({
      where: { status: "ACTIVE" },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        tenantId: true,
        code: true,
        title: true,
        location: true,
      },
    }),
    prisma.whatsAppMessage.findMany({
      orderBy: { createdAt: "desc" },
      take: 30,
      include: {
        tenant: { select: { name: true } },
        candidate: {
          select: {
            id: true,
            magicLinkToken: true,
            status: true,
            project: { select: { code: true } },
          },
        },
      },
    }),
    prisma.candidate.findMany({
      orderBy: { createdAt: "desc" },
      take: 20,
      select: {
        id: true,
        waPhone: true,
        waProfileName: true,
        fullName: true,
        status: true,
        magicLinkToken: true,
        createdAt: true,
        project: { select: { code: true, title: true } },
      },
    }),
  ]);

  return (
    <main className="min-h-screen bg-[#faf8f5] py-8 sm:py-10 px-4 sm:px-6 lg:px-8">
      <div className="mx-auto w-full max-w-7xl space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2.5">
              <BrandLogo size="sm" />
              <span className="inline-block rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-800">
                MOCK_WHATSAPP=true · Local Dev Mode
              </span>
            </div>
            <h1 className="text-2xl font-bold text-slate-900">
              WhatsApp Webhook Simulator
            </h1>
            <p className="text-sm text-slate-600">
              Menggunakan Tenant, Project, Candidate, CreditLedger, dan WhatsAppMessage asli di PostgreSQL.
            </p>
          </div>
          <Link
            href="/"
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            <ArrowLeft className="h-4 w-4" />
            Kembali ke Dashboard
          </Link>
        </header>

        <SimulatorClient
          initialTenants={tenants}
          initialProjects={projects}
          initialMessages={messages.map((m) => ({
            id: m.id,
            direction: m.direction,
            waPhone: m.waPhone,
            waMessageId: m.waMessageId,
            body: m.body,
            createdAt: m.createdAt.toISOString(),
            tenant: m.tenant,
            candidate: m.candidate,
          }))}
          initialCandidates={candidates.map((c) => ({
            ...c,
            createdAt: c.createdAt.toISOString(),
          }))}
        />
      </div>
    </main>
  );
}

export default function WaSimulatorPage() {
  return (
    <Suspense
      fallback={
        <main className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
          <div className="flex items-center gap-2 text-sm text-slate-600">
            <Loader2 className="h-4 w-4 animate-spin text-blue-600" />
            <span>Memuat simulator WhatsApp...</span>
          </div>
        </main>
      }
    >
      <WaSimulatorContent />
    </Suspense>
  );
}
