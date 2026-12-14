import { Suspense } from "react";
import { connection } from "next/server";
import { Loader2 } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { AdminLedgerClient } from "./_components/AdminLedgerClient";

async function AdminLedgerContent() {
  await connection();

  const [ledger, orders] = await Promise.all([
    prisma.creditLedger.findMany({
      orderBy: { createdAt: "desc" },
      take: 150,
      include: {
        tenant: { select: { name: true } },
        project: { select: { code: true } },
      },
    }),
    prisma.creditOrder.findMany({
      orderBy: { createdAt: "desc" },
      take: 60,
      include: {
        tenant: { select: { name: true } },
      },
    }),
  ]);

  return (
    <AdminLedgerClient
      ledger={ledger.map((l) => ({
        id: l.id,
        delta: l.delta,
        balanceAfter: l.balanceAfter,
        type: l.type,
        description: l.description,
        idempotencyKey: l.idempotencyKey,
        createdAt: l.createdAt.toISOString(),
        tenantName: l.tenant.name,
        projectCode: l.project?.code ?? null,
      }))}
      orders={orders.map((o) => ({
        id: o.id,
        planCode: o.planCode,
        creditAmount: o.creditAmount,
        amountIdr: o.amountIdr,
        status: o.status,
        externalRef: o.externalRef,
        tenantName: o.tenant.name,
        paidAt: o.paidAt?.toISOString() ?? null,
        createdAt: o.createdAt.toISOString(),
      }))}
    />
  );
}

export default function AdminLedgerPage() {
  return (
    <Suspense
      fallback={
        <div className="flex items-center gap-2 text-sm text-slate-600 py-10">
          <Loader2 className="h-4 w-4 animate-spin text-emerald-600" />
          <span>Memuat ledger kredit &amp; order billing...</span>
        </div>
      }
    >
      <AdminLedgerContent />
    </Suspense>
  );
}
