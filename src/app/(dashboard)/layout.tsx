import { Suspense } from "react";
import { connection } from "next/server";
import { Loader2 } from "lucide-react";
import { env } from "@/lib/env";
import { requireDashboardTenant } from "@/lib/tenant";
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

  const tenant = await requireDashboardTenant();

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
