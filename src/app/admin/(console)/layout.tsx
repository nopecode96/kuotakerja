import { Suspense } from "react";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Loader2 } from "lucide-react";
import { isAdminAuthenticated } from "@/lib/admin-auth";
import { getPortalUrls } from "@/lib/domains";
import { prisma } from "@/lib/prisma";
import { AdminShell } from "./_components/AdminShell";

async function loadSidebarSummary() {
  const startMs = Date.now();
  await prisma.$queryRaw`SELECT 1`;
  const dbLatencyMs = Date.now() - startMs;

  const tenantAgg = await prisma.tenant.aggregate({
    _count: { id: true },
    _sum: { creditBalance: true },
  });

  return {
    dbLatencyMs,
    totalTenants: tenantAgg._count.id,
    totalCredits: tenantAgg._sum.creditBalance ?? 0,
  };
}

async function AdminConsoleLayoutContent({
  children,
}: {
  children: React.ReactNode;
}) {
  await connection();
  if (!(await isAdminAuthenticated())) {
    redirect("/admin/login");
  }

  const [summary, hdrs] = await Promise.all([loadSidebarSummary(), headers()]);
  const urls = getPortalUrls(hdrs);

  return (
    <AdminShell
      totalTenants={summary.totalTenants}
      totalCredits={summary.totalCredits}
      dbLatencyMs={summary.dbLatencyMs}
      apexUrl={urls.apex}
      tenantUrl={urls.tenant}
    >
      {children}
    </AdminShell>
  );
}

export default function AdminConsoleLayout({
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
            <span>Memuat SaaS Admin Console...</span>
          </div>
        </div>
      }
    >
      <AdminConsoleLayoutContent>{children}</AdminConsoleLayoutContent>
    </Suspense>
  );
}
