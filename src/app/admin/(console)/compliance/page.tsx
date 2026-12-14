import { Suspense } from "react";
import { connection } from "next/server";
import { ReplacementClaimStatus } from "@prisma/client";
import { History, Loader2, ShieldCheck } from "lucide-react";
import { formatWibDateTimeShort } from "@/lib/format";
import { prisma } from "@/lib/prisma";

const CLAIM_BADGE: Record<ReplacementClaimStatus, string> = {
  OPEN: "bg-amber-50 text-amber-800 border-amber-200",
  FULFILLED: "bg-emerald-50 text-emerald-800 border-emerald-200",
  EXPIRED: "bg-slate-100 text-slate-700 border-slate-200",
  REJECTED: "bg-rose-50 text-rose-800 border-rose-200",
};

async function AdminComplianceContent() {
  await connection();

  const [claims, tenants, auditLogs] = await Promise.all([
    prisma.replacementClaim.findMany({
      orderBy: { createdAt: "desc" },
      take: 40,
      include: {
        tenant: { select: { name: true } },
        project: { select: { code: true, title: true } },
        originalCandidate: { select: { fullName: true, waPhone: true } },
        replacementCandidate: { select: { fullName: true, waPhone: true } },
      },
    }),
    prisma.tenant.findMany({
      orderBy: { name: "asc" },
      select: {
        id: true,
        name: true,
        pdpRetentionDays: true,
        dedupWindowDays: true,
        candidates: {
          select: {
            pdpConsentAt: true,
            anonymizedAt: true,
          },
        },
      },
    }),
    prisma.candidateAuditLog.findMany({
      orderBy: { createdAt: "desc" },
      take: 30,
      include: {
        tenant: { select: { name: true } },
        candidate: { select: { fullName: true, waPhone: true } },
      },
    }),
  ]);

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
          Garansi Penggantian &amp; Kepatuhan UU PDP
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Monitoring klaim Replacement Guarantee lintas agensi, persetujuan data pribadi kandidat (UU PDP), dan jejak audit keputusan.
        </p>
      </div>

      {/* Replacement Guarantee Claims */}
      <section className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-2xs space-y-4">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-4.5 w-4.5 text-emerald-700" />
          <h2 className="text-base font-bold text-slate-900">
            Klaim Garansi Penggantian ({claims.length})
          </h2>
        </div>

        {claims.length === 0 ? (
          <p className="text-sm text-slate-500 py-4">
            Belum ada klaim garansi penggantian tercatat.
          </p>
        ) : (
          <div className="divide-y divide-slate-100">
            {claims.map((claim) => (
              <div
                key={claim.id}
                className="py-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-slate-900 text-sm">
                      {claim.tenant.name}
                    </span>
                    <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-slate-700">
                      {claim.project.code}
                    </span>
                    <span
                      className={`rounded-full border px-2.5 py-0.5 font-semibold ${CLAIM_BADGE[claim.status]}`}
                    >
                      {claim.status}
                    </span>
                  </div>
                  <p className="text-slate-700">
                    Kandidat Awal:{" "}
                    <strong>
                      {claim.originalCandidate.fullName ||
                        claim.originalCandidate.waPhone}
                    </strong>
                    {claim.replacementCandidate && (
                      <>
                        {" "}
                        → Pengganti:{" "}
                        <strong className="text-emerald-800">
                          {claim.replacementCandidate.fullName ||
                            claim.replacementCandidate.waPhone}
                        </strong>
                      </>
                    )}
                  </p>
                  <p className="text-slate-600">{claim.reason}</p>
                  <p className="text-slate-400">
                    Batas garansi: {formatWibDateTimeShort(claim.guaranteeExpiresAt)} WIB
                  </p>
                </div>
                <span className="shrink-0 rounded-full bg-emerald-50 border border-emerald-200 px-3 py-1 font-semibold text-emerald-800">
                  {claim.freeCreditGranted ? "Bebas Potong Kuota" : "Standar"}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* UU PDP Compliance Per Tenant */}
      <section className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-2xs space-y-4">
        <h2 className="text-base font-bold text-slate-900">
          Kepatuhan UU PDP &amp; Retensi Data per Tenant
        </h2>

        <div className="grid gap-3 md:grid-cols-2">
          {tenants.map((t) => {
            const total = t.candidates.length;
            const consented = t.candidates.filter((c) => c.pdpConsentAt).length;
            const anonymized = t.candidates.filter((c) => c.anonymizedAt).length;
            const pct = total > 0 ? Math.round((consented / total) * 100) : 100;

            return (
              <div
                key={t.id}
                className="rounded-xl border border-slate-200 bg-[#faf8f5] p-4 space-y-2 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-bold text-slate-900">{t.name}</p>
                  <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 font-bold text-emerald-900">
                    Consent {pct}%
                  </span>
                </div>
                <p className="text-slate-600">
                  Retensi PDP: <strong>{t.pdpRetentionDays} hari</strong> ·
                  Deduplikasi WA: <strong>{t.dedupWindowDays} hari</strong>
                </p>
                <p className="text-slate-500">
                  {consented}/{total} kandidat memberi persetujuan PDP ·{" "}
                  {anonymized} data teranonimisasi
                </p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Recent Audit Logs */}
      <section className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-2xs space-y-4">
        <div className="flex items-center gap-2">
          <History className="h-4.5 w-4.5 text-teal-700" />
          <h2 className="text-base font-bold text-slate-900">
            Jejak Audit Aktivitas Kandidat ({auditLogs.length})
          </h2>
        </div>

        <div className="divide-y divide-slate-100">
          {auditLogs.map((log) => (
            <div
              key={log.id}
              className="py-2.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs"
            >
              <div>
                <p className="font-semibold text-slate-900">
                  {log.tenant.name} ·{" "}
                  {log.candidate.fullName || log.candidate.waPhone}
                </p>
                <p className="text-slate-600">
                  <span className="font-mono text-slate-800">{log.action}</span>
                  {log.notes ? ` — ${log.notes}` : ""}
                </p>
              </div>
              <div className="text-slate-400 shrink-0">
                {log.actor} · {formatWibDateTimeShort(log.createdAt)} WIB
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

export default function AdminCompliancePage() {
  return (
    <Suspense
      fallback={
        <div className="flex items-center gap-2 text-sm text-slate-600 py-10">
          <Loader2 className="h-4 w-4 animate-spin text-emerald-600" />
          <span>Memuat data garansi &amp; kepatuhan PDP...</span>
        </div>
      }
    >
      <AdminComplianceContent />
    </Suspense>
  );
}
