import { Suspense } from "react";
import { connection } from "next/server";
import { Loader2 } from "lucide-react";
import { resolveActiveTenant } from "@/lib/tenant";
import { TopUpClient } from "./_components/TopUpClient";

async function TopUpContent() {
  await connection();
  const tenant = await resolveActiveTenant();
  if (!tenant) return null;

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-semibold uppercase tracking-wider text-teal-700">
          Kredit & Billing
        </p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
          Top-Up Paket Kredit Screening
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Tambahkan kredit ke saldo agensi secara instan dengan pencatatan ledger atomik.
        </p>
      </div>

      <TopUpClient
        tenantId={tenant.id}
        tenantName={tenant.name}
        currentBalance={tenant.creditBalance}
      />
    </div>
  );
}

export default function BillingTopUpPage() {
  return (
    <Suspense
      fallback={
        <div className="flex items-center gap-2 text-sm text-slate-600 py-8">
          <Loader2 className="h-4 w-4 animate-spin text-emerald-600" />
          <span>Memuat halaman top-up...</span>
        </div>
      }
    >
      <TopUpContent />
    </Suspense>
  );
}
