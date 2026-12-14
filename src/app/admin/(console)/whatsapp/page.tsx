import { Suspense } from "react";
import { connection } from "next/server";
import { WhatsAppQueueStatus } from "@prisma/client";
import { Loader2, MessageSquare, Send } from "lucide-react";
import { formatWibDateTimeShort } from "@/lib/format";
import { prisma } from "@/lib/prisma";

const QUEUE_STATUS_BADGE: Record<WhatsAppQueueStatus, string> = {
  QUEUED: "bg-amber-50 text-amber-800 border-amber-200",
  PROCESSING: "bg-blue-50 text-blue-800 border-blue-200",
  SENT: "bg-teal-50 text-teal-800 border-teal-200",
  DELIVERED: "bg-emerald-50 text-emerald-800 border-emerald-200",
  FAILED: "bg-rose-50 text-rose-800 border-rose-200",
};

async function AdminWhatsAppContent() {
  await connection();

  const [queueGroups, queueItems, messages] = await Promise.all([
    prisma.whatsAppDispatchQueue.groupBy({
      by: ["status"],
      _count: { id: true },
    }),
    prisma.whatsAppDispatchQueue.findMany({
      orderBy: { createdAt: "desc" },
      take: 40,
      include: {
        tenant: { select: { name: true } },
        project: { select: { code: true } },
        candidate: { select: { fullName: true } },
      },
    }),
    prisma.whatsAppMessage.findMany({
      orderBy: { createdAt: "desc" },
      take: 40,
      include: {
        tenant: { select: { name: true } },
        candidate: {
          select: {
            fullName: true,
            project: { select: { code: true } },
          },
        },
      },
    }),
  ]);

  const countByStatus = new Map(
    queueGroups.map((g) => [g.status, g._count.id])
  );

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
          Antrean &amp; Log WhatsApp Lintas Tenant
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Pantau antrean broadcast berjeda (WhatsAppDispatchQueue) dan riwayat pesan masuk/keluar seluruh agensi.
        </p>
      </div>

      {/* Queue Metrics */}
      <section className="grid gap-4 grid-cols-2 lg:grid-cols-5">
        {(
          ["QUEUED", "PROCESSING", "SENT", "DELIVERED", "FAILED"] as const
        ).map((status) => (
          <div
            key={status}
            className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-2xs"
          >
            <p className="text-xs font-semibold text-slate-500">{status}</p>
            <p className="mt-1.5 text-2xl font-extrabold text-slate-900 tabular-nums">
              {(countByStatus.get(status) ?? 0).toLocaleString("id-ID")}
            </p>
          </div>
        ))}
      </section>

      {/* Queue List */}
      <section className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-2xs space-y-4">
        <div className="flex items-center gap-2">
          <Send className="h-4.5 w-4.5 text-emerald-700" />
          <h2 className="text-base font-bold text-slate-900">
            Antrean Pengiriman Massal Terbaru ({queueItems.length})
          </h2>
        </div>

        {queueItems.length === 0 ? (
          <p className="text-sm text-slate-500 py-4">
            Belum ada entri di antrean WhatsApp.
          </p>
        ) : (
          <div className="divide-y divide-slate-100">
            {queueItems.map((q) => (
              <div
                key={q.id}
                className="py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-slate-900 text-sm">
                      {q.tenant.name}
                    </span>
                    <span className="font-mono text-slate-600">{q.toPhone}</span>
                    {q.project?.code && (
                      <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-slate-700">
                        {q.project.code}
                      </span>
                    )}
                    <span
                      className={`rounded-full border px-2.5 py-0.5 font-semibold ${QUEUE_STATUS_BADGE[q.status]}`}
                    >
                      {q.status}
                    </span>
                  </div>
                  <p className="text-slate-700 leading-relaxed">{q.body}</p>
                  <p className="text-slate-400">
                    Jadwal: {formatWibDateTimeShort(q.scheduledFor)} WIB ·
                    Percobaan: {q.attempts}
                    {q.failedReason ? ` · Gagal: ${q.failedReason}` : ""}
                  </p>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Message Logs */}
      <section className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-2xs space-y-4">
        <div className="flex items-center gap-2">
          <MessageSquare className="h-4.5 w-4.5 text-teal-700" />
          <h2 className="text-base font-bold text-slate-900">
            Log WhatsAppMessage Terbaru ({messages.length})
          </h2>
        </div>

        <div className="divide-y divide-slate-100">
          {messages.map((m) => (
            <div key={m.id} className="py-3 space-y-1 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`rounded px-2 py-0.5 font-mono text-[11px] font-bold ${
                      m.direction === "OUTBOUND"
                        ? "bg-emerald-100 text-emerald-900"
                        : "bg-blue-100 text-blue-900"
                    }`}
                  >
                    {m.direction}
                  </span>
                  <span className="font-bold text-slate-900">{m.tenant.name}</span>
                  <span className="font-mono text-slate-600">{m.waPhone}</span>
                  {m.candidate?.project?.code && (
                    <span className="font-mono text-slate-500">
                      {m.candidate.project.code}
                    </span>
                  )}
                </div>
                <span className="text-slate-400">
                  {formatWibDateTimeShort(m.createdAt)} WIB · {m.deliveryStatus}
                </span>
              </div>
              <p className="text-slate-700 leading-relaxed">{m.body}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

export default function AdminWhatsAppPage() {
  return (
    <Suspense
      fallback={
        <div className="flex items-center gap-2 text-sm text-slate-600 py-10">
          <Loader2 className="h-4 w-4 animate-spin text-emerald-600" />
          <span>Memuat log &amp; antrean WhatsApp...</span>
        </div>
      }
    >
      <AdminWhatsAppContent />
    </Suspense>
  );
}
