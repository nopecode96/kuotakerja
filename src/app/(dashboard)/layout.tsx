import { Suspense } from "react";
import { connection } from "next/server";
import { Loader2, ShieldAlert } from "lucide-react";
import { env } from "@/lib/env";
import { resolveActiveTenant } from "@/lib/tenant";
import { DashboardShell } from "./_components/DashboardShell";

async function DashboardLayoutContent({
  children,
}: {
  children: React.ReactNode;
}) {
  await connection();

  let mockWhatsAppEnabled = false;
  try {
    mockWhatsAppEnabled = env.MOCK_WHATSAPP;
  } catch {
    mockWhatsAppEnabled = false;
  }

  const tenant = await resolveActiveTenant();

  if (!tenant) {
    return (
      <div className="min-h-screen bg-[#faf8f5] flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-2xl border border-amber-200 bg-white p-6 space-y-3 shadow-xs">
          <div className="flex items-center gap-2 text-amber-700 font-semibold">
            <ShieldAlert className="h-5 w-5" />
            <span>Belum Ada Data Agensi di Database</span>
          </div>
          <p className="text-sm text-slate-600 leading-relaxed">
            Database PostgreSQL terhubung, namun belum ada data{" "}
            <code className="font-mono bg-slate-100 px-1.5 py-0.5 rounded">
              Tenant
            </code>
            . Jalankan{" "}
            <code className="font-mono bg-slate-100 px-1.5 py-0.5 rounded">
              npx prisma db seed
            </code>{" "}
            untuk membuat data agensi awal.
          </p>
        </div>
      </div>
    );
  }

  return (
    <DashboardShell
      tenantName={tenant.name}
      creditBalance={tenant.creditBalance}
      mockWhatsAppEnabled={mockWhatsAppEnabled}
    >
      {children}
    </DashboardShell>
  );
}

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#faf8f5] flex items-center justify-center p-6">
          <div className="flex items-center gap-2 text-sm text-slate-600">
            <Loader2 className="h-4 w-4 animate-spin text-emerald-600" />
            <span>Memuat workspace agensi...</span>
          </div>
        </div>
      }
    >
      <DashboardLayoutContent>{children}</DashboardLayoutContent>
    </Suspense>
  );
}
